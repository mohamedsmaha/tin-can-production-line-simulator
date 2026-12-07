/* Fuzz loop: many random settings + seeds -> generator + engine + validation + sanity checks (no Excel). */
import { appendFileSync, writeFileSync } from "node:fs";
import { SimulateLine, pickById } from "../Core/Simulation.ts";
import { ValidateLine } from "../Core/Validation.ts";
import { SETTINGS } from "../production_line_settings.ts";
import type { LineSettings } from "../production_line_settings.ts";
import { GeneratePlan } from "../scenario_generator.ts";
import { MACHINES, BUFFERS, UTILITIES, UTILITY_NAMES, PRODUCTION_FLOW, UNIT_RATIO, PASS_THROUGH } from "../main.ts";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];
const ri = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

export function MakeCase(i: number) {
  const r = rng(1000003 * (i + 1));
  const days = pick(r, [1, 2, 3, 5, 7, 10, 14, 20, 30, 30, 30, 45]);
  const fMax = Math.ceil(days * 4), bMax = Math.ceil(days * 2.5);
  const f = pick(r, [0, 1, ri(r, 0, 5), ri(r, 0, fMax), ri(r, 0, fMax), fMax]);
  const b = pick(r, [0, 1, ri(r, 0, 3), ri(r, 0, bMax), ri(r, 0, bMax), bMax]);
  const fmin = ri(r, 10, 90), bmin = ri(r, 10, 90), cmin = ri(r, 20, 90), pmin = ri(r, 10, 60);
  const hh = pick(r, ["00:00", "06:00", "06:00", "13:30", "22:45", "23:59", "00:01"]);
  const day = pick(r, ["2026-01-01", "2026-02-28", "2026-03-27", "2026-12-31", "2027-02-27", "2028-02-28", "2026-10-30"]);
  const s: LineSettings = JSON.parse(JSON.stringify(SETTINGS));
  s.simulation = { start: `${day}T${hh}`, days, periodMinutes: 60 };
  s.randomSeed = ri(r, 1, 2 ** 30);
  s.targets.utilityWeight = pick(r, [0, 0, 0, 0.5, 1]);
  s.failures = { count: f, durationRangeMinMinutes: fmin, durationRangeMaxMinutes: fmin + ri(r, 0, 180), weights: r() < 0.5 ? {} : { CuppingPressData: 1 + r() * 3 } };
  s.breakdowns = { count: b, durationRangeMinMinutes: bmin, durationRangeMaxMinutes: bmin + ri(r, 0, 150), correctiveRangeMinMinutes: cmin, correctiveRangeMaxMinutes: cmin + ri(r, 0, 120), weights: {} };
  s.maxEventsPerShift = ri(r, 1, 5);
  s.shiftHours = pick(r, [6, 8, 8, 12]);
  s.minGapHoursSameMachine = pick(r, [0, 1, 6, 12, 24]);
  s.preventiveMaintenance = { defaultHours: pick(r, [0, 12, 24, 48, 72, 168, 336]), perMachine: r() < 0.5 ? {} : { SheetFeedingData: pick(r, [6, 24, 72]), CuppingPressData: pick(r, [0, 48, 96]) }, jitter: pick(r, [0, 0.1, 0.2, 0.5]), initialSpread: pick(r, [[0.3, 1.0], [0, 1], [0.9, 1.0]]) as [number, number], durationRangeMinMinutes: pmin, durationRangeMaxMinutes: pmin + ri(r, 0, 60) };
  s.cooldownHoursAfterMaintenance = pick(r, [0, 6, 24, 48, 96]);
  const bufMul = pick(r, [0.05, 0.25, 1, 1, 2]);
  return { s, bufMul, noiseSeed: ri(r, 1, 2 ** 30) };
}

function seedRandom(seed: number) { const g = rng(seed); Math.random = g; }

export function RunCase(i: number): { errs: string[]; info: any } {
  const { s, bufMul, noiseSeed } = MakeCase(i);
  const errs: string[] = [];
  const start = new Date(s.simulation.start);
  seedRandom(s.randomSeed!);
  const g = GeneratePlan(MACHINES, s, UTILITY_NAMES, start);
  const total = g.durations.reduce((a, b) => a + b, 0);
  if (total !== s.simulation.days * 1440) errs.push(`durations sum ${total} != ${s.simulation.days * 1440}`);
  // midnight crossing (local time of the process)
  let t = start.getTime();
  g.durations.forEach((d, k) => {
    const st = new Date(t), en = new Date(t + d * 60000);
    const midnightAfter = new Date(st.getFullYear(), st.getMonth(), st.getDate() + 1).getTime();
    if (en.getTime() > midnightAfter && en.getTime() !== new Date(en.getFullYear(), en.getMonth(), en.getDate()).getTime()) errs.push(`period ${k + 1} crosses midnight`);
    if (!(d > 0)) errs.push(`period ${k + 1} duration ${d}`);
    t += d * 60000;
  });
  seedRandom(noiseSeed);
  const buffers = BUFFERS.map((b) => ({ ...b, capacity: b.capacity * bufMul }));
  const report = SimulateLine(MACHINES, {
    start, periods: g.durations.length, periodMinutes: 60, periodDurations: g.durations, buffers,
    productionFlow: PRODUCTION_FLOW, utilities: UTILITIES, flow: { unitRatio: UNIT_RATIO },
    pick: (m, p, set) => { const id = g.plan[p]?.[m.name]; return id ? pickById(id)(set) : set.operating[0]; },
  });
  if (Object.keys(report).length !== g.durations.length) errs.push(`report has ${Object.keys(report).length} periods, expected ${g.durations.length}`);
  const issues = ValidateLine(report, MACHINES, { productionFlow: PRODUCTION_FLOW, utilities: UTILITIES.map((u) => ({ name: u.name, dependents: u.dependents })), periodMinutes: 60, flow: { unitRatio: UNIT_RATIO }, passThrough: PASS_THROUGH });
  const ve = issues.filter((x) => x.severity === "error");
  if (ve.length) errs.push(`validation: ${ve.length} errors, e.g. ${JSON.stringify(ve[0]).slice(0, 300)}`);
  // NaN / Infinity / negative scan
  let nan = 0, neg = 0, exN = "", exG = "";
  for (const id of Object.keys(report)) {
    const p: any = (report as any)[id];
    for (const [mn, d] of Object.entries<any>(p.Data)) {
      for (const [k, v] of Object.entries<any>(d.Data ?? {})) {
        if (typeof v === "number") {
          if (!Number.isFinite(v)) { nan++; if (!exN) exN = `${id}/${mn}/${k}=${v}`; }
          else if (v < 0 && !/Dew Point|Temperature/i.test(k)) { neg++; if (!exG) exG = `${id}/${mn}/${k}=${v}`; }
        }
      }
    }
  }
  if (nan) errs.push(`${nan} NaN/Infinity values, e.g. ${exN}`);
  if (neg) errs.push(`${neg} negative values, e.g. ${exG}`);
  return { errs, info: { days: s.simulation.days, ev: g.timeline.length, f: s.failures.count, b: s.breakdowns.count } };
}

const [a0, a1, outFile] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 5), process.argv[4] ?? "/tmp/fuzz.log"];
if (process.argv[1] && /fuzz\.ts$/.test(process.argv[1])) {
  let bad = 0; const t0 = Date.now();
  for (let i = a0; i < a1; i++) {
    let res;
    try { res = RunCase(i); } catch (e: any) { res = { errs: [`THROW ${String(e?.stack ?? e).slice(0, 600)}`], info: {} }; }
    writeFileSync('/tmp/fuzz.last', String(i));
    if (res.errs.length) { bad++; appendFileSync(outFile, `case ${i}: ${JSON.stringify(res.info)}\n  ${res.errs.join("\n  ")}\n`); }
  }
  appendFileSync(outFile, `DONE ${a0}..${a1} bad=${bad} secs=${((Date.now() - t0) / 1000).toFixed(0)}\n`);
}
