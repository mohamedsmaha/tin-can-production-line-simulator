/* Buffer run check: runs the real engine for 10 days and 30 days and prints the numbers the
 * buffer design report quotes. Nothing is mocked.
 * Run:  node tests/buffer_run_check.ts */
import { RunLine, BUFFERS, MACHINES, PRODUCTION_FLOW, UTILITIES, PASS_THROUGH, CONFIG, UNIT_RATIO } from "../main.ts";
import { GetLineAnalysis } from "../Core/Simulation.ts";
import { ValidateLine } from "../Core/Validation.ts";
import type { FullReport } from "../Core/Types.ts";

function seed(seedValue: number) {
  let a = seedValue >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const run = (periods: number) => { seed(20260101); return RunLine({}, BUFFERS, periods); };
const errorsOf = (r: FullReport) =>
  ValidateLine(r, MACHINES, {
    productionFlow: PRODUCTION_FLOW,
    utilities: UTILITIES.map((u) => ({ name: u.name, dependents: u.dependents })),
    periodMinutes: CONFIG.periodMinutes,
    flow: { unitRatio: UNIT_RATIO },
    passThrough: PASS_THROUGH,
  }).filter((i) => i.severity === "error");
const totalOf = (r: FullReport, m: string, k: string) => {
  let s = 0;
  for (const p of Object.values(r) as any[]) s += Number(p.Data[m]?.Data[k] ?? 0);
  return s;
};

for (const periods of [240, 720]) {
  const r = run(periods);
  const periodsOut = GetLineAnalysis(r)!.periods;
  let blocked = 0, starved = 0, inflow = 0, outflow = 0, bad = 0, full = 0, empty = 0;
  for (const p of periodsOut) {
    for (const b of p.buffers) {
      blocked += b.blocked;
      starved += b.starved;
      inflow += b.inflow;
      outflow += b.outflow;
      if (Math.abs(b.levelStart + b.inflow - b.outflow - b.levelEnd) > 1) bad++;
      if (b.levelEnd < -0.5 || b.levelEnd > b.capacity + 0.5) bad++;
      if (b.capacity > 0 && b.levelEnd >= b.capacity - 0.5) full++;
      if (b.levelEnd <= 0.5) empty++;
    }
  }
  const rows = periodsOut.length * periodsOut[0].buffers.length;
  console.log(`== ${periods} periods (${periods / 24} days), ${periodsOut[0].buffers.length} buffers, ${rows} buffer-period rows`);
  console.log(`   feeder sheets      : ${Math.round(totalOf(r, "SheetFeedingData", "Total Production"))}`);
  console.log(`   press cups         : ${Math.round(totalOf(r, "CuppingPressData", "Total Production"))}`);
  console.log(`   bodymaker cans     : ${Math.round(totalOf(r, "BodyMakerData", "Total Production"))}`);
  console.log(`   palletizer cans    : ${Math.round(totalOf(r, "PalletizerData", "Total Production"))}`);
  console.log(`   rejects (palletizer): ${Math.round(totalOf(r, "PalletizerData", "Rejected Production"))}`);
  console.log(`   blocked units      : ${Math.round(blocked)}`);
  console.log(`   starved units      : ${Math.round(starved)}`);
  console.log(`   sum inflow / outflow: ${Math.round(inflow)} / ${Math.round(outflow)}`);
  console.log(`   buffer rows full   : ${full} of ${rows}, empty: ${empty}`);
  console.log(`   mass-balance breaks: ${bad}`);
  console.log(`   validation errors  : ${errorsOf(r).length}`);
  let bq = 0, bt = 0, st = 0;
  for (const m of MACHINES) {
    bq += totalOf(r, m.name, "Blocked Quantity");
    bt += totalOf(r, m.name, "Blocked Time");
    st += totalOf(r, m.name, "Starved Time");
  }
  console.log(`   machines: Blocked Quantity ${Math.round(bq)}, Blocked Time ${Math.round(bt)} min, Starved Time ${Math.round(st)} min`);
  const perBuf = new Map<string, number>();
  for (const p of periodsOut) for (const b of p.buffers) perBuf.set(b.name, (perBuf.get(b.name) ?? 0) + b.blocked);
  const top = [...perBuf.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
  console.log("   top buffers by blocked: " + top.map(([n, v]) => `${n} ${Math.round(v)}`).join(" | "));
  const finals = periodsOut[periodsOut.length - 1].buffers.filter((b) => b.capacity > 0 && b.levelEnd > 0.5).length;
  console.log(`   buffers holding stock at the end: ${finals}`);
}
