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
  GasSupply_OperatingModeIdentity,
  GasSupply_FailureIdentity,
  GasSupply_BreakdownIdentity,
  GasSupply_CorrectiveMaintenanceIdentity,
  GasSupply_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  GasSupply_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;
/* ================================================================== */
/* Previous machines - what this utility depends on                    */
/*                                                                     */
/* All the machines listed here MUST be simulated before this one      */
/* (earlier in the machines list). Every name has to be EXACTLY the     */
/* `name` of that Machine object.                                       */
/*                                                                     */
/*   Natural Gas Consumption of PinOvenData and InsideBakeOvenData */
/* ================================================================== */

export const PREVIOUS_MACHINE = "PinOvenData"; // the first oven (the second one is read through `gasOf`)

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });
const gasOf = (machine: string) => ({ machine, measurement: "Natural Gas Consumption" });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Natural gas pressure-reducing and metering station that feeds the two ovens (pin oven and inside bake oven):    */
/*   gas flow (m3/h) = what the ovens burn (their gas per period x 60 / period minutes) + leaks                    */
/*   outlet pressure = setpoint - pressure loss across the filter and regulator (grows with the flow squared)      */
/*   gas temperature falls a little with the flow (pressure reduction cools the gas, Joule-Thomson effect)         */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

const P_SET = 0.35; // bar(g), outlet pressure of the regulator (350 mbar, typical for industrial burners)
const Q_MAX = 260; // m3/h, capacity of the station (ovens use ~ 140 m3/h at full load, assumption)
const DP_AT_CAPACITY = 0.03; // bar lost across the filter and regulator at the capacity flow
const JT_COOLING = 3; // K of gas cooling at the capacity flow (assumption)
/* ================================================================== */
/* Small helpers                                                       */
/* ================================================================== */

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
// +/- pct around a value. 0 stays 0 (an OFF machine must not show a reading)
const jitter = (x: number, pct: number) => x * (1 + (Math.random() * 2 - 1) * pct);

/* ================================================================== */
/* Equations (shared by normal / failure / maintenance)                */
/* ================================================================== */

// Gas flow (m3/h) = what both ovens burn + leaks, limited by the station capacity.
// `capacityFactor` < 1 = solenoid valve partly closed, clogged filter. `leakM3PerHour` = gas lost at a leaking fitting.
const flowGen = (capacityFactor: [number, number] = [1, 1], leakM3PerHour = 0): Gen => ({
  formula: {
    sources: [],
    externals: { pin: gasOf("PinOvenData"), ibo: gasOf("InsideBakeOvenData") },
    fn: (_v, m, e) => {
      const demand = ((e.pin + e.ibo) * 60) / m; // m3/h
      if (demand <= 0.5) return 0;
      return Math.min(demand + leakM3PerHour, Q_MAX * between(capacityFactor[0], capacityFactor[1])) * (1 + between(-0.004, 0.004));
    },
  },
});

// Running time: the station is open while an oven burns gas. `availability` = trips of the safety valve
const opGen = (availability: [number, number] = [0.998, 1]): Gen => ({
  formula: {
    sources: ["Gas Flow Rate"],
    fn: (v, m) => (v["Gas Flow Rate"] <= 0 ? 0 : m * between(availability[0], availability[1])),
  },
});

// Gas used (m3) = flow x running hours (what the station meters)
const consumptionGen: Gen = {
  formula: {
    sources: ["Gas Flow Rate", "Operating Time"],
    fn: (v) => jitter(v["Gas Flow Rate"] * (v["Operating Time"] / 60), 0.003),
  },
};

// Outlet pressure (bar): setpoint - loss ~ flow^2 - `drop` (clogged filter, worn diaphragm); `wander` = instability;
// `bias` = sensor reading error.
const pressureGen = (drop = 0, wander = 0.004, bias = 0): Gen => ({
  formula: {
    sources: ["Gas Flow Rate"],
    fn: (v) =>
      v["Gas Flow Rate"] <= 0
        ? 0
        : P_SET - DP_AT_CAPACITY * (v["Gas Flow Rate"] / Q_MAX) ** 2 - drop + bias + between(-wander, wander),
    noise: true,
  },
});

// Gas temperature (deg C): a little below the room, colder at high flow (pressure reduction)
const tempGen = (extraC = 0): Gen => ({
  formula: {
    sources: ["Gas Flow Rate"],
    fn: (v) => (v["Gas Flow Rate"] <= 0 ? AMBIENT : AMBIENT - 1 - JT_COOLING * (v["Gas Flow Rate"] / Q_MAX) + extraC + between(-0.5, 0.5)),
    noise: true,
  },
});

// Time balance: Operating + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: { sources: ["Operating Time"], fn: (v, m) => m - v["Operating Time"] },
};

// Lubricant level (%) - a level, it does not depend on the other measurements
const lubeGen = (lo: number, hi: number): Gen => ({ random: [lo, hi] });

/* ================================================================== */
/* The measurements. ORDER MATTERS: a measurement is calculated after   */
/* the ones it uses (same order as the report is evaluated)             */
/* ================================================================== */

export const gasSupplyDefs: Def[] = [
  { name: "Gas Flow Rate", unit: "m³/h", realism: [0.5, 2], range: [0, 300, 140], gen: flowGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 60], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 0], gen: IDLE_GEN },
  { name: "Natural Gas Consumption", unit: "m³", amount: true, realism: [0, 0], range: [0, 300, 140], gen: consumptionGen },
  { name: "Pressure", unit: "bar", realism: [0.002, 0.01], range: [0, 1, 0.35], gen: pressureGen() },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [-10, 60, 26], gen: tempGen() },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createGasSupplySet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    gasSupplyDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-67 / OPM-68) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      gasSupplyDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        Temperature: { range: [-10, 60, AMBIENT], gen: { random: [AMBIENT - 3, AMBIENT + 1] } },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(GasSupply_OperatingModeIdentity.ON, ScenarioCategory.Normal, gasSupplyDefs),
    S(GasSupply_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-168 .. F-170) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-168 Gas Filter Clogging
    // clogged gas filter: pressure drop across it, a little less gas reaches the burners
    S(GasSupply_FailureIdentity.GasFilterClogging, ScenarioCategory.Failure, derive(gasSupplyDefs, {
      "Gas Flow Rate": { gen: flowGen([0.9, 0.96]) },
      "Pressure": { gen: pressureGen(0.05) },
    })),

    // F-169 Pressure Sensor Drift
    // pressure sensor drift: the sensor reads 0.04 bar too high (the real pressure is not changed)
    S(GasSupply_FailureIdentity.PressureSensorDrift, ScenarioCategory.Failure, derive(gasSupplyDefs, {
      "Pressure": { gen: pressureGen(0, 0.004, 0.04) },
    })),

    // F-170 Regulator Diaphragm Wear
    // regulator diaphragm wear: outlet pressure is unstable and sags (the burners hunt)
    S(GasSupply_FailureIdentity.RegulatorDiaphragmWear, ScenarioCategory.Failure, derive(gasSupplyDefs, {
      "Pressure": { gen: pressureGen(0.03, 0.03) },
      "Gas Flow Rate": { gen: flowGen([0.95, 0.99]) },
    })),
  ];

  /* ---------------- Breakdowns (F-171 .. F-172) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-171 Solenoid Valve Failure
    // solenoid valve failure: the valve sticks half closed and trips, the ovens are starved of gas
    S(GasSupply_BreakdownIdentity.SolenoidValveFailure, ScenarioCategory.Breakdown, derive(gasSupplyDefs, {
      "Gas Flow Rate": { gen: flowGen([0.35, 0.5]) },
      "Operating Time": { gen: opGen([0.4, 0.6]) },
      "Pressure": { gen: pressureGen(0.08, 0.02) },
    })),

    // F-172 Gas Leak at Fitting
    // gas leak at a fitting: gas is lost before the burners (more gas at the station than the ovens burn), pressure down, safety trips possible
    S(GasSupply_BreakdownIdentity.GasLeakAtFitting, ScenarioCategory.Breakdown, derive(gasSupplyDefs, {
      "Gas Flow Rate": { gen: flowGen([1, 1], 12) },
      "Operating Time": { gen: opGen([0.8, 0.95]) },
      "Pressure": { gen: pressureGen(0.04, 0.01) },
    })),
  ];

  /* ------------- Maintenance helpers ------------- */
  // Machine powered and running EMPTY for a few minutes (test after the work): no product, so no
  // production / quality / material numbers. Low load: current close to the magnetising current,
  // poor power factor, machine only a little warm.
  const testRun = (minutes: [number, number], share: number): Patches => {
    const avgMin = (minutes[0] + minutes[1]) / 2;
    return {
      "Operating Time": { range: [0, 60, avgMin], gen: { random: minutes } },
      "Idle Time": { range: [0, 60, 60 - avgMin], gen: IDLE_GEN },

    };
  };

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = GasSupply_CorrectiveMaintenanceIdentity;
  const PM = GasSupply_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-168 .. CM-172) ---------------- */
  const corrective: Scenario[] = [
    // CM-168 Gas filter replacement - station isolated and purged
    S(CM.GasFilterReplacement, CORRECTIVE, stoppedDefs()),
    // CM-169 Pressure sensor cleaning and calibration - station isolated
    S(CM.PressureSensorCleaningAndCalibration, CORRECTIVE, stoppedDefs()),
    // CM-170 Regulator diaphragm replacement - station isolated and purged
    S(CM.RegulatorDiaphragmReplacement, CORRECTIVE, stoppedDefs()),
    // CM-171 Solenoid valve replacement - station isolated and purged
    S(CM.SolenoidValveReplacement, CORRECTIVE, stoppedDefs()),
    // CM-172 Fitting seal replacement and leak test - station isolated and purged
    S(CM.FittingSealReplacementAndLeakTest, CORRECTIVE, stoppedDefs()),
  ];

  /* ---------------- Preventive (PM-166 .. PM-170, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-166 Gas filter differential pressure inspection - station isolated
    S(PM.GasFilterDifferentialPressureInspection, PREVENTIVE, stoppedDefs()),
    // PM-167 Pressure sensor inspection - station isolated
    S(PM.PressureSensorInspection, PREVENTIVE, stoppedDefs()),
    // PM-168 Pressure regulator inspection - station isolated
    S(PM.PressureRegulatorInspection, PREVENTIVE, stoppedDefs()),
    // PM-169 Gas leak detector test - station isolated
    S(PM.GasLeakDetectorTest, PREVENTIVE, stoppedDefs()),
    // PM-170 Isolation valve and fitting inspection - station isolated
    S(PM.IsolationValveAndFittingInspection, PREVENTIVE, stoppedDefs()),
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

const defaultSet = createGasSupplySet(60);

export const GasSupply_Measurements       : Measurement[] = defaultSet.measurements;
export const GasSupply_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const GasSupply_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const GasSupply_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const GasSupply_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const GasSupply_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const GasSupply_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_GasSupply_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_GasSupply_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_GasSupply_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_GasSupplyCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_GasSupplyPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: GasSupply_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
  }));
}

/* ================================================================== */
/* Report column order                                                 */
/* ================================================================== */

export const REPORT_ORDER: MeasurementsName[] = [
  "Operating Time",
  "Idle Time",
  "Temperature",
  "Pressure",
  "Natural Gas Consumption",
  "Gas Flow Rate",
];
