import { buildMeasurements, buildScenario, derive, poisson } from "../../Core/Transformar.ts";
import type { Def as GDef, Gen as GGen, Patches as GPatches } from "../../Core/Transformar.ts";
import type {
  Measurement as GMeasurement, Scenario as GScenario, ScenarioSet as GScenarioSet, Identity,
  OperatingMode, Failure, Breakdown, CorrectiveMaintenance, PreventiveMaintenance,
} from "../../Core/Types.ts";
import { ScenarioCategory } from "../../Core/Types.ts";
import {
  type MeasurementsName, type FailureID, type BreakdownID, type PreventiveMaintenanceID,
  MEASUREMENT_ID_BY_NAME,
  SheetFeeder_OperatingModeIdentity,
  SheetFeeder_FailureIdentity,
  SheetFeeder_BreakdownIdentity,
  SheetFeeder_CorrectiveMaintenanceIdentity,
  SheetFeeder_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  SheetFeeder_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;

/* ================================================================== */
/* Physical model of the machine (all numbers are PER HOUR)            */
/*                                                                     */
/* Nominal 3-phase 400 V sheet feeder (die-cutter / folder-gluer line)  */
/* running ~7,000 sheets/h, ~50 of every 60 minutes in production.     */
/*                                                                     */
/* amount: true  -> quantity inside the period, scaled by minutes/60   */
/* no amount     -> instantaneous rate / level, never scaled           */
/* ================================================================== */

const NOMINAL_SPEED = 7000; // sheets/h
const NOMINAL_PRESSURE = 6.5; // bar
const AMBIENT = 28; // deg C, workshop

/* ---------------- Equations (shared by normal / failure / maintenance) ---------------- */

// 3-phase power: P = sqrt(3) * V * I * PF.  PF is poor at light load, ~0.85-0.88 at full load.
const POWER_GEN: Gen = {
  formula: {
    sources: ["Voltage", "Current"],
    fn: (v) => {
      const pf = Math.min(0.88, 0.5 + 0.02 * v["Current"]);
      return (Math.sqrt(3) * v["Voltage"] * v["Current"] * pf) / 1000; // kW
    },
  },
};

// Energy over the period = average power x hours in the period
const ENERGY_GEN: Gen = {
  formula: { sources: ["Active Power"], fn: (v, m) => (v["Active Power"] * m) / 60 }, // kWh
};

// Time balance: Operating + Setup + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: {
    sources: ["Operating Time", "Setup Time"],
    fn: (v, m) => m - v["Operating Time"] - v["Setup Time"],
  },
};

// Venturi vacuum generator: vacuum follows the supply pressure (6.5 bar -> ~70 %)
const VACUUM_GEN: Gen = {
  formula: { sources: ["Pressure"], fn: (v) => 10.8 * v["Pressure"], noise: true },
};

// Air consumption (m3 in the period): nozzles + vacuum ejectors. Grows with pressure and speed;
// `leak` = how many times the normal flow is lost through a leak (1 = no leak).
const airGen = (leak = 1): Gen => ({
  formula: {
    sources: ["Pressure", "Actual Production Speed", "Operating Time"],
    fn: (v, m) => {
      const flow = 6 * v["Pressure"]; // m3/h of air at full duty
      // air used while producing (scales with speed and running time)
      const working = (flow * (0.45 + 0.55 * (v["Actual Production Speed"] / NOMINAL_SPEED)) * v["Operating Time"]) / 60;
      // a leak loses air the WHOLE period, even when the machine is barely running
      const leaking = (leak - 1) * flow * (m / 60);
      return working + leaking;
    },
    noise: true,
  },
});

// Motor temperature = ambient + rise proportional to current (rise per amp differs when a fault exists)
const tempGen = (risePerAmp: number): Gen => ({
  formula: {
    sources: ["Current"],
    fn: (v) => AMBIENT + risePerAmp * v["Current"],
    noise: true,
  },
});

export const sheetFeederDefs: Def[] = [
  /* ------------- Supply ------------- */
  { name: "Voltage", unit: "V", realism: [0.3, 1.2], range: [360, 440, 400], gen: { random: [394, 406] } },
  { name: "Pressure", unit: "bar", realism: [0.02, 0.08], range: [0, 10, 6.5], gen: { random: [6.2, 6.8] } },
  { name: "Vacuum Level", unit: "%", realism: [0.4, 1.2], range: [0, 100, 70], gen: VACUUM_GEN },

  /* ------------- Time split of the hour (minutes) ------------- */
  { name: "Operating Time", unit: "min", amount: true, realism: [0.05, 0.2], range: [0, 60, 50], gen: { random: [46, 54] } },
  { name: "Setup Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 2], gen: { random: [0.5, 3] } },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 8], gen: IDLE_GEN },

  /* ------------- Speed ------------- */
  { name: "Actual Production Speed", unit: "sheet/h", realism: [15, 60], range: [0, 12000, 7000], gen: { random: [6600, 7400] } },
  {
    // seconds per sheet = 3600 / speed
    name: "Feeding Cycle Time", unit: "s", realism: [0.002, 0.008], range: [0.25, 60, 0.51],
    gen: {
      formula: {
        sources: ["Actual Production Speed"],
        fn: (v) => 3600 / Math.max(v["Actual Production Speed"], 1),
        noise: true,
      },
    },
  },

  /* ------------- Electrical ------------- */
  {
    // average load: ~5 A (vacuum pump + controls) + ~16 A of drives scaled by speed and by how much of the period it runs
    name: "Current", unit: "A", realism: [0.1, 0.5], range: [0, 60, 18],
    gen: {
      formula: {
        sources: ["Actual Production Speed", "Operating Time"],
        fn: (v, m) =>
          5 + 16 * (v["Actual Production Speed"] / NOMINAL_SPEED) * (v["Operating Time"] / m),
        noise: true,
      },
    },
  },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 30, 11], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 30, 11], gen: ENERGY_GEN },

  /* ------------- Condition monitoring ------------- */
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 120, 55], gen: tempGen(1.45) },
  {
    // ISO 10816 (small machine): < 2.8 mm/s good, 2.8-4.5 acceptable, 4.5-7.1 alarm, > 7.1 danger
    name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.12], range: [0, 20, 2],
    gen: {
      formula: {
        sources: ["Actual Production Speed"],
        fn: (v) => 0.3 + 1.7 * (v["Actual Production Speed"] / NOMINAL_SPEED),
        noise: true,
      },
    },
  },

  /* ------------- Output ------------- */
  {
    // sheets = speed (sheet/h) x running time (h)
    name: "Total Production", unit: "sheet", amount: true, integer: true, realism: [0, 0], range: [0, 12000, 5800],
    gen: {
      formula: {
        sources: ["Actual Production Speed", "Operating Time"],
        fn: (v) => (v["Actual Production Speed"] * v["Operating Time"]) / 60,
      },
    },
  },
  { name: "Compressed Air Consumption", unit: "m3", amount: true, realism: [0.1, 0.4], range: [0, 120, 35], gen: airGen(1) },

  /* ------------- Defects (random events, Poisson) -------------
     healthy machine: roughly 1 event per hour of each kind; they grow with the real cause */
  {
    // more jams at high speed (squared)
    name: "Feeding Jam Quantity", unit: "count", amount: true, integer: true, realism: [0, 0], range: [0, 100, 1],
    gen: {
      formula: {
        sources: ["Actual Production Speed", "Operating Time"],
        fn: (v) => poisson(1.2 * (v["Operating Time"] / 60) * (v["Actual Production Speed"] / NOMINAL_SPEED) ** 2),
      },
    },
  },
  {
    name: "Double Feeding Quantity", unit: "count", amount: true, integer: true, realism: [0, 0], range: [0, 100, 1],
    gen: {
      formula: {
        sources: ["Actual Production Speed", "Operating Time"],
        fn: (v) => poisson(0.7 * (v["Operating Time"] / 60) * (v["Actual Production Speed"] / NOMINAL_SPEED)),
      },
    },
  },
  {
    // more misalignment with more vibration
    name: "Misalignment Quantity", unit: "count", amount: true, integer: true, realism: [0, 0], range: [0, 100, 1],
    gen: {
      formula: {
        sources: ["Vibration Velocity", "Operating Time"],
        fn: (v) => poisson(1.2 * (v["Operating Time"] / 60) * (v["Vibration Velocity"] / 2)),
      },
    },
  },
  {
    // low vacuum -> sheet not picked: rises steeply (cubic) when vacuum drops below ~70 %
    name: "Missing Sheet Quantity", unit: "count", amount: true, integer: true, realism: [0, 0], range: [0, 100, 1],
    gen: {
      formula: {
        sources: ["Vacuum Level", "Operating Time"],
        fn: (v) => poisson(0.7 * (v["Operating Time"] / 60) * (70 / Math.max(v["Vacuum Level"], 5)) ** 3),
      },
    },
  },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createSheetFeederSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(sheetFeederDefs, MEASUREMENT_ID_BY_NAME, durationMinutes);

  /* ---------------- Operating (OPM-1 .. OPM-2) ---------------- */
  // `patches` override the zeros (used by the maintenance scenarios).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      sheetFeederDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        // a cold machine sits at workshop temperature
        Temperature: { range: [10, 120, AMBIENT], gen: { random: [AMBIENT - 4, AMBIENT + 1] } },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(SheetFeeder_OperatingModeIdentity.ON,  ScenarioCategory.Normal,  sheetFeederDefs),
    S(SheetFeeder_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-001 .. F-005) ----------------
     Only the real cause is changed. Everything else (power, energy, idle time,
     production, cycle time ...) follows from the equations automatically. */
    const failures: Scenario[] = [
    // F-001 Feeding Roller Slippage
    // rollers slip: sheets arrive late / skewed -> lower speed, many misalignments
    S(SheetFeeder_FailureIdentity.FeedingRollerSlippage, ScenarioCategory.Failure, derive(sheetFeederDefs, {
      "Operating Time": { gen: { random: [40, 47] } },
      "Actual Production Speed": { gen: { random: [4800, 5800] } },
      "Misalignment Quantity": { gen: { count: [10, 24] } },
      "Feeding Jam Quantity": { gen: { count: [3, 8] } },
    })),

    // F-002 Double Sheet Feeding
    // separator gap wrong: two sheets pulled together, jams follow
    S(SheetFeeder_FailureIdentity.DoubleSheetFeeding, ScenarioCategory.Failure, derive(sheetFeederDefs, {
      "Operating Time": { gen: { random: [42, 49] } },
      "Actual Production Speed": { gen: { random: [6000, 7000] } },
      "Double Feeding Quantity": { gen: { count: [12, 28] } },
      "Feeding Jam Quantity": { gen: { count: [4, 10] } },
    })),

    // F-003 Insufficient Vacuum Grip
    // worn cups / leaks: vacuum collapses, air use goes up, supply sags; missing sheets
    // come out of the Vacuum Level automatically (cubic relation)
    S(SheetFeeder_FailureIdentity.InsufficientVacuumGrip, ScenarioCategory.Failure, derive(sheetFeederDefs, {
      "Pressure": { gen: { random: [5.4, 5.9] } },
      "Vacuum Level": { gen: { random: [22, 42] } },
      "Compressed Air Consumption": { gen: airGen(1.7) },
      "Operating Time": { gen: { random: [44, 50] } },
      "Actual Production Speed": { gen: { random: [5600, 6600] } },
    })),

    // F-004 Feed Drive Motor Overheating
    // bearing wear / overload: +25-45 % current, hot motor, high vibration, derated speed
    S(SheetFeeder_FailureIdentity.FeedDriveMotorOverheating, ScenarioCategory.Failure, derive(sheetFeederDefs, {
      "Operating Time": { gen: { random: [38, 46] } },
      "Actual Production Speed": { gen: { random: [5000, 6200] } },
      "Current": { gen: { random: [22, 27] } },
      "Temperature": { gen: tempGen(2.9) },
      "Vibration Velocity": { gen: { random: [4.5, 7.0] } },
    })),

    // F-005 Sheet Detection Failure
    // dirty / misaligned photocell: false stops (idle grows by itself) and mixed defects
    S(SheetFeeder_FailureIdentity.SheetDetectionFailure, ScenarioCategory.Failure, derive(sheetFeederDefs, {
      "Operating Time": { gen: { random: [36, 45] } },
      "Actual Production Speed": { gen: { random: [5200, 6800] } },
      "Missing Sheet Quantity": { gen: { count: [8, 20] } },
      "Misalignment Quantity": { gen: { count: [4, 12] } },
      "Feeding Jam Quantity": { gen: { count: [3, 9] } },
      "Double Feeding Quantity": { gen: { count: [2, 6] } },
    })),
  ];

  /* ---------------- Breakdowns (F-006 .. F-007) ----------------
     The machine is still running, but it is clearly on its way to a complete stop:
     very little running time, speed collapsing, defects exploding. The Idle Time grows by
     itself (hour = 60 min) and the current drops because the drives barely run. */
  const breakdowns: Scenario[] = [
    // F-006 Vacuum System Leakage
    // big leak: supply pressure sags, vacuum almost gone, air use explodes,
    // sheets are barely picked (missing sheets come out of the Vacuum Level automatically)
    S(SheetFeeder_BreakdownIdentity.VacuumSystemLeakage, ScenarioCategory.Breakdown, derive(sheetFeederDefs, {
      "Pressure": { gen: { random: [2.4, 3.8] } },
      "Vacuum Level": { gen: { random: [10, 18] } },
      "Compressed Air Consumption": { gen: airGen(3.0) },
      "Operating Time": { gen: { random: [10, 22] } },
      "Actual Production Speed": { gen: { random: [2000, 3800] } },
    })),

    // F-007 Guide Rail Loosening
    // guides barely hold: sheets wander, constant jams, vibration in the ISO 10816 danger zone (> 7.1 mm/s)
    S(SheetFeeder_BreakdownIdentity.GuideRailLoosening, ScenarioCategory.Breakdown, derive(sheetFeederDefs, {
      "Operating Time": { gen: { random: [12, 24] } },
      "Actual Production Speed": { gen: { random: [2500, 4000] } },
      "Vibration Velocity": { gen: { random: [5.5, 8.5] } },
      "Misalignment Quantity": { gen: { count: [35, 60] } },
      "Feeding Jam Quantity": { gen: { count: [15, 30] } },
    })),
  ];

  /* ------------- Maintenance helpers ------------- */
  // Of every hour, [min..max] minutes are maintenance work (Setup Time),
  // the rest of the hour the machine is idle (computed, so the hour always adds up to 60).
  const share = (min: number, max: number): Patches => ({
    "Setup Time": { range: [0, 60, (min + max) / 2], gen: { random: [min, max] } },
    "Idle Time": { gen: IDLE_GEN },
  });

  // Machine powered but not producing: supply voltage is there, the load current
  // depends on what is running (lift motor, vacuum pump ...). Power and energy follow.
  const powerOn = (current: [number, number]): Patches => ({
    Voltage: { range: [360, 440, 400], gen: { random: [394, 406] } },
    Current: { range: [0, 60, (current[0] + current[1]) / 2], gen: { random: current } },
    "Active Power": { gen: POWER_GEN },
    "Active Energy": { gen: ENERGY_GEN },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;

  /* ---------------- Corrective (CM-001 .. CM-007) ---------------- */
  const corrective: Scenario[] = [
    // CM-001 Feeding roller inspection and cleaning (F-001)
    S(SheetFeeder_CorrectiveMaintenanceIdentity.FeedingRollerInspection, CORRECTIVE, stoppedDefs(share(40, 55))),
    // CM-002 Sheet separator adjustment (F-002)
    S(SheetFeeder_CorrectiveMaintenanceIdentity.SheetSeparatorAdjustment, CORRECTIVE, stoppedDefs(share(30, 50))),
    // CM-003 Suction cup inspection and replacement (F-003)
    S(SheetFeeder_CorrectiveMaintenanceIdentity.SuctionCupInspection, CORRECTIVE, stoppedDefs(share(35, 50))),
    // CM-004 Feed motor and cooling system inspection (F-004)
    S(SheetFeeder_CorrectiveMaintenanceIdentity.FeedMotorInspection, CORRECTIVE, stoppedDefs(share(50, 60))),
    // CM-005 Sheet detection sensor inspection (F-005)
    S(SheetFeeder_CorrectiveMaintenanceIdentity.SheetSensorInspection, CORRECTIVE, stoppedDefs(share(25, 45))),

    // CM-006 Vacuum hoses and connections leak inspection (F-006) - breakdown stopped the machine: off
    S(SheetFeeder_CorrectiveMaintenanceIdentity.VacuumHoseLeakInspection, CORRECTIVE, stoppedDefs(share(40, 58))),

    // CM-007 Guide rail fastening and alignment adjustment (F-007) - breakdown stopped the machine: off
    S(SheetFeeder_CorrectiveMaintenanceIdentity.GuideRailAlignmentRepair, CORRECTIVE, stoppedDefs(share(30, 50))),
  ];

  /* ---------------- Preventive (PM-001 .. PM-005) ---------------- */
  // All of them run on a fixed Weekly / Monthly schedule -> "Scheduled Maintenance"
  const preventive: Scenario[] = [
    // PM-001 Loading table inspection (Monthly) - machine off
    S(SheetFeeder_PreventiveMaintenanceIdentity.LoadingTableInspection, PREVENTIVE, stoppedDefs(share(20, 40))),

    // PM-002 Sheet lift movement check (Weekly) - powered, lift moving at low load (~4-6 A)
    S(SheetFeeder_PreventiveMaintenanceIdentity.SheetLifterInspection, PREVENTIVE, stoppedDefs({
      ...share(15, 35),
      ...powerOn([4, 6]),
    })),

    // PM-003 Suction cups inspection (Weekly) - machine off
    S(SheetFeeder_PreventiveMaintenanceIdentity.SuctionCupInspection, PREVENTIVE, stoppedDefs(share(10, 30))),

    // PM-004 Vacuum system check (Monthly) - vacuum pump and air system running, no feeding (~6-9 A)
    S(SheetFeeder_PreventiveMaintenanceIdentity.VacuumSystemInspection, PREVENTIVE, stoppedDefs({
      ...share(30, 50),
      ...powerOn([6, 9]),
      Pressure: { range: [0, 10, 6.5], gen: { random: [6.2, 6.8] } },
      "Vacuum Level": { range: [0, 100, 70], gen: VACUUM_GEN },
      "Compressed Air Consumption": { range: [0, 120, 8], gen: { random: [4, 12] } },
    })),

    // PM-005 Sheet separator check (Weekly) - machine off
    S(SheetFeeder_PreventiveMaintenanceIdentity.SheetSeparatorAdjustment, PREVENTIVE, stoppedDefs(share(15, 35))),
  ];

  return {
    durationMinutes,
    measurements,
    operating,
    failures,
    breakdowns,
    corrective,
    preventive,
    all: [...operating, ...failures, ...breakdowns, ...corrective, ...preventive],
  };
}

/* ---------------- Exports (60-minute period) ---------------- */

const defaultSet = createSheetFeederSet(60);

export const SheetFeeder_Measurements       : Measurement[] = defaultSet.measurements;
export const SheetFeeder_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const SheetFeeder_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const SheetFeeder_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const SheetFeeder_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const SheetFeeder_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const SheetFeeder_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */


export function Create_SheetFeeder_OperatingModes(
  scenarios: Scenario[]
): OperatingMode[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
  }));
}
// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in NameTypes.ts)
export function Create_SheetFeeder_Failures(
  scenarios: Scenario[]
): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_SheetFeeder_Breakdowns(
  scenarios: Scenario[]
): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_SheetFeederCorrective_Maintenances(
  scenarios: Scenario[]
): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[
      s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT
    ],
  }));
}

export function Create_SheetFeederPreventive_Maintenances(
  scenarios: Scenario[]
): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: SheetFeeder_PM_FREQUENCY[
      s.Identity.id as PreventiveMaintenanceID
    ],
  }));
}

/* ================================================================== */
/* Report column order (the numbering from the measurements table)     */
/* ================================================================== */

export const REPORT_ORDER: MeasurementsName[] = [
  "Total Production",           // 1
  "Actual Production Speed",    // 2
  "Operating Time",             // 3
  "Idle Time",                  // 4
  "Compressed Air Consumption", // 5
  "Temperature",                // 6
  "Vibration Velocity",         // 7
  "Pressure",                   // 8
  "Setup Time",                 // 9
  "Active Energy",              // 11
  "Active Power",               // 12
  "Voltage",                    // 13
  "Current",                    // 14
  "Double Feeding Quantity",    // 15
  "Feeding Jam Quantity",       // 16
  "Misalignment Quantity",      // 17
  "Vacuum Level",               // 18
  "Feeding Cycle Time",         // 19
  "Missing Sheet Quantity",     // 20
];
