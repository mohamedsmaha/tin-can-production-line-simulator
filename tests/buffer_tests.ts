/* Buffer-system tests (the ten cases the buffer design must satisfy).
 * Run:  node tests/buffer_tests.ts
 * Every test runs the REAL engine (RunLine) and reads the buffer rows of the line analysis.
 * Nothing is mocked: the numbers below come from the machines' own equations. */
import { GetLineAnalysis } from "../Core/Simulation.ts";
import type { BufferPeriod } from "../Core/Simulation.ts";
import { ValidateLine } from "../Core/Validation.ts";
import type { FullReport } from "../Core/Types.ts";
import { RunLine as RunLineRaw, MACHINES, BUFFERS, UTILITIES, PRODUCTION_FLOW, UNIT_RATIO, PASS_THROUGH, CONFIG } from "../main.ts";

/* same seed as the other tests: the engine draws its noise from Math.random */
function seedRandom(seed: number) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* every case below is written in hours (h5, h6, 10 h), so it runs at 60 minutes a period whatever the line
 * settings say: a longer period changes what fits in one period (the buffer saturates and the cups it blocked are
 * released in the next one), and these cases are about the buffer's behaviour, not about the reporting period */
const TEST_PERIOD_MINUTES = 60;
const RunLine: typeof RunLineRaw = (plan, buffers, periods, periodMinutes = TEST_PERIOD_MINUTES) => {
  seedRandom(20260101);
  return RunLineRaw(plan, buffers, periods, periodMinutes);
};

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => {
  if (!ok) failed++;
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${name} - ${detail}`);
};
const say = (s: string) => console.log(s);
const an = (r: FullReport, p: number) => GetLineAnalysis(r)!.periods.find((x) => x.id === p)!;
const buf = (r: FullReport, p: number, from: string) => an(r, p).buffers.find((b) => b.name.startsWith(from))!;
const val = (r: FullReport, p: number, m: string, k: string) => Number(r[p].Data[m]?.Data[k] ?? 0);
const total = (r: FullReport, m: string, k: string, from: number, to: number) => {
  let s = 0; for (let p = from; p <= to; p++) s += val(r, p, m, k); return s;
};
const everyBuffer = (r: FullReport): { p: number; b: BufferPeriod }[] =>
  GetLineAnalysis(r)!.periods.flatMap((p) => p.buffers.map((b) => ({ p: p.id, b })));
function errorsOf(r: FullReport) {
  return ValidateLine(r, MACHINES, {
    productionFlow: PRODUCTION_FLOW, utilities: UTILITIES.map((u) => ({ name: u.name, dependents: u.dependents })),
    periodMinutes: TEST_PERIOD_MINUTES, flow: { unitRatio: UNIT_RATIO }, passThrough: PASS_THROUGH,
  }).filter((i) => i.severity === "error");
}
function conservation(r: FullReport) {
  const bad: string[] = [];
  for (const { p, b } of everyBuffer(r)) {
    if (Math.abs(b.levelStart + b.inflow - b.outflow - b.levelEnd) > 1) bad.push(`p${p} ${b.name}: ${b.levelStart}+${b.inflow}-${b.outflow} != ${b.levelEnd}`);
    if (b.levelEnd < -0.5 || b.levelEnd > b.capacity + 0.5) bad.push(`p${p} ${b.name}: level ${b.levelEnd} outside 0..${b.capacity}`);
    if (b.levelStart < -0.5 || b.levelStart > b.capacity + 0.5) bad.push(`p${p} ${b.name}: levelStart ${b.levelStart} outside 0..${b.capacity}`);
    if (b.outflow > b.requested + 1) bad.push(`p${p} ${b.name}: outflow ${b.outflow} > requested ${b.requested}`);
    if (b.starved < 0 || b.blocked < 0) bad.push(`p${p} ${b.name}: negative starved/blocked`);
  }
  return bad;
}
const N = 10;

say("Buffer 1 - normal running (no events, 10 h)");
{
  const r = RunLine({}, BUFFERS, N);
  const bad = conservation(r);
  check("every buffer conserves its material and stays inside 0..capacity", bad.length === 0, bad.slice(0, 2).join(" | ") || "26 buffers x 10 periods");
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
  const out = total(r, "PalletizerData", "Total Production", 1, N);
  check("the line produces and the product reaches the palletizer", out > 0, `palletizer ${Math.round(out)} cans in ${N} h`);
  const blocked = everyBuffer(r).reduce((n, { b }) => n + b.blocked, 0);
  check("blocking is recorded, not lost silently", blocked > 0, `${Math.round(blocked)} units held back by full buffers over the run`);
}

say("Buffer 2 - upstream machine stops: the downstream keeps running from the stock in the buffer");
{
  // the bodymaker is slowed first (hours 2-4) so its infeed buffer fills, then the press stops (hours 5-6)
  const r = RunLine({
    2: { BodyMakerData: "F-023" }, 3: { BodyMakerData: "F-023" }, 4: { BodyMakerData: "F-023" },
    5: { CuppingPressData: "OPM-5" }, 6: { CuppingPressData: "OPM-5" },
  }, BUFFERS, N);
  const b4 = buf(r, 4, "CupTransferConveyorData -> BodyMakerData");
  const b5 = buf(r, 5, "CupTransferConveyorData -> BodyMakerData");
  check("the buffer holds stock when the press stops", b4.levelEnd > 100, `level h4 ${Math.round(b4.levelEnd)} of ${b4.capacity}`);
  check("the press stops and passes nothing on", val(r, 5, "CuppingPressData", "Total Production") === 0 && b5.inflow === 0,
    `press ${val(r, 5, "CuppingPressData", "Total Production")} cups, inflow ${b5.inflow}`);
  check("the machine after it keeps producing from the stock", val(r, 5, "BodyMakerData", "Total Production") > 0,
    `bodymaker ${Math.round(val(r, 5, "BodyMakerData", "Total Production"))} cans in h5 with the press stopped`);
  check("the stock is drawn down to nothing", b5.levelEnd <= 0.5 && b5.outflow > 0,
    `level ${Math.round(b5.levelStart)} -> ${Math.round(b5.levelEnd)}, outflow ${Math.round(b5.outflow)}`);
  check("once the stock is gone the machine stops too", val(r, 6, "BodyMakerData", "Total Production") === 0,
    `bodymaker ${val(r, 6, "BodyMakerData", "Total Production")} cans in h6`);
  check("the line comes back after the stoppage", total(r, "PalletizerData", "Total Production", 7, 8) > 0,
    `palletizer h7-h8 ${Math.round(total(r, "PalletizerData", "Total Production", 7, 8))} cans`);
  check("conservation and validation hold through the stoppage", conservation(r).length === 0 && errorsOf(r).length === 0,
    `${conservation(r).length} balance breaks, ${errorsOf(r).length} validation errors`);
}

say("Buffer 3 - downstream machine stops (CanWasherData stopped, hours 3-4)");
{
  const r = RunLine({ 3: { CanWasherData: "OPM-19" }, 4: { CanWasherData: "OPM-19" } }, BUFFERS, N);
  const b8 = buf(r, 4, "TrimmedCanConveyorData -> CanWasherData");
  check("the buffer in front of the stopped machine fills to its capacity", Math.abs(b8.levelEnd - b8.capacity) <= 1, `level ${b8.levelEnd} of ${b8.capacity}`);
  check("the machine before it is blocked and the loss is recorded", b8.blocked > 0, `${Math.round(b8.blocked)} units blocked in h4`);
  check("blocked production is charged to the machine, not written as scrap",
    val(r, 4, "TrimmingData", "Blocked Quantity") > 0 && val(r, 4, "TrimmingData", "Rejected Production") <= val(r, 2, "TrimmingData", "Rejected Production") + 1,
    `Blocked Quantity ${Math.round(val(r, 4, "TrimmingData", "Blocked Quantity"))}, rejects ${Math.round(val(r, 4, "TrimmingData", "Rejected Production"))}`);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
}

say("Buffer 4 - speed balance: the press rating against the feeder and the line");
{
  const r = RunLine({}, BUFFERS, N);
  const press = total(r, "CuppingPressData", "Total Production", 1, N);
  const sheets = total(r, "SheetFeedingData", "Total Production", 1, N);
  const palletizer = total(r, "PalletizerData", "Total Production", 1, N);
  let pressBlocked = 0;
  for (let p = 1; p <= N; p++) pressBlocked += val(r, p, "CuppingPressData", "Blocked Quantity");
  const withStock = everyBuffer(r).filter(({ b }) => b.name.startsWith("CuppingPressData ->") && b.levelEnd > 0).length;
  check("the press is fed by the feeder, not by its own rating", Math.abs(press - sheets * 6) < sheets * 0.05,
    `${Math.round(sheets)} sheets x 6 = ${Math.round(sheets * 6)} cups against ${Math.round(press)} cups made`);
  check("the press is not held back by a full buffer", pressBlocked === 0, `${Math.round(pressBlocked)} cups blocked over ${N} periods`);
  check("its buffer does not fill up", withStock === 0, `${withStock} of ${N} periods with stock in the press buffer`);
  check("what leaves the press matches the line's rated 34,700 can/h", Math.abs(press / N - 34700) < 0.05 * 34700,
    `${Math.round(press / N)} cup/h against 34,700 can/h; the palletizer made ${Math.round(palletizer / N)} can/h`);
}

say("Buffer 5 - downstream faster than upstream (BodyMakerData degraded, hours 4-6)");
{
  const base = RunLine({}, BUFFERS, N);
  const slow = RunLine({ 4: { BodyMakerData: "F-023" }, 5: { BodyMakerData: "F-023" }, 6: { BodyMakerData: "F-023" } }, BUFFERS, N);
  const b5 = (r: FullReport, p: number) => buf(r, p, "CupTransferConveyorData -> BodyMakerData");
  const lvlSlow = b5(slow, 5).levelEnd, lvlBase = b5(base, 5).levelEnd;
  check("the buffer in front of the slowed machine fills up and keeps it fed", lvlSlow >= lvlBase + 100 && lvlSlow >= 0.8 * b5(slow, 5).capacity,
    `level h5 ${Math.round(lvlBase)} -> ${Math.round(lvlSlow)} of ${b5(slow, 5).capacity}`);
  check("the slowed machine still has material in front of it the whole time", conservation(slow).length === 0,
    `${conservation(slow).length} conservation breaks over 10 periods`);
  check("the line makes less", total(slow, "PalletizerData", "Total Production", 4, 6) < total(base, "PalletizerData", "Total Production", 4, 6),
    `palletizer ${Math.round(total(slow, "PalletizerData", "Total Production", 4, 6))} vs ${Math.round(total(base, "PalletizerData", "Total Production", 4, 6))}`);
}

say("Buffer 6 - a full buffer blocks the upstream machine (Palletizer stopped, hours 4-5)");
{
  const r = RunLine({ 4: { PalletizerData: "OPM-57" }, 5: { PalletizerData: "OPM-57" } }, BUFFERS, N);
  const last = buf(r, 5, "AccumulationConveyorData -> PalletizerData");
  check("the last buffer is full", Math.abs(last.levelEnd - last.capacity) <= 1, `level ${last.levelEnd} of ${last.capacity}`);
  check("the accumulation conveyor is blocked", last.blocked > 0, `${Math.round(last.blocked)} units blocked in h5`);
  check("the blocking reaches further upstream", everyBuffer(r).filter(({ p, b }) => p === 5 && b.blocked > 0).length > 1,
    `${everyBuffer(r).filter(({ p, b }) => p === 5 && b.blocked > 0).length} buffers blocking in h5`);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
}

say("Buffer 7 - an empty buffer starves the downstream machine (feeder stopped, hours 3-4)");
{
  const r = RunLine({ 3: { SheetFeedingData: "OPM-1" }, 4: { SheetFeedingData: "OPM-1" } }, BUFFERS, N);
  const b1 = buf(r, 4, "SheetFeedingData -> SheetTransferConveyorData");
  check("the buffer is empty", b1.levelEnd <= 0.5, `level ${b1.levelEnd}`);
  check("the downstream machine records starvation", buf(r, 4, "SheetTransferConveyorData -> CuppingPressData").starved > 0 || val(r, 4, "SheetTransferConveyorData", "Starved Time") > 0,
    `starved ${Math.round(buf(r, 4, "SheetTransferConveyorData -> CuppingPressData").starved)} units, Starved Time ${val(r, 4, "SheetTransferConveyorData", "Starved Time")} min`);
  check("nothing is produced downstream while it waits", val(r, 4, "CuppingPressData", "Total Production") === 0, `press ${val(r, 4, "CuppingPressData", "Total Production")} cups`);
}

say("Buffer 8 - breakdown and recovery (CanWasher breakdown hours 3-5, back at h6)");
{
  const r = RunLine({ 3: { CanWasherData: "OPM-19" }, 4: { CanWasherData: "OPM-19" }, 5: { CanWasherData: "OPM-19" } }, BUFFERS, N);
  const full = buf(r, 5, "TrimmedCanConveyorData -> CanWasherData");
  const after = buf(r, 7, "TrimmedCanConveyorData -> CanWasherData");
  check("during the breakdown the buffers fill and the line blocks", full.blocked > 0 && Math.abs(full.levelEnd - full.capacity) <= 1, `h5 level ${full.levelEnd}/${full.capacity}, blocked ${Math.round(full.blocked)}`);
  check("after the repair the buffer drains again", after.levelEnd < full.levelEnd, `level h5 ${full.levelEnd} -> h7 ${after.levelEnd}`);
  check("production comes back", total(r, "PalletizerData", "Total Production", 6, 8) > 0.5 * total(r, "PalletizerData", "Total Production", 1, 2),
    `palletizer h6-h8 ${Math.round(total(r, "PalletizerData", "Total Production", 6, 8))}`);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
}

say("Buffer 9 - zero-capacity connections are a synchronised direct transfer");
{
  const r = RunLine({ 4: { CanWasherData: "OPM-19" } }, BUFFERS, 6);
  const zero = BUFFERS.filter((b) => b.capacity === 0).map((b) => `${b.between[0]} -> ${b.between[1]}`);
  const rows = everyBuffer(r).filter(({ b }) => zero.includes(b.name));
  check("every zero-capacity connection keeps level 0 in every period", rows.every(({ b }) => b.levelEnd === 0 && b.levelStart === 0), `${zero.length} connections, ${rows.length} rows`);
  check("a direct connection still passes what the downstream takes", rows.some(({ b }) => b.outflow > 0), `max outflow ${Math.round(Math.max(...rows.map(({ b }) => b.outflow)))}`);
  const direct = rows.find(({ p, b }) => p === 4 && b.name.startsWith("CanWasherData ->"))!;
  check("when the machine after a direct connection stops, the transfer stops with it and nothing piles up",
    direct.b.outflow === 0 && direct.b.levelEnd === 0 && val(r, 4, "CanWasherData", "Total Production") === 0,
    `outflow ${direct.b.outflow}, level ${direct.b.levelEnd}, washer ${val(r, 4, "CanWasherData", "Total Production")} cans in h4`);
  const stopped = RunLine({ 4: { CuppingPressData: "OPM-5" } }, BUFFERS, 6);
  const pressDirect = buf(stopped, 4, "SheetTransferConveyorData -> CuppingPressData");
  check("a direct connection carries nothing while the machine after it is stopped",
    pressDirect.capacity === 0 && pressDirect.outflow === 0 && pressDirect.levelEnd === 0,
    `${pressDirect.name}: capacity ${pressDirect.capacity}, outflow ${pressDirect.outflow}, level ${pressDirect.levelEnd} while the press is stopped`);
}

say("Buffer 10 - speed change mid-run (press degradation from hour 5)");
{
  const base = RunLine({}, BUFFERS, N);
  const changed = RunLine({ 5: { CuppingPressData: "F-013" }, 6: { CuppingPressData: "F-013" }, 7: { CuppingPressData: "F-013" } }, BUFFERS, N);
  const before = total(changed, "CuppingPressData", "Total Production", 1, 4) / 4;
  const after = total(changed, "CuppingPressData", "Total Production", 5, 7) / 3;
  check("the press produces less at the slower pace", after < before, `press ${Math.round(before)} -> ${Math.round(after)} cups/h`);
  check("the rest of the line reacts downstream", total(changed, "PalletizerData", "Total Production", 5, 7) < total(base, "PalletizerData", "Total Production", 5, 7),
    `palletizer h5-h7 ${Math.round(total(changed, "PalletizerData", "Total Production", 5, 7))} vs ${Math.round(total(base, "PalletizerData", "Total Production", 5, 7))}`);
  check("validation: no errors", errorsOf(changed).length === 0, `${errorsOf(changed).length} errors`);
}

say(failed === 0 ? "ALL BUFFER TESTS PASSED" : `${failed} BUFFER TEST(S) FAILED`);
if (failed) process.exit(1);
