/* ================================================================== */
/* scenario_generator.ts                                              */
/*                                                                    */
/* Builds a full PLAN (period -> machine -> scenario id) from the     */
/* settings in production_line_settings.ts, plus the period GRID and  */
/* a human-readable timeline.                                         */
/*                                                                    */
/* The grid: periods are cut at every full hour AND at the start and  */
/* end of every event AND at midnight - a 30-minute failure gets its  */
/* own 30-minute report, no report ever crosses a day, and every      */
/* calendar day closes at exactly 24 hours.                           */
/*                                                                    */
/* Logic (all numbers come from the settings file):                   */
/*  - Preventive maintenance runs on its frequency per machine, with  */
/*    the configured jitter (early / late), and the first PM of each  */
/*    machine is spread over `initialSpread` of its frequency so the  */
/*    PMs do not march in lockstep. PM length: durationMinutes.       */
/*  - Failures and breakdowns are drawn randomly (seedable) with per- */
/*    machine weights, BUT a machine is protected by                 */
/*    `cooldownHoursAfterMaintenance` after any PM or CM - no fault   */
/*    right after fresh maintenance. Two faults of the same machine   */
/*    are at least `minGapHoursSameMachine` apart, and at most        */
/*    `maxEventsPerShift` events start in one shift.                  */
/*  - Durations: failure = failures.durationMinutes, breakdown =      */
/*    breakdowns.durationMinutes followed by correctiveMinutes of     */
/*    corrective maintenance - all fixed numbers or [min, max].       */
/* ================================================================== */
import { CreateScenariosFor } from "./Core/Simulation.ts";
import type { AnyMachine, Scenario, ScenarioSet } from "./Core/Types.ts";
import type { LineSettings } from "./production_line_settings.ts";

export type PlanEvent = {
  startMinute: number; // minutes after the simulation start
  endMinute: number;
  periodStart: number; // filled after the grid is built (1-based)
  periodEnd: number;
  machine: string;
  kind: "failure" | "breakdown" | "corrective" | "preventive";
  scenarioId: string;
  note: string;
};
export type GeneratedPlan = {
  plan: Record<number, Record<string, string>>; // period (1-based) -> machine -> scenario id
  durations: number[]; // minutes of every period (the grid)
  timeline: PlanEvent[];
  warnings: string[];
};

/* small seedable RNG (mulberry32) so a scenario can be reproduced exactly */
function rng(seed: number | null): () => number {
  let a = (seed ?? (Date.now() % 2147483647)) >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4297483647 * 4297483647 / 4294967296;
  };
}

export function GeneratePlanLegacy(
  machines: AnyMachine[],
  settings: LineSettings,
  utilityNames: Set<string>,
  start: Date
): GeneratedPlan {
  const totalMinutes = Math.round(settings.simulation.days * 24 * 60);
  /* ---- how many faults the run asks for ----
     The counts in the settings are rates for a 30-day run. A shorter run gets proportionally fewer
     events (but never fewer than one of a kind that was asked for), so the per-shift capacity is
     not eaten by failures before the breakdowns get their turn - a 10-day run must still show
     breakdowns and corrective maintenance. A 30-day run keeps the numbers exactly as written. */
  const scaleDays = Math.min(1, settings.simulation.days / 30);
  const targetOf = (n: number) => (n <= 0 ? 0 : Math.max(1, Math.round(n * scaleDays)));
  const targetF = targetOf(settings.failures.count);
  const targetB = targetOf(settings.breakdowns.count);
  /* every shift can start at most `maxEventsPerShift` faults; failures are placed first, so their
     share is capped to leave room for the breakdowns */
  const shiftSlots = Math.max(1, Math.ceil(totalMinutes / (settings.shiftHours * 60))) * settings.maxEventsPerShift;
  const failureBudget = Math.max(0, shiftSlots - targetB);
  const targetFitted = Math.min(targetF, failureBudget);
  const rand = rng(settings.randomSeed);
  const U = (lo: number, hi: number) => lo + rand() * (hi - lo);
  const pick1 = <T>(arr: T[]): T => arr[Math.min(arr.length - 1, Math.floor(rand() * arr.length))];
  const draw = (min: number, max: number) => Math.max(1, Math.round(U(Math.min(min, max), Math.max(min, max))));

  /* ---- discover the scenario ids every machine offers ---- */
  const all = CreateScenariosFor(machines, [settings.simulation.periodMinutes]);
  const sets = new Map<string, ScenarioSet<any>>();
  const byId = (list: Scenario<any>[]) => list.map((s) => s.Identity.id);
  for (const mac of machines) sets.set(mac.name, all[settings.simulation.periodMinutes][mac.name] as ScenarioSet<any>);

  /* ---- which machines can be targeted by failures / breakdowns ---- */
  const flow = machines.filter((mac) => !utilityNames.has(mac.name)).map((mac) => mac.name);
  const utils = machines.filter((mac) => utilityNames.has(mac.name)).map((mac) => mac.name);
  const targetList =
    settings.targets.machines === "all" ? flow : settings.targets.machines.filter((n) => flow.includes(n));
  const candidates: { name: string; weight: number }[] = [
    ...targetList.map((name) => ({ name, weight: 1 })),
    ...(settings.targets.includeUtilities ? utils.map((name) => ({ name, weight: settings.targets.utilityWeight })) : []),
  ];
  // faults are spread over the machines: every draw is biased towards the machines with the
  // fewest faults so far (weight / (1 + faults)), and while some machine still has NO fault and
  // enough events remain to cover it, only uncovered machines are drawn (guaranteed coverage)
  const faultCount = new Map<string, number>(); // machine -> failures + breakdowns so far
  const faultsOf = (name: string) => faultCount.get(name) ?? 0;
  const countFault = (name: string) => faultCount.set(name, faultsOf(name) + 1);
  const eventsLeft = () =>
    Math.max(0, targetF - placedF) + Math.max(0, targetB - placedB);
  let placedF = 0;
  let placedB = 0;
  const weightedPick = (weights: Record<string, number>, has: (s: ScenarioSet<any>) => Scenario<any>[]): string | null => {
    let pool = candidates
      .filter((c) => has(sets.get(c.name)!).length > 0 && c.weight > 0)
      .map((c) => ({ name: c.name, w: c.weight * (weights[c.name] ?? 1) }));
    if (pool.length === 0) return null;
    const uncovered = pool.filter((p) => faultsOf(p.name) === 0);
    if (uncovered.length > 0 && eventsLeft() >= uncovered.length) pool = uncovered; // coverage first
    const biased = pool.map((p) => ({ name: p.name, w: p.w / (1 + faultsOf(p.name)) }));
    const total = biased.reduce((s, p) => s + p.w, 0);
    if (total <= 0) return null;
    let r = rand() * total;
    for (const p of biased) { r -= p.w; if (r <= 0) return p.name; }
    return biased[biased.length - 1].name;
  };

  /* ---- event bookkeeping (all in minutes) ---- */
  const busy = new Map<string, [number, number][]>(); // machine -> occupied [start, end) intervals
  const overlaps = (machine: string, s: number, e: number) =>
    (busy.get(machine) ?? []).some(([bs, be]) => s < be && e > bs);
  const mark = (machine: string, s: number, e: number) => {
    if (!busy.has(machine)) busy.set(machine, []);
    busy.get(machine)!.push([s, e]);
  };
  const maintenanceEnds = new Map<string, number[]>(); // machine -> minutes its PMs / CMs ended
  const inCooldown = (machine: string, s: number, _e: number) => {
    const cool = settings.cooldownHoursAfterMaintenance * 60;
    // a fault may not start inside the cooldown window after ANY finished maintenance of this machine
    return (maintenanceEnds.get(machine) ?? []).some((end) => s >= end && s < end + cool);
  };
  const addMaintenanceEnd = (machine: string, end: number) => {
    if (!maintenanceEnds.has(machine)) maintenanceEnds.set(machine, []);
    maintenanceEnds.get(machine)!.push(end);
  };
  const faultStarts = new Map<string, number[]>(); // machine -> start minutes of its failures / breakdowns
  const tooSoonAfterFault = (machine: string, s: number) => {
    const gap = settings.minGapHoursSameMachine * 60;
    // two faults of the same machine stay at least `minGapHoursSameMachine` apart, in EITHER direction
    return (faultStarts.get(machine) ?? []).some((f) => Math.abs(s - f) < gap);
  };
  const addFaultStart = (machine: string, s: number) => {
    if (!faultStarts.has(machine)) faultStarts.set(machine, []);
    faultStarts.get(machine)!.push(s);
  };
  const shiftOf = (minute: number) => Math.floor(minute / (settings.shiftHours * 60));
  const shiftCount = new Map<number, number>();
  const timeline: PlanEvent[] = [];
  const warnings: string[] = [];
  const addEvent = (machine: string, s: number, e: number, kind: PlanEvent["kind"], scenarioId: string, note: string) => {
    mark(machine, s, e);
    timeline.push({ startMinute: s, endMinute: e, periodStart: 0, periodEnd: 0, machine, kind, scenarioId, note });
  };

  /* ---- 1) preventive maintenance on its frequency (+ jitter, staggered start) ---- */
  for (const mac of machines) {
    const set = sets.get(mac.name)!;
    const pmIds = byId(set.preventive);
    const freq = (settings.preventiveMaintenance.perMachine[mac.name] ?? settings.preventiveMaintenance.defaultHours) * 60;
    if (pmIds.length === 0 || freq <= 0) continue;
    /* a run shorter than the frequency must still be maintained: whole PM cycles are compressed
       into the run, so every machine is serviced at least once and no stretch of the run is bare */
    const cycle = freq > totalMinutes / 2 ? totalMinutes / Math.max(1, Math.ceil(totalMinutes / freq)) : freq;
    const [lo, hi] = settings.preventiveMaintenance.initialSpread;
    let t = cycle * U(lo, hi); // first PM is spread so the machines do not synchronize
    const j = settings.preventiveMaintenance.jitter;
    while (t < totalMinutes) {
      const dur = Math.min(draw(settings.preventiveMaintenance.durationRangeMinMinutes, settings.preventiveMaintenance.durationRangeMaxMinutes), totalMinutes - Math.floor(t));
      if (dur < 1) break;
      let s = Math.floor(t);
      while (s + dur <= totalMinutes && overlaps(mac.name, s, s + dur)) s++; // never pile two events together
      if (s + dur > totalMinutes) break;
      addEvent(mac.name, s, s + dur, "preventive", pick1(pmIds), `PM every ${freq / 60} h${cycle !== freq ? ` (compressed to ${(cycle / 60).toFixed(1)} h for this ${settings.simulation.days}-day run)` : ""} (this one at ${(t / 60).toFixed(1)} h of the run)`);
      addMaintenanceEnd(mac.name, s + dur);
      t += cycle * (1 + U(-j, j)); // may be early or late
    }
  }

  /* ---- 2) failures (degradations) ---- */
  for (let attempt = 0; attempt < targetFitted * 200 && placedF < targetFitted; attempt++) {
    const name = weightedPick(settings.failures.weights, (s) => s.failures);
    if (!name) { warnings.push("no machine has failure scenarios - failures skipped"); break; }
    const dur = draw(settings.failures.durationRangeMinMinutes, settings.failures.durationRangeMaxMinutes);
    if (dur >= totalMinutes) { warnings.push("failure duration is longer than the whole run"); break; }
    const s = Math.floor(rand() * (totalMinutes - dur));
    if (overlaps(name, s, s + dur) || inCooldown(name, s, s + dur) || tooSoonAfterFault(name, s)) continue;
    const sh = shiftOf(s);
    if ((shiftCount.get(sh) ?? 0) >= settings.maxEventsPerShift) continue;
    addEvent(name, s, s + dur, "failure", pick1(byId(sets.get(name)!.failures)), `degradation, ${dur} min`);
    shiftCount.set(sh, (shiftCount.get(sh) ?? 0) + 1);
    addFaultStart(name, s);
    countFault(name);
    placedF++;
  }
  if (placedF < targetFitted) warnings.push(`only ${placedF} of ${targetFitted} requested failures fitted the constraints (cooldown / shift limit / gaps)`);
  else if (targetFitted < targetF) warnings.push(`${targetF} failures requested, ${targetFitted} kept to leave shift capacity for the ${targetB} breakdowns`);

  /* ---- 3) breakdowns (+ corrective maintenance right after) ---- */
  for (let attempt = 0; attempt < targetB * 200 && placedB < targetB; attempt++) {
    const name = weightedPick(settings.breakdowns.weights, (s) => s.breakdowns);
    if (!name) { warnings.push("no machine has breakdown scenarios - breakdowns skipped"); break; }
    const set = sets.get(name)!;
    const cmIds = byId(set.corrective);
    const bdDur = draw(settings.breakdowns.durationRangeMinMinutes, settings.breakdowns.durationRangeMaxMinutes);
    const cmDur = cmIds.length > 0 ? draw(settings.breakdowns.correctiveRangeMinMinutes, settings.breakdowns.correctiveRangeMaxMinutes) : 0;
    const need = bdDur + cmDur;
    if (need >= totalMinutes) { warnings.push("breakdown + corrective duration is longer than the whole run"); break; }
    const s = Math.floor(rand() * (totalMinutes - need));
    if (overlaps(name, s, s + need) || inCooldown(name, s, s + need) || tooSoonAfterFault(name, s)) continue;
    const sh = shiftOf(s);
    if ((shiftCount.get(sh) ?? 0) >= settings.maxEventsPerShift) continue;
    addEvent(name, s, s + bdDur, "breakdown", pick1(byId(set.breakdowns)), `machine stops for ${bdDur} min`);
    if (cmDur > 0) {
      addEvent(name, s + bdDur, s + need, "corrective", pick1(cmIds), `corrective maintenance (${cmDur} min) after the breakdown`);
      addMaintenanceEnd(name, s + need);
    }
    shiftCount.set(sh, (shiftCount.get(sh) ?? 0) + 1);
    addFaultStart(name, s);
    countFault(name);
    placedB++;
  }
  if (placedB < targetB) warnings.push(`only ${placedB} of ${targetB} requested breakdowns fitted the constraints`);

  /* ---- 4) the period grid: hourly + event boundaries + midnight ----
     An event is never split by the hourly grid: a full hour tick that falls strictly INSIDE an
     event is dropped, so every event gets its own uninterrupted report of exactly its length
     (only midnight still cuts - a day must close at 24:00). */
  const cuts = new Set<number>([0, totalMinutes]);
  for (const e of timeline) { cuts.add(e.startMinute); cuts.add(e.endMinute); }
  const eventCuts = new Set(cuts);
  const midnightCuts = new Set<number>();
  // midnights come from the calendar, not from "+1440 minutes": on a daylight-saving day the day has 1380 or 1500 minutes
  // (and when the clock jumps over 00:00, the first instant of the day is 01:00)
  for (let d = 1; ; d++) {
    const t = Math.round((new Date(start.getFullYear(), start.getMonth(), start.getDate() + d).getTime() - start.getTime()) / 60_000);
    if (t >= totalMinutes) break;
    if (t > 0) { cuts.add(t); midnightCuts.add(t); }
  }
  for (let t = 60; t < totalMinutes; t += 60) {
    if (eventCuts.has(t) || midnightCuts.has(t)) continue;
    const insideEvent = timeline.some((e) => e.startMinute < t && t < e.endMinute);
    if (!insideEvent) cuts.add(t);
  }
  const grid = [...cuts].sort((a, b) => a - b).filter((t) => t >= 0 && t <= totalMinutes);
  const durations: number[] = [];
  for (let i = 0; i < grid.length - 1; i++) if (grid[i + 1] > grid[i]) durations.push(grid[i + 1] - grid[i]);

  /* ---- 5) period -> machine -> scenario id ---- */
  const plan: Record<number, Record<string, string>> = {};
  for (const e of timeline) {
    let first = 0, last = 0;
    for (let i = 0; i < durations.length; i++) {
      const ps = grid[i], pe = grid[i + 1];
      if (ps < e.endMinute && pe > e.startMinute) {
        if (!first) first = i + 1;
        last = i + 1;
        (plan[i + 1] ??= {})[e.machine] = e.scenarioId;
      }
    }
    e.periodStart = first;
    e.periodEnd = last;
  }
  timeline.sort((a, b) => a.startMinute - b.startMinute || a.machine.localeCompare(b.machine));
  return { plan, durations, timeline, warnings };
}

/** the timeline as a readable text table (written next to the report) */
export function FormatTimeline(g: GeneratedPlan, start: Date): string {
  const at = (minute: number) => new Date(start.getTime() + minute * 60_000).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
  const head = "periods    from                 to                   minutes  machine                        kind        scenario   note";
  const rows = g.timeline.map((e) =>
    `${String(e.periodStart).padStart(4)}-${String(e.periodEnd).padEnd(4)}  ${at(e.startMinute).padEnd(20)} ${at(e.endMinute).padEnd(20)} ${String(e.endMinute - e.startMinute).padEnd(8)} ${e.machine.padEnd(30)} ${e.kind.padEnd(11)} ${e.scenarioId.padEnd(10)} ${e.note}`
  );
  return [head, ...rows, ...(g.warnings.length ? ["", "WARNINGS:", ...g.warnings] : [])].join("\n") + "\n";
}