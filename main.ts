import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { at } from "./Core/Paths.ts";
import { SimulateLine, pickById } from "./Core/Simulation.ts";
import type { BufferSpec, UtilitySpec } from "./Core/Simulation.ts";
import { ValidateLine } from "./Core/Validation.ts";
import { SETTINGS } from "./production_line_settings.ts";
import { GeneratePlan, FormatTimeline } from "./scenario_generator.ts";
import { ExportToExcel } from "./Core/ExcelReport.ts";
import { BuildDatabaseTables } from "./Core/DatabaseTables.ts";
import { BuildKpiTables, KPI_SHEET } from "./Core/KpiTables.ts";
import { BuildLineSheets } from "./Core/LineSheets.ts";
import { PreventiveCadences } from "./Core/PreventiveFrequency.ts";
import { MACHINE_DATA } from "./Machines/Registry.ts";
import { WriteTablesIntoWorkbook } from "./Core/WorkbookWriter.ts";
import { BuildBillTables, BILLS_SHEET, FIFO_TABLES } from "./Core/BillTables.ts";
import { BUFFER_MASTER_TABLE } from "./Core/BufferTables.ts";
import { existsSync } from "node:fs";
import type { AnyMachine, FullReport } from "./Core/Types.ts";

/* ------------------------------------------------------------------ */
/* 1) THE LINE - add your machines here, IN PRODUCTION ORDER           */
/*    A machine that depends on another one must come AFTER it         */
/*    (the conveyor reads the feeder, so the feeder is first).         */
/* ------------------------------------------------------------------ */
import { SheetFeedingMachine } from "./Machines/1-SheetFeeder/Index.ts";
import { SheetTransferConveyorMachine } from "./Machines/2-SheetTransferConveyor/index.ts";
import { CuppingPressMachine } from "./Machines/3-CuppingPressMachine/index.ts";
import { CupTransferConveyorMachine } from "./Machines/4-CupTransferConveyor/index.ts";
import { BodyMakerMachine } from "./Machines/5-BodyMakerDrawIron/index.ts";
import { BodyTransferConveyorMachine } from "./Machines/6-BodyTransferConveyor/index.ts";
import { TrimmingMachine } from "./Machines/7-TrimmingMachine/index.ts";
import { TrimmedCanConveyorMachine } from "./Machines/8-TrimmedCanConveyor/index.ts";
import { ScrapConveyorMachine } from "./Machines/9-ScrapConveyor/index.ts";
import { CanWasherMachine } from "./Machines/10-CanWasher/index.ts";
import { WasherDischargeConveyorMachine } from "./Machines/11-WasherDischargeConveyor/index.ts";
import { PrintingMachine } from "./Machines/12-PrintingMachineDecorator/index.ts";
import { PrintingTransferConveyorMachine } from "./Machines/13-PrintingTransferConveyor/index.ts";
import { ExternalCoatingMachine } from "./Machines/14-ExternalCoatingMachine/index.ts";
import { CoatingTransferConveyorMachine } from "./Machines/15-CoatingTransferConveyor/index.ts";
import { PinOvenMachine } from "./Machines/16-PinOven/index.ts";
import { PinOvenDischargeConveyorMachine } from "./Machines/17-PinOvenDischargeConveyor/index.ts";
import { InternalSprayConveyorMachine } from "./Machines/18-InternalSprayConveyor/index.ts";
import { InternalLacqueringMachine } from "./Machines/19-InternalLacqueringMachine/index.ts";
import { InsideBakeOvenMachine } from "./Machines/20-InsideBakeOvenIBO/index.ts";
import { IBODischargeConveyorMachine } from "./Machines/21-IBODischargeConveyor/index.ts";
import { OvenInternalConveyorMachine } from "./Machines/22-OvenInternalConveyor/index.ts";
import { NeckerFlangerMachine } from "./Machines/23-NeckerFlanger/index.ts";
import { NeckerDischargeConveyorMachine } from "./Machines/24-NeckerDischargeConveyor/index.ts";
import { CanInspectionMachine } from "./Machines/25-CanInspectionMachine/index.ts";
import { InspectionTransferConveyorMachine } from "./Machines/26-InspectionTransferConveyor/index.ts";
import { RejectConveyorMachine } from "./Machines/27-RejectConveyor/index.ts";
import { AccumulationConveyorMachine } from "./Machines/28-AccumulationConveyor/index.ts";
import { PalletizerMachine } from "./Machines/29-Palletizer/index.ts";
import { AirCompressorMachine } from "./Machines/30-AirCompressor/index.ts";
import { AirDryerFiltersMachine } from "./Machines/31-AirDryerFilters/index.ts";
import { CoolingWaterMachine } from "./Machines/32-CoolingWaterSystem/index.ts";
import { ElectricalDistributionMachine } from "./Machines/33-ElectricalDistributionSystem/index.ts";
import { GasSupplyMachine } from "./Machines/34-GasSupplySystem/index.ts";
import { ExhaustVentilationMachine } from "./Machines/35-ExhaustVentilationSystem/index.ts";

export const MACHINES: AnyMachine[] = [
  SheetFeedingMachine,
  SheetTransferConveyorMachine,
  CuppingPressMachine,
  // ---- machines 4..35 (production order; utilities last) ----
  CupTransferConveyorMachine,
  BodyMakerMachine,
  BodyTransferConveyorMachine,
  TrimmingMachine,
  TrimmedCanConveyorMachine,
  ScrapConveyorMachine,
  CanWasherMachine,
  WasherDischargeConveyorMachine,
  PrintingMachine,
  PrintingTransferConveyorMachine,
  ExternalCoatingMachine,
  CoatingTransferConveyorMachine,
  PinOvenMachine,
  PinOvenDischargeConveyorMachine,
  InternalSprayConveyorMachine,
  InternalLacqueringMachine,
  InsideBakeOvenMachine,
  IBODischargeConveyorMachine,
  OvenInternalConveyorMachine,
  NeckerFlangerMachine,
  NeckerDischargeConveyorMachine,
  CanInspectionMachine,
  InspectionTransferConveyorMachine,
  RejectConveyorMachine,
  AccumulationConveyorMachine,
  PalletizerMachine,
  AirCompressorMachine,
  AirDryerFiltersMachine,
  CoolingWaterMachine,
  ElectricalDistributionMachine,
  GasSupplyMachine,
  ExhaustVentilationMachine
  // NextMachine,   <- add the next machine of the line here
];

/* ------------------------------------------------------------------ */
/* 2) SETTINGS                                                         */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* 2) BUFFERS                                                          */
/*                                                                      */
/* A buffer is NOT an independent store: it is the interface between an */
/* upstream machine that supplies and a downstream machine that         */
/* consumes. It sits on a real connection of the good-product flow, it  */
/* holds ONE unit, and its capacity is the downstream demand over the   */
/* protection time below (bounded by what the upstream can push into    */
/* it). The rates are the machines' own nominal rates from their        */
/* Scenarios.ts: 7,000 sheet/h (feeder, sheet belt, press inlet),       */
/* 42,000 cup/h (press outlet = 7,000 x 6), 34,700 can/h (every can     */
/* machine from the cup conveyor to the palletizer).                    */
/*                                                                      */
/* kind: "accumulation" = real storage; "direct" = no storage, the two  */
/* machines are synchronised (capacity 0). Nothing is placed just to    */
/* raise the count: every line below is a real connection of the line.  */
/* The Scrap and Reject conveyors are NOT in the good-product flow:     */
/* they tap off at the trimmer and at the inspection machine.           */
/* ------------------------------------------------------------------ */
export const BUFFERS: BufferSpec[] = [
  // feeder stack / sheet magazine before the transfer belt
  { id: "BUF-01", minimumLevel: 23, between: ["SheetFeedingData", "SheetTransferConveyorData"], capacity: 230, unit: "sheet", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // belt feeds the press directly, synchronised: no storage
  { id: "BUF-02", minimumLevel: 0, between: ["SheetTransferConveyorData", "CuppingPressData"], capacity: 0, unit: "sheet", factor: 6, kind: "direct" },
  // cups on the transfer belt after the press
  { id: "BUF-03", minimumLevel: 140, between: ["CuppingPressData", "CupTransferConveyorData"], capacity: 1400, unit: "cup", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // cup conveyor / bodymaker feed table
  { id: "BUF-04", minimumLevel: 116, between: ["CupTransferConveyorData", "BodyMakerData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // bodymaker to the transfer belt
  { id: "BUF-05", minimumLevel: 116, between: ["BodyMakerData", "BodyTransferConveyorData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // transfer belt to the trimmer
  { id: "BUF-06", minimumLevel: 116, between: ["BodyTransferConveyorData", "TrimmingData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // trimmer to the trimmed can belt
  { id: "BUF-07", minimumLevel: 87, between: ["TrimmingData", "TrimmedCanConveyorData"], capacity: 870, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 1.5 },
  // before the washer: it stops for cleaning and jams
  { id: "BUF-08", minimumLevel: 289, between: ["TrimmedCanConveyorData", "CanWasherData"], capacity: 2890, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 5.0 },
  // washer discharges straight onto its belt
  { id: "BUF-09", minimumLevel: 0, between: ["CanWasherData", "WasherDischargeConveyorData"], capacity: 0, unit: "can", factor: 1, kind: "direct" },
  // before the printer: it stops for blankets and jams
  { id: "BUF-10", minimumLevel: 174, between: ["WasherDischargeConveyorData", "PrintingData"], capacity: 1740, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 3.0 },
  // printer to the transfer belt
  { id: "BUF-11", minimumLevel: 116, between: ["PrintingData", "PrintingTransferConveyorData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // transfer belt to the external coater
  { id: "BUF-12", minimumLevel: 116, between: ["PrintingTransferConveyorData", "ExternalCoatingData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // coater to the transfer belt
  { id: "BUF-13", minimumLevel: 116, between: ["ExternalCoatingData", "CoatingTransferConveyorData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // before the pin oven: it stops for burners and chain
  { id: "BUF-14", minimumLevel: 289, between: ["CoatingTransferConveyorData", "PinOvenData"], capacity: 2890, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 5.0 },
  // oven chain discharges straight onto its belt
  { id: "BUF-15", minimumLevel: 0, between: ["PinOvenData", "PinOvenDischargeConveyorData"], capacity: 0, unit: "can", factor: 1, kind: "direct" },
  // discharge belt to the spray conveyor
  { id: "BUF-16", minimumLevel: 116, between: ["PinOvenDischargeConveyorData", "InternalSprayConveyorData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // spray conveyor to the internal lacquer
  { id: "BUF-17", minimumLevel: 116, between: ["InternalSprayConveyorData", "InternalLacqueringData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // before the inside bake oven
  { id: "BUF-18", minimumLevel: 289, between: ["InternalLacqueringData", "InsideBakeOvenData"], capacity: 2890, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 5.0 },
  // oven chain discharges straight onto its belt
  { id: "BUF-19", minimumLevel: 0, between: ["InsideBakeOvenData", "IBODischargeConveyorData"], capacity: 0, unit: "can", factor: 1, kind: "direct" },
  // IBO discharge belt to the oven internal conveyor
  { id: "BUF-20", minimumLevel: 116, between: ["IBODischargeConveyorData", "OvenInternalConveyorData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // internal conveyor to the necker
  { id: "BUF-21", minimumLevel: 116, between: ["OvenInternalConveyorData", "NeckerFlangerData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // necker to its discharge belt
  { id: "BUF-22", minimumLevel: 116, between: ["NeckerFlangerData", "NeckerDischargeConveyorData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // discharge belt to the inspection machine
  { id: "BUF-23", minimumLevel: 116, between: ["NeckerDischargeConveyorData", "CanInspectionData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // good cans only: the rejects leave on their own belt
  { id: "BUF-24", minimumLevel: 87, between: ["CanInspectionData", "InspectionTransferConveyorData"], capacity: 870, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 1.5 },
  // transfer belt to the accumulation conveyor
  { id: "BUF-25", minimumLevel: 116, between: ["InspectionTransferConveyorData", "AccumulationConveyorData"], capacity: 1160, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 2.0 },
  // the line's main accumulation: the palletizer stops for pallets and strapping
  { id: "BUF-26", minimumLevel: 578, between: ["AccumulationConveyorData", "PalletizerData"], capacity: 5780, unit: "can", factor: 1, kind: "accumulation", protectionMinutes: 10.0 },
];

/* ------------------------------------------------------------------ */
/* 2b) THE TWO NETWORKS                                                 */
/*                                                                      */
/* A) PRODUCTION FLOW: only the machines that physically process or     */
/*    carry the product, in flow order. The Scrap Conveyor (M-9) and    */
/*    the Reject Conveyor (M-27) run BESIDE the line (scrap / rejects), */
/*    so they pass the product flow through unchanged.                  */
/* B) UTILITY DEPENDENCY: the six utilities are NOT product stages.     */
/*    A utility that cannot cover what the line asks of it slows down   */
/*    (or stops) only the machines that depend on it, and it is         */
/*    reported as a utility constraint - never as the bottleneck.       */
/* ------------------------------------------------------------------ */
export const UTILITY_NAMES = new Set([
  "AirCompressorData", "AirDryerFiltersData", "CoolingWaterData",
  "ElectricalDistributionData", "GasSupplyData", "ExhaustVentilationData",
]);
/** waste and reject belts: they take material OFF the line, so they are not stages of the good-product flow */
export const SIDE_PATHS = ["ScrapConveyorData", "RejectConveyorData"];
export const PRODUCTION_FLOW: string[] = MACHINES.filter((m) => !UTILITY_NAMES.has(m.name) && !SIDE_PATHS.includes(m.name)).map((m) => m.name);

const AIR_USERS = [
  "BodyMakerData", "TrimmingData", "PrintingData", "ExternalCoatingData",
  "InternalLacqueringData", "NeckerFlangerData", "CanInspectionData", "PalletizerData",
];
const LEAK_SHARE = 0.12; // same value as the compressor Scenarios.ts (air lost in the pipework)
const I_BUS = 1800; // A, rated current of the main busbar - same value as the electrical Scenarios.ts

// what the line asks of a utility, from the machines' own readings of this period
type PeriodData = Record<string, { Data: Record<string, number> }>;
const perHour = (data: PeriodData, machine: string, measurement: string, minutes: number) =>
  (Number(data[machine]?.Data[measurement] ?? 0) * 60) / minutes;

export const UTILITIES: UtilitySpec[] = [
  {
    name: "AirCompressorData",
    dependents: AIR_USERS,
    supply: "Air Flow Rate",
    demand: (data, minutes) =>
      AIR_USERS.reduce((sum, m) => sum + perHour(data, m, "Compressed Air Consumption", minutes), 0) * (1 + LEAK_SHARE),
    scaleMeasurements: ["Compressed Air Consumption"],
  },
  {
    // the dryer keeps the air DRY (quality); it does not set the hourly throughput
    name: "AirDryerFiltersData",
    dependents: [],
    supply: "Pressure",
    demand: () => 0,
  },
  {
    // cooling water protects the equipment long-term; it does not set the hourly throughput
    name: "CoolingWaterData",
    dependents: [],
    supply: "Active Power",
    demand: () => 0,
  },
  {
    name: "ElectricalDistributionData",
    dependents: PRODUCTION_FLOW, // every production machine needs power
    supply: "Current",
    demand: () => I_BUS, // documented below; the custom adequacy compares the draw with the bus rating
    adequacy: (data, _minutes, running) => {
      const current = Number(data["ElectricalDistributionData"]?.Data["Current"] ?? 0);
      if (!running) return { adequacy: 0, delivered: 0, demand: I_BUS };
      // a short overload of a few percent rides through (thermal inertia of the busbar)
      const adequacy = current <= I_BUS * 1.03 ? 1 : I_BUS / current;
      return { adequacy, delivered: current, demand: I_BUS };
    },
  },
  {
    name: "GasSupplyData",
    dependents: ["PinOvenData", "InsideBakeOvenData"],
    supply: "Gas Flow Rate",
    demand: (data, minutes) =>
      perHour(data, "PinOvenData", "Natural Gas Consumption", minutes) +
      perHour(data, "InsideBakeOvenData", "Natural Gas Consumption", minutes),
    scaleMeasurements: ["Natural Gas Consumption"],
  },
  {
    name: "ExhaustVentilationData",
    dependents: ["PinOvenData", "InsideBakeOvenData", "ExternalCoatingData", "InternalLacqueringData"],
    supply: "Air Flow Rate",
    // same need equation as the exhaust Scenarios.ts: base ventilation + flue dilution + solvent dilution
    demand: (data, minutes) => {
      const gasRate =
        perHour(data, "PinOvenData", "Natural Gas Consumption", minutes) +
        perHour(data, "InsideBakeOvenData", "Natural Gas Consumption", minutes);
      const solventRate =
        (perHour(data, "ExternalCoatingData", "Lacquer Consumption", minutes) +
          perHour(data, "InternalLacqueringData", "Lacquer Consumption", minutes)) * 0.6;
      return 20000 + 40 * gasRate + 200 * solventRate;
    },
  },
];

/** utility -> the machines that depend on it (only utilities that really have dependents) */
export const UTILITY_DEPENDENTS: Record<string, string[]> = Object.fromEntries(
  UTILITIES.filter((u) => u.dependents.length > 0).map((u) => [u.name, u.dependents])
);

/**
 * The generator's timeline also holds planned stops (nights, day off, breaks) and product changeovers.
 * Those are the working calendar, NOT faults or maintenance, so the database tables only get the
 * four kinds they know. The full timeline is still written to output/scenario_timeline.json / .txt.
 */
const RECORDED_KINDS = new Set(["failure", "breakdown", "corrective", "preventive"]);
export const FAULT_AND_MAINTENANCE = <T extends { kind: string }>(timeline: T[]): T[] => timeline.filter((e) => RECORDED_KINDS.has(e.kind));

export const CONFIG = {
  start: new Date(SETTINGS.simulation.start), // from production_line_settings.ts
  periods: Math.round((SETTINGS.simulation.days * 24 * 60) / SETTINGS.simulation.periodMinutes), // reports
  periodMinutes: SETTINGS.simulation.periodMinutes, // length of every report, in whole minutes
  buffers: BUFFERS,
  // every path here is relative to the folder of this file, not to the folder the run was started in (Core/Paths.ts)
  excelFile: "./output/line_report.xlsx",
  jsonFile: "./output/line_report.json", // set to "" to skip
  validationFile: "./output/validation.json", // set to "" to skip
  // the user's workbook: an .xlsm of this folder is only READ, and a copy is written to databaseOutput with the
  // database tables re-created from the machines folder. No fixed file name: any .xlsm in the folder is used.
  databaseTemplateFolder: "./Templates",
  databaseOutput: "./output/replace1.xlsm",
  databaseSheet: "DataBase-Machine",
  // open the output workbook in its default program when a normal run finishes (see OpenOutput at the end of this file).
  // off: set it to false here, or set the environment variable LINE_NO_OPEN=1. The tests never open anything.
  openOutput: true,
};

/** the workbook the database tables are written into: an .xlsm from CONFIG.databaseTemplateFolder, whatever its
 *  name is. More than one in the folder: the newest one wins, and two with the same time (a fresh clone) go by
 *  name. None: the run stops with a clear error, instead of writing nothing and still reporting success. */
export function FindDatabaseTemplate(): string {
  const folder = at(CONFIG.databaseTemplateFolder);
  const files = existsSync(folder) ? readdirSync(folder).filter((f) => /\.xlsm$/i.test(f) && !f.startsWith("~$")) : [];
  if (!files.length) throw new Error(`no .xlsm template: put the user's workbook in ${folder} (any .xlsm name works)`);
  const [best] = files
    .map((f) => ({ f, t: statSync(join(folder, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t || (a.f < b.f ? -1 : a.f > b.f ? 1 : 0));
  return join(folder, best.f);
}

/* ------------------------------------------------------------------ */
/* 3) WHAT HAPPENS WHEN  (optional)                                    */
/*    report number -> { machine name -> scenario id }                 */
/*    Anything not listed runs its first operating mode (Normal / ON). */
/*                                                                     */
/*    Scenario ids                                                     */
/*      SheetFeeder : OPM-2 ON, OPM-1 Stop,                           */
/*                    F-001..F-005 failures, F-006..F-007 breakdowns,  */
/*                    CM-001..CM-007 corrective, PM-001..PM-005 prev.  */
/*      Conveyor    : OPM-4 ON, OPM-3 Stop,                            */
/*                    F-008..F-010 failures, F-011..F-012 breakdowns,  */
/*                    CM-008..CM-012 corrective, PM-006..PM-010 prev.  */
/*                                                                     */
/*      Machines 4..35 (added): machine k -> ON = OPM-(2k), Stop = OPM-(2k-1);                 */
/*      5 failures per machine from F-018 (3 degradation + 2 breakdown), CM-018.. , PM-016..  */
/*      (exact ids per machine are in its Names.ts)                                        */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* 4) RUN                                                              */
/* ------------------------------------------------------------------ */
export const PASS_THROUGH = ["ScrapConveyorData", "RejectConveyorData"]; // side belts: they forward the product count, their own running time follows the scrap / rejects
export const UNIT_RATIO = { "SheetTransferConveyorData -> CuppingPressData": 6 }; // cups per sheet

/** Run the line once. The scenario tests call this with their own plan / buffers / length. */
export function RunLine(plan: Record<number, Record<string, string>> = {}, buffers: BufferSpec[] = BUFFERS, periods: number = CONFIG.periods, periodMinutes: number = CONFIG.periodMinutes): FullReport {
  return SimulateLine(MACHINES, {
    start: CONFIG.start,
    periods,
    periodMinutes,
    buffers,
    productionFlow: PRODUCTION_FLOW,
    utilities: UTILITIES,
    flow: { unitRatio: UNIT_RATIO },
    pick: (machine, period, set) => {
      const id = plan[period]?.[machine.name];
      return id ? pickById(id)(set) : set.operating[0];
    },
  });
}

async function main() {
  // the plan is always generated from production_line_settings.ts (SETTINGS.realism switches the realistic generator on/off).
  // UTILITY_DEPENDENTS lets a utility breakdown (compressor, gas, power ...) raise the fault risk of the machines that depend on it.
  // every preventive activity runs on the Frequency column of Preventive_Maintenance_Mode (converted to hours);
  // the settings stay as the fallback for an activity without a frequency
  const pmCadences = PreventiveCadences(MACHINES, SETTINGS.randomSeed);
  const generated = GeneratePlan(MACHINES, SETTINGS, UTILITY_NAMES, CONFIG.start, UTILITY_DEPENDENTS, pmCadences);
  const plan = generated.plan;
  mkdirSync(at("output"), { recursive: true });
  writeFileSync(at("output/scenario_timeline.json"), JSON.stringify(generated.timeline, null, 2));
  writeFileSync(at("output/scenario_timeline.txt"), FormatTimeline(generated, CONFIG.start));

  const report = SimulateLine(MACHINES, {
    start: CONFIG.start,
    periods: generated.durations.length,
    periodMinutes: CONFIG.periodMinutes,
    // the generator's grid: periods cut at every event boundary and at midnight (no report crosses a day)
    periodDurations: generated.durations,
    // gradual degradation: a machine in a Failure scenario runs a mix of Normal and Failure readings (0 = Normal, 1 = full failure)
    severity: generated.severity,
    buffers: CONFIG.buffers, // <- this line was missing: without it every buffer has capacity 0
    productionFlow: PRODUCTION_FLOW, // utilities are NOT product stages
    utilities: UTILITIES,
    flow: {
      // the cupping press cuts CUPS_PER_SHEET = 6 cups out of every sheet: on that edge one
      // upstream unit (sheet) becomes 6 downstream units (cups). Everywhere else it is 1:1.
      unitRatio: UNIT_RATIO,
    },
    pick: (machine, period, set) => {
      const id = plan[period]?.[machine.name];
      return id ? pickById(id)(set) : set.operating[0];
    },
  });

  // automated validation - reports only, never changes a record
  const issues = ValidateLine(report, MACHINES, {
    productionFlow: PRODUCTION_FLOW,
    utilities: UTILITIES.map((u) => ({ name: u.name, dependents: u.dependents })),
    periodMinutes: CONFIG.periodMinutes,
    flow: { unitRatio: UNIT_RATIO },
    passThrough: PASS_THROUGH,
  });

  if (CONFIG.jsonFile) {
    mkdirSync(dirname(at(CONFIG.jsonFile)), { recursive: true });
    writeFileSync(at(CONFIG.jsonFile), JSON.stringify(report, null, 2));
  }
  if (CONFIG.validationFile) {
    writeFileSync(at(CONFIG.validationFile), JSON.stringify(issues, null, 2));
  }

  await ExportToExcel(report, MACHINES, at(CONFIG.excelFile), issues);

  // database tables of the user's workbook, rebuilt from the machines folder on every run
  const db = BuildDatabaseTables(MACHINES, MACHINE_DATA, SETTINGS.randomSeed);
  writeFileSync(at("output/database_issues.json"), JSON.stringify(db.issues, null, 2));
  // no .xlsm in Templates/ stops the run here, with the folder named, instead of skipping the workbook silently
  const template = FindDatabaseTemplate();
  const workbook = at(CONFIG.databaseOutput);
  const dbWrite = await WriteTablesIntoWorkbook(existsSync(workbook) ? workbook : template, workbook, CONFIG.databaseSheet, db.tables, {
    // his design exactly: his columns in his order, and no table on the sheet that his design does not have
    strict: true,
    keep: [...db.tables.map((t) => t.name), BUFFER_MASTER_TABLE],
  });
  const prodWrite = await (await import("./Core/ProductionWriter.ts")).WriteProductionTables(report, FAULT_AND_MAINTENANCE(generated.timeline), CONFIG.start, MACHINES, workbook, BUFFERS, { strict: true });
  // the cost tables of the DataBase-Bills sheet: built from the same run's maintenance jobs and written into his own
  // tables (the two SpareParts_FIFO_ tables are left untouched, they are not part of this pass)
  if (prodWrite?.build) {
    const bills = BuildBillTables({ corrective: prodWrite.build.cost.corrective, preventive: prodWrite.build.cost.preventive, settings: SETTINGS });
    const billWrite = await WriteTablesIntoWorkbook(workbook, workbook, BILLS_SHEET, bills.tables, { strict: true, keep: [...bills.tables.map((t) => t.name), ...FIFO_TABLES] });
    writeFileSync(at("output/bills_issues.json"), JSON.stringify({ stats: bills.stats, issues: [...bills.issues, ...billWrite.issues] }, null, 2));
  }
  // Buffer_Master in the machine sheet (Buffer_Log is written with the production tables above)
  await (await import("./Core/ProductionWriter.ts")).WriteBufferTables(BUFFERS, workbook, MACHINES);
  // the three KPI tables on their own sheet (DataBase-KPI): KPI, KPI_Parts, KPI_Parameters
  const kpi = BuildKpiTables(MACHINES);
  const kpiWrite = await (await import("./Core/KpiWriter.ts")).WriteKpiTablesIntoWorkbook(workbook, KPI_SHEET, kpi.tables);
  // the line's own two sheets (Line Summary / Line Analysis) inside his workbook: the same two sheets
  // line_report.xlsx has, built by the same builder and written into replace1.xlsm in place
  const lineSheets = await (await import("./Core/LineSheetWriter.ts")).WriteLineSheetsIntoWorkbook(workbook, BuildLineSheets(report, MACHINES));
  writeFileSync(at("output/kpi_report.json"), JSON.stringify({ ...kpiWrite, issues: [...(kpiWrite.issues ?? []), ...kpi.issues] }, null, 2));
  // the machine sheet's column notes join the other issues of the run
  const schemaNotes = [
    ...dbWrite.removedColumns.map((c) => `${c.table}: the column "${c.column}" is not in his design, so it was removed`),
    ...(prodWrite?.removedColumns ?? []).map((c) => `${c.table}: the column "${c.column}" is not in his design, so it was removed`),
    ...dbWrite.removedTables.map((t) => `the table "${t.name}" (${t.ref}) is not in his design, so it was removed from ${CONFIG.databaseSheet}`),
    ...(prodWrite?.removedTables ?? []).map((t) => `the table "${t.name}" (${t.ref}) is not in his design, so it was removed`),
    // DataBase-KPI is his own sheet: a run leaves it exactly as it is when it already holds his three tables
    ...(kpiWrite.skipped ? [] : [`${KPI_SHEET}: the sheet was written (it was missing, or its tables were not his design)`]),
    ...(kpiWrite.issues ?? []),
    // the two sheets of the line are written into the workbook on every run (Core/LineSheetWriter.ts)
    ...lineSheets.sheets.map((s) => `${s.name}: ${s.rows} rows written into the workbook${s.created ? " (new sheet, added at the end of the sheet order)" : ""}`),
    // the removed titles are already noted by the writers themselves, in their own words
  ];
  if (dbWrite.issues.length || schemaNotes.length) {
    const f = at("output/production_issues.json");
    const old = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
    writeFileSync(f, JSON.stringify({ ...old, issues: [...(old.issues ?? []), ...dbWrite.issues, ...schemaNotes], schema: {
      removedColumns: [...dbWrite.removedColumns, ...(prodWrite?.removedColumns ?? [])],
      removedTables: [...dbWrite.removedTables, ...(prodWrite?.removedTables ?? [])],
      removedTitles: [...(dbWrite.removedTitles ?? []), ...(prodWrite?.removedTitles ?? [])],
    } }, null, 2));
  }
}

/* ------------------------------------------------------------------ */
/* OPEN THE RESULT                                                     */
/*   A normal run opens the workbook it just wrote, in whatever program */
/*   the machine uses for .xlsm. It is a convenience and nothing else:  */
/*   it never runs in the tests (they import this file, they never get  */
/*   here), it can be switched off in CONFIG.openOutput or with the      */
/*   environment variable LINE_NO_OPEN=1, and if the machine has no      */
/*   program for the file, or no xdg-open, the run still ends normally.  */
/* ------------------------------------------------------------------ */
function OpenOutput(file: string): void {
  try {
    if (!CONFIG.openOutput || process.env.LINE_NO_OPEN) return;
    if (!file || !existsSync(file)) return;
    const win = process.platform === "win32";
    const cmd = win ? "cmd" : process.platform === "darwin" ? "open" : "xdg-open";
    // Windows needs the empty "" title argument before the path, otherwise `start` reads the path as a window title
    const args = win ? ["/c", "start", "", file] : [file];
    const child = spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => { /* no default program for .xlsm: nothing to do, the file is written anyway */ });
    child.unref();
  } catch {
    /* opening the file is never a reason to fail a run */
  }
}

// run only when started directly (`node main.ts`), not when the tests import this file
if (process.argv[1] && /main\.ts$/.test(process.argv[1])) {
  const startedAt = Date.now();
  main()
    .then(() => {
      // the ONLY console output of a run: how long it took
      console.log(` Operating Time : ${((Date.now() - startedAt) / 1000).toFixed(1)} `);
      // then the workbook itself, in its default program (see OpenOutput above)
      OpenOutput(existsSync(at(CONFIG.databaseOutput)) ? at(CONFIG.databaseOutput) : at(CONFIG.excelFile));
    })
    .catch((e) => {
      throw e;
    });
}
