/* Scenario tests for the tin-can line (spec section 11).
 * Run:  node --experimental-strip-types tests/scenario_tests.ts
 * Every test runs the REAL engine (RunLine), then checks physical consequences - nothing is mocked. */
import { writeFileSync, mkdirSync } from "node:fs";
import { GetLineAnalysis } from "../Core/Simulation.ts";
import { ValidateLine } from "../Core/Validation.ts";
import type { FullReport } from "../Core/Types.ts";
import { RunLine as RunLineRaw, MACHINES, BUFFERS, UTILITIES, PRODUCTION_FLOW, UNIT_RATIO, PASS_THROUGH, CONFIG } from "../main.ts";
import { at } from "../Core/Paths.ts";

/* The engine draws its noise from Math.random. To make the tests repeatable (and to compare two runs under the SAME noise,
 * so a ~1% random wobble cannot flip a "loses more production" check) every run starts from a fixed seed. */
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
const RunLine: typeof RunLineRaw = (...args) => { seedRandom(20260101); return RunLineRaw(...args); };

const lines: string[] = [];
let failed = 0;
const say = (s: string) => { lines.push(s); console.log(s); };
function check(name: string, ok: boolean, detail: string) {
  if (!ok) failed++;
  say(`  [${ok ? "PASS" : "FAIL"}] ${name} - ${detail}`);
}
const val = (r: FullReport, p: number, m: string, k: string) => Number(r[p].Data[m]?.Data[k] ?? 0);
const an = (r: FullReport, p: number) => GetLineAnalysis(r)!.periods.find((x) => x.id === p)!;
const sumOver = (r: FullReport, m: string, k: string, from: number, to: number) => {
  let s = 0; for (let p = from; p <= to; p++) s += val(r, p, m, k); return s;
};
const blockedTotal = (r: FullReport, from: number, to: number) => {
  let s = 0; for (let p = from; p <= to; p++) for (const b of an(r, p).buffers) s += b.blocked; return s;
};
function errorsOf(r: FullReport) {
  return ValidateLine(r, MACHINES, {
    productionFlow: PRODUCTION_FLOW, utilities: UTILITIES.map((u) => ({ name: u.name, dependents: u.dependents })),
    periodMinutes: CONFIG.periodMinutes, flow: { unitRatio: UNIT_RATIO }, passThrough: PASS_THROUGH,
  }).filter((i) => i.severity === "error");
}
const N = 10; // periods per scenario (hourly)

/* ---------- Scenario 1: normal production ---------- */
say("Scenario 1 - Normal production (no events, 10 h)");
{
  const r = RunLine({}, BUFFERS, N);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
  const feed = sumOver(r, "SheetFeedingData", "Total Production", 1, N) * 6;
  const end = sumOver(r, "PalletizerData", "Total Production", 1, N);
  // the cups that do not reach the palletizer left the line as rejects at the machines, or are still
  // sitting in the buffers: feeder x 6 = palletizer + rejects + stock change
  let rejects = 0;
  for (let p = 1; p <= N; p++) for (const m of PRODUCTION_FLOW) rejects += val(r, p, m, "Rejected Production");
  const stock = an(r, N).buffers.reduce((s, b) => s + (b.levelEnd - (an(r, 1).buffers.find((x) => x.name === b.name)?.levelStart ?? 0)), 0);
  check("cans out of the palletizer are consistent with upstream cups and losses",
    Math.abs(feed - end - rejects - stock) < 0.01 * feed,
    `feeder x6 = ${Math.round(feed)} = palletizer ${Math.round(end)} + rejects ${Math.round(rejects)} + stock ${Math.round(stock)} (${(((feed - end - rejects - stock) / feed) * 100).toFixed(2)} % unexplained)`);
  const bad = GetLineAnalysis(r)!.periods.flatMap((p) => p.buffers).filter((b) => b.levelEnd < 0 || b.levelEnd > b.capacity + 0.5);
  check("every buffer inside 0..capacity", bad.length === 0, `${bad.length} violations`);
  // blocking in steady state is the normal rate mismatch between neighbours (each machine has its own capacity);
  // it is only "explained" when the buffer behind it is really full or the buffer has no storage (capacity 0)
  const unexplained = GetLineAnalysis(r)!.periods.flatMap((p) => p.buffers).filter((b) => b.blocked > 1 && b.capacity > 0 && b.levelEnd < b.capacity - 0.5);
  check("every blocking event has a full buffer behind it", unexplained.length === 0, `${unexplained.length} blocking events with a buffer that is not full`);
  const nb = GetLineAnalysis(r)!.periods[0].buffers.length;
  const lost = blockedTotal(r, 2, N) / nb / (feed * 0.9);
  check("steady-state blocking stays small (rate mismatch only)", lost < 0.05, `average blocked quantity per buffer = ${(lost * 100).toFixed(2)} % of the throughput over 9 h`);
  const util = GetLineAnalysis(r)!.periods.flatMap((p) => p.utilityConstraints);
  check("no utility constraint in normal operation", util.length === 0, `${util.length} utility constraints`);
}

/* ---------- Scenario 2: upstream machine breakdown (Trimming stopped in h4-h5) ---------- */
say("Scenario 2 - Upstream machine breakdown (TrimmingData stopped, hours 4-5)");
{
  const base = RunLine({}, BUFFERS, N);
  const r = RunLine({ 4: { TrimmingData: "OPM-13" }, 5: { TrimmingData: "OPM-13" } }, BUFFERS, N);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
  check("stopped machine produces nothing", val(r, 4, "TrimmingData", "Total Production") === 0, "Total Production = 0 in hour 4");
  const buf = an(r, 4).buffers.find((b) => b.name === "TrimmingData -> TrimmedCanConveyorData")!;
  const buf4 = base ? an(base, 4).buffers.find((b) => b.name === "TrimmingData -> TrimmedCanConveyorData")!.levelStart : 0;
  check("the buffer after it supplies the next machine until it is empty", buf.outflow <= buf.levelStart + 0.5 && buf.levelEnd <= 0.5,
    `level ${Math.round(buf.levelStart)} -> ${Math.round(buf.levelEnd)}, outflow ${Math.round(buf.outflow)}`);
  const down = val(r, 5, "CanWasherData", "Total Production");
  check("downstream machines starve once the stock is gone", down < 0.1 * val(base, 5, "CanWasherData", "Total Production") || val(r, 5, "CanWasherData", "Starved Time") > 5,
    `CanWasher h5 = ${down} (baseline ${val(base, 5, "CanWasherData", "Total Production")}), Starved Time ${val(r, 5, "CanWasherData", "Starved Time").toFixed(1)} min`);
  const starved = PRODUCTION_FLOW.filter((m) => val(r, 4, m, "Starved Time") + val(r, 5, m, "Starved Time") > 0);
  const starvC = [4, 5].flatMap((p) => an(r, p).constraints.filter((c) => c.type === "starvation"));
  check("starvation time and lost production are recorded", starved.length > 0 && starvC.length > 0,
    `${starved.length} machines with Starved Time (e.g. ${starved[0]} ${val(r, 5, starved[0] ?? "", "Starved Time").toFixed(1)} min in h5), ${starvC.length} starvation constraints`);
  check("stopped machine is the reported bottleneck", an(r, 4).bottleneck === "TrimmingData" && an(r, 4).reason === "stopped", `${an(r, 4).bottleneck} (${an(r, 4).reason})`);
  void buf4;
}

/* ---------- Scenario 3: downstream machine breakdown (CanWasher stopped in h4-h5) ---------- */
say("Scenario 3 - Downstream machine breakdown (CanWasherData stopped, hours 4-5)");
{
  const r = RunLine({ 4: { CanWasherData: "OPM-19" }, 5: { CanWasherData: "OPM-19" } }, BUFFERS, N);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
  // the belt right before the washer is itself stopped by the blocking (no storage between them); the product that
  // cannot move is recorded at the first machine that still has a buffer to fill: TrimmingData
  const up = "TrimmingData";
  const blockedQty = val(r, 4, up, "Blocked Quantity") + val(r, 5, up, "Blocked Quantity");
  check("the machine before the stopped one is blocked and records it", blockedQty > 0 && val(r, 5, up, "Blocked Time") > 0,
    `${up}: blocked ${Math.round(blockedQty)} units, ${val(r, 5, up, "Blocked Time").toFixed(1)} min in h5`);
  check("blocking propagates further upstream", val(r, 5, "TrimmingData", "Total Production") < 0.2 * val(r, 3, "TrimmingData", "Total Production"),
    `Trimming h5 = ${val(r, 5, "TrimmingData", "Total Production")} vs h3 = ${val(r, 3, "TrimmingData", "Total Production")}`);
  const fullBuf = an(r, 5).buffers.filter((b) => b.fillPercent !== null && b.fillPercent >= 99.5);
  check("buffers fill to capacity before blocking", fullBuf.length > 0, `${fullBuf.length} buffers full in h5`);
  const rec = val(r, 7, "CanWasherData", "Total Production");
  check("production recovers after the repair", rec > 0.8 * val(r, 3, "CanWasherData", "Total Production"), `CanWasher h7 = ${rec}`);
}

/* ---------- Scenario 4: limited buffer capacity ---------- */
say("Scenario 4 - Limited buffer capacity (same CanWasher stop, every buffer x 0.25)");
{
  const plan = { 4: { CanWasherData: "OPM-19" }, 5: { CanWasherData: "OPM-19" } };
  const big = RunLine(plan, BUFFERS, N);
  const small = RunLine(plan, BUFFERS.map((b) => ({ ...b, capacity: b.capacity * 0.25 })), N);
  check("validation: no errors", errorsOf(small).length === 0, `${errorsOf(small).length} errors`);
  const stock = (r: FullReport) => an(r, 4).buffers.reduce((s, b) => s + b.levelEnd, 0);
  check("the smaller buffers absorb less product before blocking starts", stock(small) < stock(big), `stock at the end of the first stopped hour ${Math.round(stock(big))} -> ${Math.round(stock(small))}`);
  const fillH = (r: FullReport) => an(r, 4).buffers.filter((b) => b.capacity > 0 && b.fillPercent! >= 99.5).length;
  check("more buffers are full (blocking reaches further)", fillH(small) >= fillH(big), `full buffers ${fillH(big)} -> ${fillH(small)}`);
  const pb = sumOver(big, "PalletizerData", "Total Production", 1, N), ps = sumOver(small, "PalletizerData", "Total Production", 1, N);
  check("the line loses more production (physically justified by the blocking)", ps < pb, `palletizer total ${pb} -> ${ps}`);
}

/* ---------- Scenario 5: utility failure (compressor stopped in h4) ---------- */
say("Scenario 5 - Utility failure (AirCompressorData stopped, hour 4)");
{
  const r = RunLine({ 4: { AirCompressorData: "OPM-59" } }, BUFFERS, N);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
  const a = an(r, 4);
  const uc = a.utilityConstraints.find((u) => u.utility === "AirCompressorData");
  check("reported as a utility constraint", !!uc && uc.adequacy < 1, uc ? `adequacy ${uc.adequacy.toFixed(2)}, dependents ${uc.dependents.length}` : "none reported");
  check("utility is never the bottleneck and never a flow constraint", a.bottleneck !== "AirCompressorData" && !a.constraints.some((c) => c.machine === "AirCompressorData"),
    `bottleneck = ${a.bottleneck}`);
  const air = new Set(uc?.dependents ?? []);
  const wrong = PRODUCTION_FLOW.filter((m) => !air.has(m) && val(r, 4, m, "Utility Constrained Time") > 0);
  check("only dependent machines lose time to the utility", wrong.length === 0, wrong.length ? wrong.join(",") : "none outside the dependents");
  check("dependents lose production", [...air].every((m) => val(r, 4, m, "Utility Constrained Time") > 0), `${air.size} dependents affected`);
  check("impact propagates through the production flow", val(r, 4, "PalletizerData", "Total Production") < 0.2 * val(r, 3, "PalletizerData", "Total Production"),
    `Palletizer h4 = ${val(r, 4, "PalletizerData", "Total Production")} vs h3 = ${val(r, 3, "PalletizerData", "Total Production")}`);
  check("utility production stays 0 (not a product stage)", val(r, 4, "AirCompressorData", "Total Production") === 0, "Total Production = 0");
}

/* ---------- Scenario 6: maintenance and recovery ---------- */
say("Scenario 6 - Maintenance and recovery (BodyMaker degradation h4-h5, corrective maintenance h6)");
{
  const base = RunLine({}, BUFFERS, N);
  const r = RunLine({ 4: { BodyMakerData: "F-023" }, 5: { BodyMakerData: "F-023" }, 6: { BodyMakerData: "CM-023" } }, BUFFERS, N);
  check("validation: no errors", errorsOf(r).length === 0, `${errorsOf(r).length} errors`);
  check("machine unavailable during corrective maintenance", val(r, 6, "BodyMakerData", "Total Production") === 0 && an(r, 6).constraints.some((c) => c.machine === "BodyMakerData"),
    `Total Production h6 = ${val(r, 6, "BodyMakerData", "Total Production")}`);
  const vib4 = val(r, 4, "BodyMakerData", "Vibration Velocity"), vib8 = val(r, 8, "BodyMakerData", "Vibration Velocity");
  check("condition indicators respond to the fault and to the repair", vib4 > vib8, `vibration h4 ${vib4.toFixed(2)} -> h8 ${vib8.toFixed(2)} mm/s`);
  const p8 = val(r, 8, "BodyMakerData", "Total Production"), b8 = val(base, 8, "BodyMakerData", "Total Production");
  check("production resumes", p8 > 0.8 * b8, `h8 ${p8} vs baseline ${b8}`);
  const pal = val(r, 10, "PalletizerData", "Total Production"), palb = val(base, 10, "PalletizerData", "Total Production");
  check("the whole line recovers naturally", pal > 0.9 * palb, `Palletizer h10 ${pal} vs baseline ${palb}`);
}

say(failed === 0 ? "\nALL SCENARIO TESTS PASSED" : `\n${failed} CHECK(S) FAILED`);
mkdirSync("output", { recursive: true });
writeFileSync(at("output/scenario_tests.txt"), lines.join("\n") + "\n");
process.exit(failed === 0 ? 0 : 1);
