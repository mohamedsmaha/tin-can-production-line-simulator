/* ================================================================== */
/* scenario_generator_realistic.ts                                    */
/*                                                                    */
/* A plan that behaves like a real plant (settings.realism):          */
/*  1. working calendar   - planned stops (nights, weekly day off,    */
/*                          holidays, breaks, product changeovers)    */
/*  2. preventive maint.  - on its frequency, with jitter             */
/*  3. faults by AGE      - Weibull hazard on RUNNING hours since the */
/*                          last maintenance (stopped time does not   */
/*                          wear a machine, PM / CM make it younger)  */
/*  4. fault anatomy      - sudden breakdowns, or a gradual           */
/*                          degradation (severity ramps 0.25 -> 1)    */
/*                          that may escalate into a breakdown + CM   */
/*  5. cascade            - a stopped machine raises the hazard of    */
/*                          its neighbours (and of a utility's        */
/*                          dependents) for a while after the restart */
/* ================================================================== */
import { CreateScenariosFor } from "./Core/Simulation.ts";
import { ScenarioCategory } from "./Core/Types.ts";
import type { AnyMachine, Scenario, ScenarioSet } from "./Core/Types.ts";
import type { LineSettings } from "./production_line_settings.ts";

export type PlanEventKind = "failure" | "breakdown" | "corrective" | "preventive" | "planned_stop" | "changeover";

export type PlanEvent = {
  startMinute: number;
  endMinute: number;
  periodStart: number; // filled after the grid is built (1-based)
  periodEnd: number;
  machine: string;
  kind: PlanEventKind;
  scenarioId: string;
  note: string;
  /** degradation only: severity at the start and at the end of the event (0..1) */
  severity?: [number, number];
};
export type GeneratedPlan = {
  plan: Record<number, Record<string, string>>; // period (1-based) -> machine -> scenario id
  durations: number[]; // minutes of every period
  timeline: PlanEvent[];
  warnings: string[];
  /** period -> machine -> severity (0..1) of a degradation. Pass it to SimulateLine as `severity`. */
  severity?: Record<number, Record<string, number>>;
};

function rng(seed: number | null): () => number {
  let a = (seed ?? (Date.now() % 2147483647)) >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Interval = [number, number];

/**
 * @param pmCadences optional: machine name -> every preventive activity with its interval in hours, taken from the
 *   Frequency column of Preventive_Maintenance_Mode (Core/PreventiveFrequency.ts). Every activity then runs on its
 *   OWN cycle and the event carries its PM id; a machine that is not listed keeps the settings as the fallback.
 */
export function GenerateRealisticPlan(
  machines: AnyMachine[],
  settings: LineSettings,
  utilityNames: Set<string>,
  start: Date,
  utilityDependents: Record<string, string[]> = {},
  pmCadences: Record<string, { pmId: string; hours: number }[]> = {}
): GeneratedPlan {
  const R = settings.realism;
  if (!R || !R.enabled) throw new Error("GenerateRealisticPlan: settings.realism is missing or disabled.");
  const total = Math.round(settings.simulation.days * 24 * 60);
  const warnings: string[] = [];
  const seed = settings.randomSeed;
  const rand = rng(seed);
  const U = (lo: number, hi: number, r = rand) => lo + r() * (hi - lo);
  const pick1 = <T>(arr: T[], r = rand): T => arr[Math.min(arr.length - 1, Math.floor(r() * arr.length))];
  /* skewed draw: skew > 1 gives many short values and a few long ones */
  const draw = (min: number, max: number, r = rand) =>
    Math.max(1, Math.round(Math.min(min, max) + Math.pow(r(), R.durationSkew) * (Math.max(min, max) - Math.min(min, max))));

  /* ---- scenarios every machine offers ---- */
  const all = CreateScenariosFor(machines, [settings.simulation.periodMinutes]);
  const sets = new Map<string, ScenarioSet<any>>();
  for (const m of machines) sets.set(m.name, all[settings.simulation.periodMinutes][m.name] as ScenarioSet<any>);
  const ids = (l: Scenario<any>[]) => l.map((s) => s.Identity.id);
  const stoppedId = (name: string) =>
    sets.get(name)!.operating.find((s) => s.operatingMode === ScenarioCategory.Stopped)?.Identity.id;

  const isUtil = (n: string) => utilityNames.has(n);
  const flow = machines.filter((m) => !isUtil(m.name)).map((m) => m.name);
  const utils = machines.filter((m) => isUtil(m.name)).map((m) => m.name);

  /* ---- busy minutes per machine (a byte per minute: fast overlap checks) ---- */
  const busy = new Map<string, Uint8Array>();
  for (const m of machines) busy.set(m.name, new Uint8Array(total));
  const isFree = (b: Map<string, Uint8Array>, name: string, s: number, e: number) => {
    const a = b.get(name)!;
    for (let i = Math.max(0, s); i < Math.min(total, e); i++) if (a[i]) return false;
    return true;
  };
  const markBusy = (b: Map<string, Uint8Array>, name: string, s: number, e: number) => {
    const a = b.get(name)!;
    for (let i = Math.max(0, s); i < Math.min(total, e); i++) a[i] = 1;
  };

  const baseTimeline: PlanEvent[] = [];
  const addBase = (e: Omit<PlanEvent, "periodStart" | "periodEnd">) => {
    baseTimeline.push({ ...e, periodStart: 0, periodEnd: 0 });
    markBusy(busy, e.machine, e.startMinute, e.endMinute);
  };
  const minuteAt = (y: number, mo: number, d: number, h: number, mi = 0) =>
    Math.round((new Date(y, mo, d, h, mi).getTime() - start.getTime()) / 60_000);

  /* ---- 1) preventive maintenance ---- */
  const resets = new Map<string, { at: number; share: number }[]>(); // machine -> age resets (minute, share removed)
  const addReset = (name: string, at: number, share: number) => {
    if (!resets.has(name)) resets.set(name, []);
    resets.get(name)!.push({ at, share });
  };
  const pmFreq = new Map<string, number>(); // machine -> its shortest cycle, for the report
  for (const m of machines) {
    const pmIds = ids(sets.get(m.name)!.preventive);
    if (pmIds.length === 0) continue;
    // every PM activity runs on its OWN Frequency (the column of Preventive_Maintenance_Mode); the setting is
    // only the fallback for an activity that has no frequency
    const own = new Map((pmCadences[m.name] ?? []).map((c) => [c.pmId, c.hours]));
    const configured = settings.preventiveMaintenance.perMachine[m.name] ?? settings.preventiveMaintenance.defaultHours;
    const acts = pmIds
      .map((id) => ({ id, freq: (own.get(id) ?? configured) * 60 }))
      .filter((a) => a.freq > 0);
    if (acts.length === 0) continue;
    pmFreq.set(m.name, Math.min(...acts.map((a) => a.freq)));
    const [lo, hi] = settings.preventiveMaintenance.initialSpread;
    const j = settings.preventiveMaintenance.jitter;
    for (const a of acts) {
      const cycle = a.freq > total / 2 ? total / Math.max(1, Math.ceil(total / a.freq)) : a.freq;
      let t = cycle * U(lo, hi);
      while (t < total) {
        const dur = Math.min(draw(settings.preventiveMaintenance.durationRangeMinMinutes, settings.preventiveMaintenance.durationRangeMaxMinutes), total - Math.floor(t));
        if (dur < 1) break;
        const s = Math.floor(t);
        if (!isFree(busy, m.name, s, s + dur)) { t += 30; continue; }
        // the PM id is the scenario id, so the event says which activity it is (and the PM table keeps the same id)
        addBase({ startMinute: s, endMinute: s + dur, machine: m.name, kind: "preventive", scenarioId: a.id, note: `${a.id} every ${a.freq / 60} h (at ${(t / 60).toFixed(1)} h of the run)` });
        addReset(m.name, s + dur, R.hazard.pmResetsAge);
        t += cycle * (1 + U(-j, j));
      }
    }
  }

  /* ---- 2) working calendar -> planned stops (the machine's own Stopped scenario) ---- */
  const sch = R.schedule;
  const addPlannedStop = (name: string, s: number, e: number, kind: "planned_stop" | "changeover", note: string) => {
    const sid = stoppedId(name);
    if (!sid) { warnings.push(`"${name}" has no Stopped operating scenario - planned stops skipped for it`); return; }
    s = Math.max(0, s); e = Math.min(total, e);
    // a PM that already sits there keeps its place: the planned stop only fills the free minutes
    const a = busy.get(name)!;
    let i = s;
    while (i < e) {
      while (i < e && a[i]) i++;
      let j = i;
      while (j < e && !a[j]) j++;
      if (j > i) addBase({ startMinute: i, endMinute: j, machine: name, kind, scenarioId: sid, note });
      i = j;
    }
  };
  const scheduled = machines.filter((m) => !isUtil(m.name) || sch.utilitiesFollowSchedule).map((m) => m.name);
  const holidays = new Set(sch.holidays);
  const y0 = start.getFullYear(), m0 = start.getMonth(), d0 = start.getDate();
  const runningIntervals: Interval[] = []; // line running windows (for the changeover clock)
  for (let d = 0; ; d++) {
    const dayStart = minuteAt(y0, m0, d0 + d, 0);
    if (dayStart >= total) break;
    const dayEnd = minuteAt(y0, m0, d0 + d + 1, 0);
    const date = new Date(y0, m0, d0 + d);
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const off = sch.offWeekdays.includes(date.getDay()) || holidays.has(iso);
    if (off) {
      for (const n of scheduled) addPlannedStop(n, dayStart, dayEnd, "planned_stop", `day off (${iso})`);
      continue;
    }
    // outside the run windows the line is stopped
    const windows = [...sch.runWindows].sort((a, b) => a[0] - b[0]);
    let cursor = dayStart;
    for (const [h1, h2] of windows) {
      const ws = minuteAt(y0, m0, d0 + d, h1), we = minuteAt(y0, m0, d0 + d, h2);
      if (ws > cursor) for (const n of scheduled) addPlannedStop(n, cursor, ws, "planned_stop", `outside the shifts (${iso})`);
      cursor = Math.max(cursor, we);
      runningIntervals.push([Math.max(0, ws), Math.min(total, we)]);
    }
    if (cursor < dayEnd) for (const n of scheduled) addPlannedStop(n, cursor, dayEnd, "planned_stop", `outside the shifts (${iso})`);
    for (const b of sch.breaks) {
      const bs = minuteAt(y0, m0, d0 + d, Math.floor(b.atHour), Math.round((b.atHour % 1) * 60));
      if (runningIntervals.some(([s, e]) => bs >= s && bs + b.minutes <= e))
        for (const n of scheduled) addPlannedStop(n, bs, bs + b.minutes, "planned_stop", `break (${b.minutes} min)`);
    }
  }
  /* product changeovers: after N RUNNING hours the whole flow stops for a while */
  if (sch.changeover) {
    const co = sch.changeover;
    let nextAt = U(co.everyHoursMin, co.everyHoursMax) * 60; // running minutes until the next changeover
    let ran = 0;
    runningIntervals.sort((a, b) => a[0] - b[0]);
    for (const [s, e] of runningIntervals) {
      let t = s;
      while (t < e) {
        const room = e - t;
        if (ran + room < nextAt) { ran += room; break; }
        const at = Math.round(t + (nextAt - ran));
        const dur = draw(co.minutesMin, co.minutesMax);
        if (at + dur <= e) for (const n of flow) addPlannedStop(n, at, at + dur, "changeover", `product changeover (${dur} min)`);
        t = at + dur; ran = 0; nextAt = U(co.everyHoursMin, co.everyHoursMax) * 60;
      }
    }
  }

  /* ---- 3) faults by age ---- */
  const scaleDays = Math.min(1, settings.simulation.days / 30);
  const targetTotal = Math.max(1, Math.round((settings.failures.count + settings.breakdowns.count) * scaleDays));
  const weightOf = (n: string, table: Record<string, number>) => (table[n] ?? 1);
  const candidates: { name: string; w: number }[] = [];
  const targetList = settings.targets.machines === "all" ? flow : settings.targets.machines.filter((n) => flow.includes(n));
  for (const n of targetList) candidates.push({ name: n, w: weightOf(n, settings.failures.weights) });
  if (settings.targets.includeUtilities && settings.targets.utilityWeight > 0)
    for (const n of utils) candidates.push({ name: n, w: settings.targets.utilityWeight * weightOf(n, settings.failures.weights) });
  const usable = candidates.filter((c) => c.w > 0 && (ids(sets.get(c.name)!.failures).length > 0 || ids(sets.get(c.name)!.breakdowns).length > 0));
  if (usable.length === 0) warnings.push("no machine can get a fault - faults skipped");

  /* neighbours: flow predecessor / successor, and the dependents of a utility */
  const neighbours = new Map<string, string[]>();
  flow.forEach((n, i) => neighbours.set(n, [flow[i - 1], flow[i + 1]].filter(Boolean) as string[]));
  for (const [u, deps] of Object.entries(utilityDependents)) neighbours.set(u, deps);

  type RunResult = { events: PlanEvent[]; resetsExtra: { name: string; at: number; share: number }[]; nFaults: number };
  const shiftMin = settings.shiftHours * 60;
  const beta = R.hazard.shape;
  const step = Math.max(1, R.hazard.stepMinutes);

  const runFaults = (eta: number, r: () => number): RunResult => {
    const b = new Map<string, Uint8Array>();
    for (const [k, v] of busy) b.set(k, v.slice());
    const events: PlanEvent[] = [];
    const resetsExtra: { name: string; at: number; share: number }[] = [];
    const age = new Map<string, number>(); // running hours since the last maintenance
    const pending = new Map<string, { at: number; share: number }[]>();
    for (const c of usable) {
      age.set(c.name, U(R.hazard.initialAgeHours[0], R.hazard.initialAgeHours[1], r));
      pending.set(c.name, (resets.get(c.name) ?? []).slice().sort((x, y) => x.at - y.at));
    }
    const lastFault = new Map<string, number[]>();
    const lastMaintEnd = new Map<string, number[]>();
    for (const c of usable) lastMaintEnd.set(c.name, (resets.get(c.name) ?? []).map((x) => x.at));
    const cascade = new Map<string, [number, number][]>();
    const shiftCount = new Map<number, number>();
    const cool = settings.cooldownHoursAfterMaintenance * 60;
    const gap = settings.minGapHoursSameMachine * 60;
    let nFaults = 0;
    const note = (n: string, from: number, to: number) => {
      if (!cascade.has(n)) cascade.set(n, []);
      cascade.get(n)!.push([from, to]);
    };
    const sB = R.faultMix.suddenBreakdownShare, esc = R.faultMix.escalationProbability;

    for (let t = 0; t < total; t += step) {
      for (const c of usable) {
        const name = c.name;
        const q = pending.get(name)!;
        while (q.length && q[0].at <= t) { age.set(name, age.get(name)! * (1 - q[0].share)); q.shift(); }
        const a = b.get(name)!;
        if (a[t]) continue; // stopped / in maintenance: no wear, no new fault
        const dh = step / 60;
        const a0 = age.get(name)!;
        age.set(name, a0 + dh);
        let mult = 1;
        for (const [f, e] of cascade.get(name) ?? []) if (t >= f && t < e) { mult = Math.max(mult, R.cascade.multiplier); break; }
        const p = 1 - Math.exp(-c.w * mult * (Math.pow((a0 + dh) / eta, beta) - Math.pow(a0 / eta, beta)));
        if (r() >= p) continue;

        // constraints of the plant
        if ((lastMaintEnd.get(name) ?? []).some((end) => t >= end && t < end + cool)) continue;
        if ((lastFault.get(name) ?? []).some((f) => Math.abs(t - f) < gap)) continue;
        const sh = Math.floor(t / shiftMin);
        if ((shiftCount.get(sh) ?? 0) >= settings.maxEventsPerShift) continue;

        const set = sets.get(name)!;
        const fIds = ids(set.failures), bIds = ids(set.breakdowns), cIds = ids(set.corrective);
        let kind: "sudden" | "degradation" | "escalating";
        const u = r();
        if (u < sB && bIds.length) kind = "sudden";
        else if (r() < esc && bIds.length && fIds.length) kind = "escalating";
        else kind = fIds.length ? "degradation" : "sudden";
        if (kind === "sudden" && bIds.length === 0) continue;

        const cmDur = cIds.length ? draw(settings.breakdowns.correctiveRangeMinMinutes, settings.breakdowns.correctiveRangeMaxMinutes, r) : 0;
        const bdDur = draw(settings.breakdowns.durationRangeMinMinutes, settings.breakdowns.durationRangeMaxMinutes, r);
        const place = (s: number, e: number, k: PlanEventKind, sid: string, n: string, severity?: [number, number]) => {
          events.push({ startMinute: s, endMinute: e, periodStart: 0, periodEnd: 0, machine: name, kind: k, scenarioId: sid, note: n, severity });
          markBusy(b, name, s, e);
        };
        let breakdownStart = -1, end = t;
        if (kind === "sudden") {
          if (!isFree(b, name, t, t + bdDur + cmDur)) continue;
          place(t, t + bdDur, "breakdown", pick1(bIds, r), `sudden breakdown, machine stops for ${bdDur} min (age ${a0.toFixed(0)} h)`);
          breakdownStart = t; end = t + bdDur;
        } else if (kind === "degradation") {
          const dur = draw(settings.failures.durationRangeMinMinutes, settings.failures.durationRangeMaxMinutes, r);
          if (!isFree(b, name, t, t + dur)) continue;
          place(t, t + dur, "failure", pick1(fIds, r), `degradation, ${dur} min, caught in time (age ${a0.toFixed(0)} h)`, [R.faultMix.severityStart, 1]);
          end = t + dur;
        } else {
          const pre = draw(R.faultMix.precursorHoursMin * 60, R.faultMix.precursorHoursMax * 60, r);
          if (!isFree(b, name, t, t + pre + bdDur + cmDur)) continue;
          place(t, t + pre, "failure", pick1(fIds, r), `degradation, ${(pre / 60).toFixed(1)} h, NOT caught: escalates to a breakdown (age ${a0.toFixed(0)} h)`, [R.faultMix.severityStart, 1]);
          place(t + pre, t + pre + bdDur, "breakdown", pick1(bIds, r), `breakdown after the degradation, stops for ${bdDur} min`);
          breakdownStart = t + pre; end = t + pre + bdDur;
        }
        if (breakdownStart >= 0 && cmDur > 0) {
          place(end, end + cmDur, "corrective", pick1(cIds, r), `corrective maintenance (${cmDur} min)`);
          resetsExtra.push({ name, at: end + cmDur, share: R.hazard.cmResetsAge });
          pending.get(name)!.push({ at: end + cmDur, share: R.hazard.cmResetsAge });
          pending.get(name)!.sort((x, y) => x.at - y.at);
          lastMaintEnd.get(name)!.push(end + cmDur);
          end += cmDur;
        }
        if (breakdownStart >= 0)
          for (const nb of neighbours.get(name) ?? []) note(nb, breakdownStart, end + R.cascade.hoursAfterRestart * 60);
        shiftCount.set(sh, (shiftCount.get(sh) ?? 0) + 1);
        if (!lastFault.has(name)) lastFault.set(name, []);
        lastFault.get(name)!.push(t);
        nFaults++;
      }
    }
    return { events, resetsExtra, nFaults };
  };

  /* calibrate the Weibull scale so the run lands near the requested number of faults */
  let lo = Math.log(30), hi = Math.log(40000);
  let bestEta = Math.exp((lo + hi) / 2);
  if (usable.length > 0) {
    for (let it = 0; it < 16; it++) {
      const mid = (lo + hi) / 2;
      const n = runFaults(Math.exp(mid), rng(seed === null ? null : seed + 17)).nFaults;
      if (n > targetTotal) lo = mid; else hi = mid; // more faults than wanted -> machines must be more durable
      bestEta = Math.exp(mid);
    }
  }
  const final = usable.length > 0 ? runFaults(bestEta, rng(seed === null ? null : seed + 17)) : { events: [], resetsExtra: [], nFaults: 0 };
  if (usable.length > 0 && Math.abs(final.nFaults - targetTotal) > Math.max(5, targetTotal * 0.2))
    warnings.push(`${final.nFaults} fault starts were generated for a target of ${targetTotal} (shift limit / gaps / calendar decide how many fit)`);
  const timeline: PlanEvent[] = [...baseTimeline, ...final.events];

  /* ---- 4) the period grid ---- */
  const cuts = new Set<number>([0, total]);
  for (const e of timeline) { cuts.add(e.startMinute); cuts.add(e.endMinute); }
  const eventCuts = new Set(cuts);
  const midnight = new Set<number>();
  for (let d = 1; ; d++) {
    const t = minuteAt(y0, m0, d0 + d, 0);
    if (t >= total) break;
    if (t > 0) { cuts.add(t); midnight.add(t); }
  }
  // constant-state events (planned stops) may be cut hourly without changing what they mean; a long degradation
  // must be cut so its ramp shows. Short faults, breakdowns and maintenance keep their own single report.
  const splittable = (e: PlanEvent) =>
    e.kind === "planned_stop" || e.kind === "changeover" ||
    (e.kind === "failure" && e.endMinute - e.startMinute > R.splitDegradationAboveMinutes);
  for (let t = 60; t < total; t += 60) {
    if (eventCuts.has(t) || midnight.has(t)) continue;
    const inside = timeline.some((e) => e.startMinute < t && t < e.endMinute && !splittable(e));
    if (!inside) cuts.add(t);
  }
  const grid = [...cuts].sort((a, b) => a - b).filter((t) => t >= 0 && t <= total);
  const durations: number[] = [];
  for (let i = 0; i < grid.length - 1; i++) if (grid[i + 1] > grid[i]) durations.push(grid[i + 1] - grid[i]);

  /* ---- 5) period -> machine -> scenario id (+ severity of degradations) ---- */
  const plan: Record<number, Record<string, string>> = {};
  const severity: Record<number, Record<string, number>> = {};
  for (const e of timeline) {
    let first = 0, last = 0;
    for (let i = 0; i < durations.length; i++) {
      const ps = grid[i], pe = grid[i + 1];
      if (ps < e.endMinute && pe > e.startMinute) {
        if (!first) first = i + 1;
        last = i + 1;
        (plan[i + 1] ??= {})[e.machine] = e.scenarioId;
        if (e.severity) {
          const mid = (Math.max(ps, e.startMinute) + Math.min(pe, e.endMinute)) / 2;
          const f = (mid - e.startMinute) / Math.max(1, e.endMinute - e.startMinute);
          (severity[i + 1] ??= {})[e.machine] = e.severity[0] + (e.severity[1] - e.severity[0]) * f;
        }
      }
    }
    e.periodStart = first;
    e.periodEnd = last;
  }
  timeline.sort((a, b) => a.startMinute - b.startMinute || a.machine.localeCompare(b.machine));
  return { plan, durations, timeline, warnings, severity };
}

/** readable timeline (also fine for plans of the old generator) */
export function FormatTimeline(g: GeneratedPlan, start: Date): string {
  const at = (minute: number) => new Date(start.getTime() + minute * 60_000).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
  const head = "periods    from                 to                   minutes  machine                        kind         scenario   note";
  const rows = g.timeline.map((e) =>
    `${String(e.periodStart).padStart(4)}-${String(e.periodEnd).padEnd(4)}  ${at(e.startMinute).padEnd(20)} ${at(e.endMinute).padEnd(20)} ${String(e.endMinute - e.startMinute).padEnd(8)} ${e.machine.padEnd(30)} ${e.kind.padEnd(12)} ${e.scenarioId.padEnd(10)} ${e.note}`
  );
  return [head, ...rows, ...(g.warnings.length ? ["", "WARNINGS:", ...g.warnings] : [])].join("\n") + "\n";
}