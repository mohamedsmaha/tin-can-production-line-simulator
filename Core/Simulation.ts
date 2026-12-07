import { CalculateReport } from "./CalculateReport.ts";
import { ScenarioCategory } from "./Types.ts";
import type {
  AllTimeScenarios, AnyMachine, ExternalContext, FullReport, Machine, Report, Scenario, ScenarioSet,
} from "./Types.ts";

export function CreateAllScenarios(machines: AnyMachine[], maxMinutes = 60): AllTimeScenarios {
  const all: AllTimeScenarios = {};
  for (let minutes = 1; minutes <= maxMinutes; minutes++) {
    all[minutes] = {};
    for (const machine of machines) all[minutes][machine.name] = machine.CreateScenarios(minutes);
  }
  return all;
}

/** Build the scenarios of every machine ONLY for the given period lengths (minutes). */
export function CreateScenariosFor(machines: AnyMachine[], durations: number[]): AllTimeScenarios {
  const all: AllTimeScenarios = {};
  for (const minutes of durations) {
    all[minutes] = {};
    for (const machine of machines) all[minutes][machine.name] = machine.CreateScenarios(minutes);
  }
  return all;
}

export function CreateFullReport(fullReport: FullReport, ID: number, start: Date, End: Date): FullReport {
  fullReport[ID] = { start, End, Data: {} };
  return fullReport;
}

export function AddReport<M extends string>(fullReport: FullReport, ID: number, machineName: string, report: Report<M>): FullReport {
  if (!fullReport[ID]) throw new Error(`Report ID ${ID} does not exist.`);
  fullReport[ID].Data[machineName] = {
    Mode: report.OperatingMode,
    Data: Object.fromEntries(
      Object.entries(report).filter(([key]) => key !== "OperatingMode")
        .map(([key, item]) => [key, (item as unknown as { value: number }).value])
    ),
  };
  return fullReport;
}

export type ScenarioPicker<M extends string = string> = (set: ScenarioSet<M>) => Scenario<M>;
const contexts = new WeakMap<FullReport, Record<number, ExternalContext>>();
function contextOf(fullReport: FullReport, ID: number): ExternalContext {
  let byPeriod = contexts.get(fullReport);
  if (!byPeriod) contexts.set(fullReport, (byPeriod = {}));
  return (byPeriod[ID] ??= {});
}
const defaultPicker: ScenarioPicker<any> = (set) => set.operating[0];

export function SimulateMachine<M extends string>(
  fullReport: FullReport, ID: number, machine: Machine<M>, allScenarios: AllTimeScenarios, pick: ScenarioPicker<M> = defaultPicker
): FullReport {
  const period = fullReport[ID];
  if (!period) throw new Error(`Report ID ${ID} does not exist.`);
  const minutes = Math.round((period.End.getTime() - period.start.getTime()) / 60_000);
  const set = allScenarios[minutes]?.[machine.name] as ScenarioSet<M> | undefined;
  if (!set) throw new Error(`No scenarios for "${machine.name}" with a ${minutes}-minute period.`);
  const scenario = pick(set);
  const context = contextOf(fullReport, ID);
  const report = CalculateReport(scenario.Variables, set.measurements, scenario.operatingMode, undefined, context);
  context[machine.name] = {
    values: Object.fromEntries(scenario.Variables.map((v) => [v.measurement, (report[v.measurement] as { value: number }).value])),
    ranges: Object.fromEntries(scenario.Variables.map((v) => [v.measurement, v.Range])),
  };
  return AddReport(fullReport, ID, machine.name, report);
}

/**
 * Gradual degradation: the machine runs the Normal scenario and the Failure scenario and the reading is
 * a mix of the two - `severity` 0 = Normal, 1 = full Failure. The mode stays the scenario's own mode.
 */
export function SimulateMachineBlend<M extends string>(
  fullReport: FullReport, ID: number, machine: Machine<M>, allScenarios: AllTimeScenarios,
  scenario: Scenario<M>, base: Scenario<M>, severity: number
): FullReport {
  const period = fullReport[ID];
  if (!period) throw new Error(`Report ID ${ID} does not exist.`);
  const minutes = Math.round((period.End.getTime() - period.start.getTime()) / 60_000);
  const set = allScenarios[minutes]?.[machine.name] as ScenarioSet<M> | undefined;
  if (!set) throw new Error(`No scenarios for "${machine.name}" with a ${minutes}-minute period.`);
  const w = Math.max(0, Math.min(1, severity));
  const context = contextOf(fullReport, ID);
  const faulty = CalculateReport(scenario.Variables, set.measurements, scenario.operatingMode, undefined, context);
  const healthy = CalculateReport(base.Variables, set.measurements, base.operatingMode, undefined, context);
  const integer = new Map<string, boolean>(set.measurements.map((m) => [m.name, !!m.integer]));
  const report = { ...faulty } as Record<string, unknown>;
  for (const v of scenario.Variables) {
    const a = (faulty[v.measurement] as { value: number }).value;
    const h = healthy[v.measurement] as { value: number } | undefined;
    if (!h) continue;
    let value = h.value + (a - h.value) * w;
    if (integer.get(v.measurement)) value = Math.round(value);
    report[v.measurement] = { value };
  }
  const result = report as unknown as Report<M>;
  context[machine.name] = {
    values: Object.fromEntries(scenario.Variables.map((v) => [v.measurement, (result[v.measurement] as { value: number }).value])),
    ranges: Object.fromEntries(scenario.Variables.map((v) => [v.measurement, v.Range])),
  };
  return AddReport(fullReport, ID, machine.name, result);
}

/* ================================================================== */
/* The whole production LINE                                           */
/* ================================================================== */

/** Pick a scenario of a set by its id, e.g. pickById("F-001"). */
export function pickById<M extends string = string>(id: string): ScenarioPicker<M> {
  return (set) => {
    const found = set.all.find((sc) => sc.Identity.id === id);
    if (!found) {
      throw new Error(`Scenario "${id}" not found. Available: ${set.all.map((sc) => sc.Identity.id).join(", ")}`);
    }
    return found;
  };
}

/** Decides which scenario `machine` runs in report number `period` (1, 2, 3 ...). */
export type LinePick = (machine: AnyMachine, period: number, set: ScenarioSet<any>) => Scenario<any>;

export type LineOptions = {
  start: Date; // start of the first period
  periods: number; // how many consecutive periods (reports) to simulate (ignored when periodDurations is given)
  periodMinutes: number; // length of ONE period in whole minutes (used for every period unless periodDurations is given)
  /**
   * Variable-length periods, in whole minutes, one entry per report. When given, it replaces
   * `periods` / `periodMinutes`: the period grid can be cut at event boundaries (a 30-minute
   * failure gets its own 30-minute report) and at midnight, so no report crosses a day.
   */
  periodDurations?: number[];
  /** default: the first operating scenario of every machine (Normal / ON) in every period */
  pick?: LinePick;
  /**
   * Severity (0..1) of a degradation per period and machine: period -> machine -> severity (comes from
   * GeneratePlan(...).severity). A machine in a Failure scenario then runs a MIX of its Normal and Failure
   * readings, so the fault grows gradually instead of switching on. Absent = full Failure (old behaviour).
   */
  severity?: Record<number, Record<string, number>>;
  /**
   * default: true. A machine cannot push sheets into a machine that is not running
   * (Stopped / Preventive / Corrective), so it is stopped too in that period. Applied from the end
   * of the line to the start, so the stop travels all the way back. Only for pairs WITHOUT a buffer:
   * a buffer absorbs the sheets instead (until it is full). Set false to switch this rule off.
   */
  blockUpstream?: boolean;
  /**
   * Buffers between machines that are NEXT to each other in the production flow (see `productionFlow`).
   * A pair that is not listed has capacity 0 (no storage at all).
   * The level of every buffer is carried from one period to the next.
   */
  buffers?: BufferSpec[];
  /** Names of the measurements the flow of sheets is calculated from (defaults below) */
  flow?: FlowOptions;
  /**
   * The production flow network: the names of the machines that physically process or carry the
   * product, in flow order (must follow the order of `machines`). Machines that are NOT listed here
   * (e.g. the utilities: compressor, dryer, cooling water, electrical, gas, exhaust) are still
   * simulated every period - their own scenarios and readings work as usual - but no product flows
   * through them and they can never be the bottleneck. Default: every machine (the old behaviour).
   */
  productionFlow?: string[];
  /**
   * The utility dependency network: which machines depend on which utility supply.
   * A utility that delivers less than the line needs slows down (or stops) ONLY its dependents,
   * and is reported as a utility constraint - never as the production bottleneck.
   */
  utilities?: UtilitySpec[];
};

/** One utility of the utility dependency network. */
export type UtilitySpec = {
  name: string; // the utility machine (must be in `machines`, must NOT be in `productionFlow`)
  dependents: string[]; // production-flow machines that need this supply
  supply: string; // the measurement that shows what the utility delivered (per hour)
  /** what the line asks of it this period, in the same unit, from the machines' own readings */
  demand: (data: Record<string, { Data: Record<string, number> }>, minutes: number) => number;
  /**
   * optional custom adequacy (delivered vs demand) for supplies that are not a simple flow
   * (e.g. the electrical network, where the limit is a current rating). `running` is false when the
   * utility itself is Stopped / in maintenance. Return adequacy 1 when the line is fully served.
   */
  adequacy?: (
    data: Record<string, { Data: Record<string, number> }>,
    minutes: number,
    running: boolean
  ) => { adequacy: number; delivered: number; demand: number };
  tolerance?: number; // a shortfall below this share is absorbed (receivers, duct volume) - default 0.03
  standbyShare?: number; // share of its energy a stopped dependent keeps (standby loads) - default 0.3
  scaleMeasurements?: string[]; // dependent measurements that scale with the adequacy (air / gas use ...)
};

/** How a connection between two machines physically behaves. */
export type BufferKind =
  | "accumulation" // real storage: the buffer can fill up and empty out independently of both machines
  | "transport" // a conveyor that carries the product but cannot store a meaningful quantity
  | "direct"; // no storage at all: the two machines are synchronised, the transfer is one-for-one

export type BufferSpec = {
  /** stable id of the buffer in the model: "BUF-01" ... (written to the buffer master and the buffer log) */
  id?: string;
  /**
   * the level under which the buffer is reported as "Low" in the buffer log. A MONITORING threshold only:
   * the engine never reads it, so it cannot change a level, a capacity or any production number.
   */
  minimumLevel?: number;
  between: [upstream: string, downstream: string]; // machine names, in the flow order
  capacity: number; // units it can hold (Infinity = unlimited)
  initial?: number; // units inside at the start of the first period (default 0)
  /** the unit the buffer itself holds: "sheet", "cup", "can" ... (default: the unit of the connection) */
  unit?: string;
  /**
   * downstream units one upstream unit becomes on this connection (default 1).
   * Only the connection INTO a machine that changes the unit needs it: the cupping press turns
   * 1 sheet into CUPS_PER_SHEET cups, so "SheetTransferConveyorData -> CuppingPressData" is 6.
   * It converts the downstream demand into upstream units; it never mixes the two units.
   */
  factor?: number;
  /** how the connection behaves (default "accumulation" when capacity > 0, else "direct") */
  kind?: BufferKind;
  /** design basis of the capacity: minutes of downstream demand the buffer covers (documentation only) */
  protectionMinutes?: number;
};

export type FlowOptions = {
  measurement?: string; // sheets a machine passes on          (default "Total Production")
  jamMeasurement?: string; // jams of the DOWNSTREAM machine       (default "Feeding Jam Quantity")
  scrapPerJam?: number; // sheets removed from the line per jam (default 2)
  operatingTime?: string; // reduced when a machine is blocked   (default "Operating Time")
  idleTime?: string; // receives the time removed above      (default "Idle Time")
  speedMeasurement?: string; // working pace, for starvation estimates (default "Actual Production Speed")
  unitRatio?: Record<string, number>; // downstream units one upstream unit becomes at a specific buffer edge,
  // e.g. { "SheetTransferConveyorData -> CuppingPressData": 6 } when the press cuts 6 cups from every sheet.
  // Keyed by the buffer name "Upstream -> Downstream" (default: 1 for every edge).
};

/* ---------------- What the buffers and the bottleneck did (kept beside the FullReport) ---------------- */

export type BufferPeriod = {
  name: string; // "Upstream -> Downstream"
  capacity: number;
  unit: string; // the unit the buffer holds ("sheet" / "cup" / "can")
  factor: number; // downstream units per upstream unit on this connection
  kind: BufferKind; // accumulation / transport / direct
  starved: number; // units the downstream machine asked for and did not get (it waited for material)
  levelStart: number;
  levelEnd: number; // = levelStart + inflow - outflow
  inflow: number; // sheets that entered the buffer from the upstream machine (after blocking)
  requested: number; // sheets the downstream machine asked for (its production + scrap per jam)
  outflow: number; // sheets taken by the downstream machine = min(requested, available)
  blocked: number; // sheets the upstream machine had to hold back because the buffer was full
  fillPercent: number | null; // levelEnd / capacity x 100 (null for a buffer without storage)
};
/** One thing that limited the production flow in one period. Utilities never appear here. */
export type FlowConstraint = {
  machine: string; // a machine of the production flow network
  type: "capacity" | "blocking" | "starvation" | "planned_maintenance" | "unplanned_stoppage";
  detail: string;
  lostProduction: number; // estimated sheets the line lost because of it (0 when it only sets the pace)
};
/** A utility that could not cover the line's need in one period. Reported separately, never a bottleneck. */
export type UtilityConstraint = {
  utility: string;
  adequacy: number; // delivered / demand, 0..1
  delivered: number;
  demand: number;
  dependents: string[]; // the machines slowed down / stopped by it
  losses: Record<string, number>; // dependent -> production it lost
};
export type LinePeriodAnalysis = {
  id: number;
  bottleneck: string; // production-flow machine that limits the line in this period
  /** stopped = it is Stopped / in maintenance, saturated = it could not take all it was offered, supply = nobody is saturated, the first machine limits */
  reason: "stopped" | "saturated" | "supply";
  constraints: FlowConstraint[]; // everything that limited the flow this period, not only the bottleneck
  utilityConstraints: UtilityConstraint[]; // utility-related production constraints, reported separately
  buffers: BufferPeriod[];
};
export type LineAnalysis = { periods: LinePeriodAnalysis[] };

const analyses = new WeakMap<FullReport, LineAnalysis>();
/** The buffer levels and the bottleneck of every period of a report made by SimulateLine */
export function GetLineAnalysis(fullReport: FullReport): LineAnalysis | undefined {
  return analyses.get(fullReport);
}

/* Modes in which a machine carries NO sheets */
const NOT_RUNNING = new Set<ScenarioCategory>([
  ScenarioCategory.Stopped, ScenarioCategory.Corrective, ScenarioCategory.Preventive,
]);
/* Modes in which a machine is producing, so it has to stop when the next machine is down */
const PRODUCING = new Set<ScenarioCategory>([
  ScenarioCategory.Normal, ScenarioCategory.Failure, ScenarioCategory.Breakdown,
]);

type Buf = { name: string; capacity: number; initial: number; unit: string; factor: number; kind: BufferKind };

/**
 * `picked[i]` is the scenario chosen for machines[i] (the array order = the flow order of the line).
 * If the NEXT machine is not running and there is no buffer to take the sheets, a producing machine is
 * replaced by its own Stopped scenario. A machine that is already stopped / in maintenance keeps its scenario.
 */
function applyBlocking(machines: AnyMachine[], picked: Scenario<any>[], sets: ScenarioSet<any>[], buffers: Buf[], flowIdx: number[]): void {
  for (let k = flowIdx.length - 2; k >= 0; k--) {
    const i = flowIdx[k];
    const downstreamDown = NOT_RUNNING.has(picked[flowIdx[k + 1]].operatingMode as ScenarioCategory);
    const producing = PRODUCING.has(picked[i].operatingMode as ScenarioCategory);
    if (!downstreamDown || !producing || buffers[k].capacity > 0) continue;
    const stopped = sets[i].operating.find((sc) => sc.operatingMode === ScenarioCategory.Stopped);
    if (!stopped) throw new Error(`SimulateLine: "${machines[i].name}" has no Stopped operating scenario to use when blocked.`);
    picked[i] = stopped;
  }
}

/**
 * Simulate a whole line: `periods` consecutive periods, every period simulates ALL machines in the
 * order of the `machines` array (a machine that depends on another one must come AFTER it).
 * Returns the FullReport (report ID = 1, 2, 3 ...); buffers and bottleneck: GetLineAnalysis(report).
 *
 * Flow of sheets between machine k and k+1 in one period (the buffer holds `level` sheets before it):
 *   supply   = what k passed on + level
 *   consumed = what k+1 took (carried + scrapped)            -> k+1 is simulated with `supply`
 *   left     = supply - consumed
 *   level'   = min(left, capacity)         blocked = left - level'   (k produced that much less)
 * so   level' = level + (k's output - blocked) - consumed   and nothing ever disappears.
 */
export function SimulateLine(machines: AnyMachine[], options: LineOptions): FullReport {
  const { start, pick, blockUpstream = true } = options;

  if (machines.length === 0) throw new Error("SimulateLine: no machines given.");
  const durations: number[] = options.periodDurations ?? Array(options.periods).fill(options.periodMinutes);
  if (durations.length < 1) throw new Error("SimulateLine: no periods given.");
  for (const d of durations) {
    if (!Number.isInteger(d) || d < 1) throw new Error(`SimulateLine: every period must be a whole number of minutes >= 1, got ${d}`);
  }
  const periods = durations.length;
  if (Number.isNaN(start.getTime())) throw new Error("SimulateLine: start is not a valid date.");

  const names = machines.map((m) => m.name);
  const duplicate = names.find((n, i) => names.indexOf(n) !== i);
  if (duplicate) throw new Error(`SimulateLine: two machines have the same name "${duplicate}".`);

  const flow: Required<FlowOptions> = {
    measurement: "Total Production", jamMeasurement: "Feeding Jam Quantity", scrapPerJam: 2,
    operatingTime: "Operating Time", idleTime: "Idle Time", speedMeasurement: "Actual Production Speed", unitRatio: {}, ...options.flow,
  };

  // the production flow network: which machines carry the product, in flow order (default: all of them)
  const flowIdx: number[] = (options.productionFlow ?? names).map((n) => {
    const i = names.indexOf(n);
    if (i < 0) throw new Error(`SimulateLine: production flow machine "${n}" is not in the machines list.`);
    return i;
  });
  for (let k = 1; k < flowIdx.length; k++) {
    if (flowIdx[k] <= flowIdx[k - 1]) throw new Error("SimulateLine: productionFlow must follow the order of the machines array.");
  }
  const isFlow = new Set(flowIdx);
  for (const u of options.utilities ?? []) {
    const ui = names.indexOf(u.name);
    if (ui < 0) throw new Error(`SimulateLine: utility "${u.name}" is not in the machines list.`);
    if (isFlow.has(ui)) throw new Error(`SimulateLine: utility "${u.name}" must NOT be in the production flow - utilities are not product-processing stages.`);
    for (const dep of u.dependents) {
      const di = names.indexOf(dep);
      if (di < 0) throw new Error(`SimulateLine: dependent "${dep}" of utility "${u.name}" is not in the machines list.`);
      if (!isFlow.has(di)) throw new Error(`SimulateLine: dependent "${dep}" of utility "${u.name}" is not in the production flow.`);
    }
  }

  // one buffer slot between every two neighbours IN THE FLOW (capacity 0 unless the caller says otherwise)
  const nBuf = flowIdx.length - 1;
  // the unit a connection carries by default, from the machine that feeds it
  const unitOf = (name: string) => (name.startsWith("Sheet") ? "sheet" : name.startsWith("Cup") ? "cup" : "can");
  const buffers: Buf[] = flowIdx.slice(0, nBuf).map((mi, k) => ({
    name: `${names[mi]} -> ${names[flowIdx[k + 1]]}`, capacity: 0, initial: 0,
    unit: unitOf(names[mi]), factor: 1, kind: "direct" as BufferKind,
  }));
  for (const b of options.buffers ?? []) {
    const k = flowIdx.indexOf(names.indexOf(b.between[0]));
    if (k < 0 || k >= nBuf || names[flowIdx[k + 1]] !== b.between[1]) {
      throw new Error(`SimulateLine: buffer "${b.between[0]}" -> "${b.between[1]}" must be between two machines that are next to each other in the production flow, in that order.`);
    }
    const initial = b.initial ?? 0;
    if (Number.isNaN(b.capacity) || b.capacity < 0) throw new Error(`SimulateLine: buffer "${buffers[k].name}" needs a capacity >= 0.`);
    if (Number.isNaN(initial) || initial < 0 || initial > b.capacity) throw new Error(`SimulateLine: buffer "${buffers[k].name}": initial must be between 0 and its capacity.`);
    const factor = b.factor ?? 1;
    if (!(factor > 0) || !Number.isFinite(factor)) throw new Error(`SimulateLine: buffer "${buffers[k].name}" needs a factor > 0.`);
    const unit = b.unit ?? buffers[k].unit;
    const kind: BufferKind = b.kind ?? (b.capacity > 0 ? "accumulation" : "direct");
    if (kind !== "direct" && !(b.capacity > 0)) throw new Error(`SimulateLine: buffer "${buffers[k].name}" is "${kind}" but has no capacity.`);
    buffers[k] = { name: buffers[k].name, capacity: b.capacity, initial, unit, factor, kind };
  }

  const all = CreateScenariosFor(machines, [...new Set(durations)]);
  const fullReport: FullReport = {};
  const analysis: LineAnalysis = { periods: [] };
  const levels = buffers.map((b) => b.initial); // carried from one period to the next
  const lastRate: Record<number, number> = {}; // units per minute a machine last ran at (for lost-production estimates)

  let offsetMinutes = 0; // cumulative start of the current period
  for (let id = 1; id <= periods; id++) {
    const periodMinutes = durations[id - 1]; // this period's own length (the grid can be variable)
    const from = new Date(start.getTime() + offsetMinutes * 60_000);
    const to = new Date(from.getTime() + periodMinutes * 60_000);
    offsetMinutes += periodMinutes;
    CreateFullReport(fullReport, id, from, to);

    // 1) choose every machine's scenario for this period, 2) let a stopped machine block the ones before it,
    // 3) only then simulate (the order of the simulation is still the order of `machines`)
    const sets = machines.map((m) => all[periodMinutes][m.name] as ScenarioSet<any>);
    const picked = machines.map((m, i) => (pick ? pick(m, id, sets[i]) : defaultPicker(sets[i])));
    const ownModes = picked.map((p) => p.operatingMode as ScenarioCategory); // before anything is blocked
    if (blockUpstream) applyBlocking(machines, picked, sets, buffers, flowIdx);

    // 4) simulate every machine in the order of `machines` (a machine that depends on another one must
    //    come after it). Only the machines of the production flow carry product: the machine after a
    //    buffer is offered "what its FLOW predecessor passed on + what the buffer holds".
    const levelStart = [...levels];
    const offered: number[] = [];
    const context = contextOf(fullReport, id);
    let fi = 0; // flow position of the machine being simulated
    machines.forEach((machine, i) => {
      if (isFlow.has(i)) {
        if (fi > 0) {
          const up = context[machines[flowIdx[fi - 1]].name];
          offered[fi - 1] = Number(up?.values[flow.measurement] ?? 0);
          if (up) up.values[flow.measurement] = offered[fi - 1] + levelStart[fi - 1];
        }
        fi++;
      }
      const sev = options.severity?.[id]?.[machine.name];
      if (sev !== undefined && sev < 1 && picked[i].operatingMode === ScenarioCategory.Failure) {
        const base = sets[i].operating.find((sc) => sc.operatingMode === ScenarioCategory.Normal) ?? sets[i].operating[0];
        SimulateMachineBlend(fullReport, id, machine, all, picked[i], base, sev);
      } else {
        SimulateMachine(fullReport, id, machine, all, () => picked[i]);
      }
    });

    // 4b) the utility dependency network: a utility that cannot cover what the line asks of it slows
    //     down (or stops) ONLY the machines that depend on it - before the buffers settle, so the
    //     missing production propagates upstream as blocking like any other stoppage. The quantity a
    //     dependent cannot pass on never enters the buffer after it - the settle below works from the
    //     already-derated numbers.
    const utilityConstraints: UtilityConstraint[] = [];
    for (const u of options.utilities ?? []) {
      const ui = names.indexOf(u.name);
      const running = !NOT_RUNNING.has(picked[ui].operatingMode as ScenarioCategory);
      const periodData = fullReport[id].Data as Record<string, { Data: Record<string, number> }>;
      let adequacy: number, delivered: number, demand: number;
      if (u.adequacy) {
        ({ adequacy, delivered, demand } = u.adequacy(periodData, periodMinutes, running));
      } else {
        demand = u.demand(periodData, periodMinutes);
        delivered = running ? Number(periodData[u.name].Data[u.supply] ?? 0) : 0;
        const tol = u.tolerance ?? 0.03;
        // a utility that is RUNNING but reports no output is unloaded, not failed: the compressor under
        // load/unload control delivers nothing when the line asks for less than its minimum load, and a
        // real air failure shows as the compressor not running at all. Treating "no output" as "no supply"
        // stopped every air user the moment one machine upstream went down, so the buffers could never
        // carry the line through a stoppage.
        if (!running) adequacy = 0;
        else if (delivered <= 0) adequacy = 1;
        else adequacy = demand <= 0 ? 1 : delivered >= demand * (1 - tol) ? 1 : Math.max(0, Math.min(1, delivered / demand));
      }
      if (adequacy >= 1) continue;
      const losses: Record<string, number> = {};
      for (const dep of u.dependents) {
        const d = periodData[dep].Data;
        const prod = Number(d[flow.measurement] ?? 0);
        const kept = Math.max(0, Math.round(prod * adequacy));
        losses[dep] = (losses[dep] ?? 0) + (prod - kept);
        d[flow.measurement] = kept;
        if ("Gross Production" in d) d["Gross Production"] = Math.max(0, d["Gross Production"] - (prod - kept));
        let removed = 0;
        if (flow.operatingTime in d) {
          removed = d[flow.operatingTime] * (1 - adequacy);
          d[flow.operatingTime] -= removed;
          if (flow.idleTime in d) d[flow.idleTime] += removed; // the hour still adds up
        }
        // standby and auxiliary loads keep drawing power while the machine is held back
        if ("Active Energy" in d) {
          const sb = u.standbyShare ?? 0.3;
          d["Active Energy"] = d["Active Energy"] * (sb + (1 - sb) * adequacy);
        }
        for (const mm of u.scaleMeasurements ?? []) if (mm in d) d[mm] = d[mm] * adequacy;
        d["Utility Constrained Time"] = (d["Utility Constrained Time"] ?? 0) + removed;
      }
      utilityConstraints.push({ utility: u.name, adequacy, delivered, demand, dependents: [...u.dependents], losses });
    }

    // 5) settle the buffers. Blocking travels UPSTREAM (a full buffer holds the machine before it
    //    back) and starvation travels DOWNSTREAM (a machine cannot pass on more than it was given),
    //    and one correction can invalidate a neighbour that was already settled - so repeat
    //    START->END passes until nothing changes any more. Every correction only lowers a
    //    production number, so this always terminates. Where an upstream unit becomes several
    //    downstream units (a sheet becomes 6 cups at the press) the edge's `unitRatio` converts.
    //    Afterwards every buffer obeys the mass balance EXACTLY:
    //      P(upstream) = (P(downstream) + scrap) / unitRatio + (levelEnd - levelStart)
    const dataOf = (i: number) => fullReport[id].Data[machines[i].name].Data as Record<string, number>;
    const ratioOf = (k: number) => buffers[k].factor || (flow.unitRatio[buffers[k].name] ?? 1); // downstream units per upstream unit
    // what the downstream machine CONSUMES at this connection = what it passes on + what it rejects.
    // The rejects leave the flow on their own belt, but they came out of this buffer: a buffer that
    // only released the accepted output kept the rejects' worth of material for ever, filled up and
    // blocked the machine in front of it.
    // the rejects follow the production: a machine that ends up processing less also rejects less, so
    // the rejects are read against the production the settle has reached so far (the write-back below
    // scales the recorded rejects the same way, and the two must agree or the balance shows a loss)
    const rejectedDown = (k: number) => {
      const raw = Number(dataOf(flowIdx[k + 1])["Rejected Production"] ?? 0);
      const askedNow = asked[k + 1];
      // a machine that asked for nothing (stopped, starved, or held back by a utility) rejected nothing
      return askedNow > 0 ? raw * Math.min(1, prod[k + 1] / askedNow) : 0;
    }; // downstream units
    const scrapDown = (k: number) => flow.scrapPerJam * Number(dataOf(flowIdx[k + 1])[flow.jamMeasurement] ?? 0) + rejectedDown(k); // downstream units
    const asked: number[] = flowIdx.map((mi) => Number(dataOf(mi)[flow.measurement] ?? 0)); // after utility derating, before settling
    const pushed: number[] = [...asked]; // what the machine physically pushed towards the next buffer
    const prod: number[] = [...asked]; // recorded production = pushed - what the full buffer destroyed
    const dumped: number[] = new Array(nBuf).fill(0); // product destroyed at each full buffer (upstream units)
    const outUp: number[] = new Array(nBuf).fill(0); // outflow of each buffer (upstream units)
    const endLevel: number[] = [...levelStart];
    let settling = true;
    let guard = 0;
    while (settling && guard++ < 50) {
      settling = false;
      for (let k = 0; k < nBuf; k++) {
        const r = ratioOf(k);
        const scrap = scrapDown(k);
        const supply = pushed[k] + levelStart[k];
        const out = Math.min(supply, Math.max(0, (prod[k + 1] + scrap) / r));
        // starvation: the downstream machine cannot have made more than the material it received
        const maxDown = out * r - scrap;
        if (prod[k + 1] > maxDown + 1e-6) {
          const corrected = Math.max(0, maxDown);
          pushed[k + 1] = corrected + (k + 1 < nBuf ? dumped[k + 1] : 0);
          prod[k + 1] = corrected;
          settling = true;
        }
        const end = Math.min(Math.max(0, supply - out), buffers[k].capacity);
        if (!(end >= -1e-6 && end <= buffers[k].capacity + 1e-6)) {
          throw new Error(`SimulateLine: buffer "${buffers[k].name}" left its limits in period ${id}: level ${end}, capacity ${buffers[k].capacity}`);
        }
        const blockedNow = Math.max(0, supply - out - end); // the buffer overflowed: that product is lost
        if (Math.abs(blockedNow - dumped[k]) > 1e-6) {
          dumped[k] = blockedNow;
          prod[k] = Math.max(0, pushed[k] - blockedNow);
          settling = true;
        }
        outUp[k] = out;
        endLevel[k] = end;
      }
    }

    // write the settled production back and charge the blocking cost to the blocked machines
    for (let j = 0; j < flowIdx.length; j++) {
      const d = dataOf(flowIdx[j]);
      const before = Number(d[flow.measurement] ?? 0);
      const settled = Math.max(0, Math.round(prod[j]));

      // a machine that carried nothing (and did not run) cannot have rejected anything: the trickle
      // its own equations computed from upstream defect rates never reached it
      if (settled === 0) {
        if ("Rejected Production" in d) d["Rejected Production"] = 0;
        if ("Gross Production" in d) d["Gross Production"] = 0;
      }
      if (settled < before) {
        // a machine that processed less also rejected less: scale the rejects with the processed share
        const share = before > 0 ? settled / before : 0;
        if ("Rejected Production" in d) d["Rejected Production"] = Math.round(d["Rejected Production"] * share);
        d[flow.measurement] = settled;
        if ("Gross Production" in d) d["Gross Production"] = settled + Number(d["Rejected Production"] ?? 0);
      }
    }
    const rows: BufferPeriod[] = [];
    const left: number[] = [];
    const starvedQty: number[] = new Array(nBuf).fill(0);
    for (let k = 0; k < nBuf; k++) {
      const r = ratioOf(k);
      const down = dataOf(flowIdx[k + 1]);
      if (dumped[k] > 0) {
        const d = dataOf(flowIdx[k]);
        const rate = Number(d[flow.speedMeasurement] ?? 0);
        const lostMin = rate > 0 ? Math.min(Number(d[flow.operatingTime] ?? 0), dumped[k] / (rate / 60)) : 0;
        if (flow.operatingTime in d) {
          d[flow.operatingTime] -= lostMin;
          if (flow.idleTime in d) d[flow.idleTime] += lostMin; // the hour still adds up
        }
        d["Blocked Quantity"] = (d["Blocked Quantity"] ?? 0) + dumped[k];
        d["Blocked Time"] = (d["Blocked Time"] ?? 0) + lostMin;
      }
      // starvation: the downstream machine was in a producing mode and the buffer in front of it
      // was empty (it took everything that was there), yet it did not run the whole period. The
      // minutes it did not run, minus the ones that already have another cause (setup, changeover,
      // blocking, utility), are minutes lost WAITING FOR MATERIAL. The lost quantity is those minutes
      // at the pace the machine had before (its own speed, else its last recorded rate).
      const downOp = Number(down[flow.operatingTime] ?? periodMinutes);
      const otherCauses = Number(down["Setup Time"] ?? 0) + Number(down["Changeover Time"] ?? 0) +
        Number(down["Blocked Time"] ?? 0) + Number(down["Utility Constrained Time"] ?? 0);
      const waitMin = Math.max(0, periodMinutes - downOp - otherCauses);
      const speedNow = Number(down[flow.speedMeasurement] ?? 0);
      const ref = speedNow > 0 ? speedNow / 60 : lastRate[flowIdx[k + 1]] ?? 0; // units per minute
      if (
        PRODUCING.has(picked[flowIdx[k + 1]].operatingMode as ScenarioCategory) &&
        endLevel[k] <= 0.5 && outUp[k] >= pushed[k] + levelStart[k] - 0.5 && waitMin > 3 &&
        PRODUCING.has(ownModes[flowIdx[k + 1]] as ScenarioCategory)
      ) {
        down["Starved Time"] = (down["Starved Time"] ?? 0) + waitMin;
        starvedQty[k] = ref * waitMin;
      }
      levels[k] = endLevel[k];
      left[k] = pushed[k] + levelStart[k] - outUp[k]; // material the downstream machine did not need
      rows[k] = {
        name: buffers[k].name, capacity: buffers[k].capacity, unit: buffers[k].unit, factor: buffers[k].factor, kind: buffers[k].kind,
        starved: starvedQty[k], levelStart: levelStart[k], levelEnd: endLevel[k],
        inflow: prod[k], requested: (asked[k + 1] + scrapDown(k)) / r, outflow: outUp[k], blocked: dumped[k],
        fillPercent: Number.isFinite(buffers[k].capacity) && buffers[k].capacity > 0 ? (endLevel[k] / buffers[k].capacity) * 100 : null,
      };
    }

    // 6) what limited the PRODUCTION FLOW in this period (utilities are reported separately, never here)
    const constraints: FlowConstraint[] = [];
    for (let k = 0; k < flowIdx.length; k++) {
      const i = flowIdx[k];
      const mode = ownModes[i];
      if (NOT_RUNNING.has(mode)) {
        constraints.push({
          machine: names[i],
          type: mode === ScenarioCategory.Preventive ? "planned_maintenance" : "unplanned_stoppage",
          detail: `${names[i]} was "${mode}" the whole period`,
          lostProduction: 0,
        });
      }
    }
    for (let k = 0; k < nBuf; k++) {
      if (rows[k].blocked > 0) {
        constraints.push({
          machine: names[flowIdx[k]], type: "blocking",
          detail: `${names[flowIdx[k]]} held back ${Math.round(rows[k].blocked)}: "${buffers[k].name}" is full`,
          lostProduction: rows[k].blocked,
        });
      }
      if (left[k] > 0.5) {
        constraints.push({
          machine: names[flowIdx[k + 1]], type: "capacity",
          detail: `${names[flowIdx[k + 1]]} ran at its capacity and left ${Math.round(left[k])} to "${buffers[k].name}"`,
          lostProduction: 0,
        });
      }
      if (starvedQty[k] > 1) {
        constraints.push({
          machine: names[flowIdx[k + 1]], type: "starvation",
          detail: `${names[flowIdx[k + 1]]} waited for material (buffer "${buffers[k].name}" empty)`,
          lostProduction: Math.round(starvedQty[k]),
        });
      }
    }

    // bottleneck: a stopped flow machine, else the LAST one that could not take all it was offered
    // (or blocked the machine before it), else the first machine, which sets the pace
    const stoppedAt = flowIdx.find((i) => NOT_RUNNING.has(ownModes[i]));
    let bottleneck = names[flowIdx[0]];
    let reason: LinePeriodAnalysis["reason"] = "supply";
    if (stoppedAt !== undefined) {
      bottleneck = names[stoppedAt];
      reason = "stopped";
    } else {
      for (let k = 0; k < nBuf; k++) {
        if (left[k] > 0.5) { bottleneck = names[flowIdx[k + 1]]; reason = "saturated"; }
      }
    }
    for (const i of flowIdx) {
      const d = fullReport[id].Data[names[i]].Data as Record<string, number>;
      const op = Number(d[flow.operatingTime] ?? 0);
      if (op > 1 && Number(d[flow.measurement] ?? 0) > 0) lastRate[i] = Number(d[flow.measurement]) / op;
    }
    analysis.periods.push({ id, bottleneck, reason, constraints, utilityConstraints, buffers: rows });
  }

  analyses.set(fullReport, analysis);
  return fullReport;
}

/* ================================================================== */
/* Balance check between two neighbouring machines                     */
/* ================================================================== */

export type BalanceRow = {
  id: number; upstreamMode: string; downstreamMode: string;
  upstream: number; downstream: number; scrap: number;
  bufferChange: number; // levelEnd - levelStart of the buffer between them (0 if there is none)
  unexplained: number; // upstream - downstream - scrap - bufferChange   (must be 0)
};
export type BalanceOptions = {
  measurement?: string; // default "Total Production"
  jamMeasurement?: string; // default "Feeding Jam Quantity" (read from the downstream machine)
  scrapPerJam?: number; // default 2
  unitRatio?: number; // downstream units one upstream unit becomes (a sheet -> 6 cups: 6; default 1)
  tolerance?: number; // upstream units, default 1 (rounding)
  rejectedMeasurement?: string; // default "Rejected Production": the downstream machine's rejects came out of the same buffer
};

/**
 * Every unit that left `upstream` is either carried by `downstream`, scrapped, or sitting in the buffer:
 *   upstream = (downstream + scrap) / unitRatio + (level at the end - level at the start)
 * `unitRatio` converts where one upstream unit becomes several downstream units (a sheet -> 6 cups).
 * `errors` lists the periods where that does not hold. Also holds for the sums of all periods.
 */
export function VerifyLineBalance(fullReport: FullReport, upstream: string, downstream: string, options: BalanceOptions = {}) {
  const { measurement = "Total Production", jamMeasurement = "Feeding Jam Quantity", scrapPerJam = 2, unitRatio = 1, tolerance = 1,
    rejectedMeasurement = "Rejected Production" } = options;
  const analysis = analyses.get(fullReport);
  const bufferName = `${upstream} -> ${downstream}`;
  const rows: BalanceRow[] = [];
  const errors: string[] = [];

  for (const key of Object.keys(fullReport)) {
    const id = Number(key);
    const up = fullReport[id].Data[upstream];
    const down = fullReport[id].Data[downstream];
    if (!up || !down) throw new Error(`VerifyLineBalance: report ${id} has no data for "${!up ? upstream : downstream}".`);

    const u = Number(up.Data[measurement] ?? 0);
    const d = Number(down.Data[measurement] ?? 0);
    // the downstream machine consumed its accepted output PLUS its rejects: both came out of this buffer
    const scrap = scrapPerJam * Number(down.Data[jamMeasurement] ?? 0) + Number(down.Data[rejectedMeasurement] ?? 0);
    const buf = analysis?.periods.find((p) => p.id === id)?.buffers.find((b) => b.name === bufferName);
    const bufferChange = buf ? buf.levelEnd - buf.levelStart : 0;
    const unexplained = u - (d + scrap) / unitRatio - bufferChange;
    rows.push({ id, upstreamMode: up.Mode, downstreamMode: down.Mode, upstream: u, downstream: d, scrap, bufferChange, unexplained });

    if (Math.abs(unexplained) > tolerance) {
      errors.push(`Report ${id}: ${unexplained > 0 ? "lost" : "created"} ${Math.abs(unexplained)} sheets between ${upstream} (${up.Mode}, ${u}) and ${downstream} (${down.Mode}, ${d}).`);
    }
  }

  const sum = (f: (r: BalanceRow) => number) => rows.reduce((a, r) => a + f(r), 0);
  const totals = {
    upstream: sum((r) => r.upstream), downstream: sum((r) => r.downstream), scrap: sum((r) => r.scrap),
    bufferChange: sum((r) => r.bufferChange), unexplained: sum((r) => r.unexplained),
  };
  return { rows, totals, errors, ok: errors.length === 0 };
}