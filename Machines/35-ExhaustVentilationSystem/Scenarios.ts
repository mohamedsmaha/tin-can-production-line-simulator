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
  ExhaustVentilation_OperatingModeIdentity,
  ExhaustVentilation_FailureIdentity,
  ExhaustVentilation_BreakdownIdentity,
  ExhaustVentilation_CorrectiveMaintenanceIdentity,
  ExhaustVentilation_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  ExhaustVentilation_PM_FREQUENCY,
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
/*   Natural Gas Consumption of PinOvenData, InsideBakeOvenData    */
/*   Lacquer Consumption of ExternalCoatingData, InternalLacqueringData*/
/* ================================================================== */

export const PREVIOUS_MACHINE = "InsideBakeOvenData"; // the inside bake oven (the other sources are read through `gasOf` / `lacquerOf`)

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });
const gasOf = (machine: string) => ({ machine, measurement: "Natural Gas Consumption" });
const lacquerOf = (machine: string) => ({ machine, measurement: "Lacquer Consumption" });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Exhaust and ventilation system: a 45 kW / 400 V fan pulls the oven flue gas and the lacquer solvent vapour out   */
/* of the ovens and the coating booths through a filter bank.                                                      */
/*   air needed (m3/h) = base room / booth ventilation + dilution of the oven flue gas + dilution of the solvent   */
/*                       vapour below the explosion limit (solvent = lacquer x solvent share)                      */
/*   fan law: power ~ flow^3;  duct pressure ~ flow^2 x filter clogging                                           */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- main drive: 45 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 45; // kW, rated shaft power
const PF_RATED = 0.86;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.2; // share of rated torque with no useful work
const LOAD_RUN = 0.75; // extra share at full duty
const RISE_RATED = 40; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.8; // mm/s, healthy machine at low load
const VIB_PER_SHARE = 2.6; // mm/s added at full load (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 12; // dB(A) added at full load

/* ---- exhaust system (assumptions) ---- */
const Q_NOMINAL = 35000; // m3/h, design flow of the fan
const Q_CAPACITY = 55000; // m3/h, maximum flow of the fan at full speed
const BASE_FLOW = 20000; // m3/h, room, booth and oven general ventilation (always needed while the line runs)
const FLUE_DILUTION = 40; // m3 of air per m3 of natural gas burned (flue gas dilution / cooling)
const SOLVENT_SHARE = 0.6; // share of the lacquer that evaporates as solvent (assumption)
const AIR_PER_KG_SOLVENT = 200; // m3 of air per kg of solvent (keeps the vapour well below the explosion limit)
const P_DESIGN = 0.015; // bar (1.5 kPa) total pressure drop of the duct and clean filters at the nominal flow
/* ================================================================== */
/* Small helpers                                                       */
/* ================================================================== */

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
// +/- pct around a value. 0 stays 0 (an OFF machine must not show a reading)
const jitter = (x: number, pct: number) => x * (1 + (Math.random() * 2 - 1) * pct);

// share of the period the machine was running (0..1)
const dutyOf = (operatingMin: number, periodMin: number) =>
  periodMin > 0 ? Math.min(1, Math.max(0, operatingMin / periodMin)) : 0;

// Random count with mean `lambda`: Poisson for small means, normal approximation for large ones
const gauss = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-12)) * Math.cos(2 * Math.PI * Math.random());
const countOf = (lambda: number) =>
  lambda <= 0 ? 0 : lambda < 40 ? poisson(lambda) : Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gauss()));

// Motor current WHILE RUNNING. Torque (active) current follows the load, the magnetising current is
// always there:  I = sqrt(Ir^2 + Ia^2).  `share` = work done relative to the nominal work (0..1+),
// `loadFactor` > 1 = more losses (friction, worn parts, overload).
const motorCurrent = (share: number, loadFactor: number): number => {
  const load = Math.min(1.7, loadFactor * (LOAD_IDLE + LOAD_RUN * share));
  return Math.hypot(I_MAGNETISING, IA_RATED * load);
};

// The reported Current is averaged over the period (zero while stopped),
// so the current WHILE RUNNING = average / duty. Used by voltage, power factor and temperature.
const runningCurrent = (avgCurrent: number, duty: number): number =>
  duty > 0.02 ? Math.min(2 * I_RATED, avgCurrent / duty) : 0;

/* ================================================================== */
/* Equations (shared by normal / failure / maintenance)                */
/* ================================================================== */

// Air flow (m3/h): the air the ovens and booths need, limited by the fan capacity.
// `capacityFactor` < 1 = clogged filters, slipping belt (lower fan speed).
const flowGen = (capacityFactor: [number, number] = [1, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { gasPin: gasOf("PinOvenData"), gasIbo: gasOf("InsideBakeOvenData"), lacExt: lacquerOf("ExternalCoatingData"), lacInt: lacquerOf("InternalLacqueringData") },
    fn: (_v, m, e) => {
      const gasRate = ((e.gasPin + e.gasIbo) * 60) / m; // m3/h of gas burned
      const solventRate = ((e.lacExt + e.lacInt) * SOLVENT_SHARE * 60) / m; // kg/h of solvent
      if (gasRate + solventRate <= 0.5) return 0; // line stopped: only the minimum ventilation of the building remains
      const need = BASE_FLOW + FLUE_DILUTION * gasRate + AIR_PER_KG_SOLVENT * solventRate;
      return Math.min(need, Q_CAPACITY * between(capacityFactor[0], capacityFactor[1])) * (1 + between(-0.01, 0.01));
    },
  },
});

// Running time: the fan runs while the ovens / booths work. `availability` = trips
const opGen = (availability: [number, number] = [0.998, 1]): Gen => ({
  formula: {
    sources: ["Air Flow Rate"],
    fn: (v, m) => (v["Air Flow Rate"] <= 0 ? 0 : m * between(availability[0], availability[1])),
  },
});

// Duct static pressure (bar) = design loss x (flow / nominal flow)^2 x `clogging` (dirty filters)
const pressureGen = (clogging = 1): Gen => ({
  formula: {
    sources: ["Air Flow Rate"],
    fn: (v) => (v["Air Flow Rate"] <= 0 ? 0 : P_DESIGN * (v["Air Flow Rate"] / Q_NOMINAL) ** 2 * clogging * (1 + between(-0.03, 0.03))),
    noise: true,
  },
});

// Time balance: Operating + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: { sources: ["Operating Time"], fn: (v, m) => m - v["Operating Time"] },
};

// Vibration (ISO 10816): grows with the working speed; `extra` = mm/s added by the fault
const vibGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Air Flow Rate"],
    fn: (v, _m, _e) => {
      const share = (v["Air Flow Rate"] / Q_NOMINAL) ** 3;
      return share > 0.02 ? VIB_BASE + VIB_PER_SHARE * share + extra : 0.1;
    },
    noise: true,
  },
});

// Average current of the period = current while running x share of the period it runs.
const currentGen = (loadFactor = 1): Gen => ({
  formula: {
    sources: ["Air Flow Rate", "Operating Time"],
    fn: (v, m, _e) => {
      const duty = dutyOf(v["Operating Time"], m);
      if (duty <= 0) return 0;
      const share = (v["Air Flow Rate"] / Q_NOMINAL) ** 3;
      return jitter(motorCurrent(share, loadFactor) * duty, 0.02);
    },
  },
});

// Mains voltage: nominal with a small sag under load (feeder impedance). Measured at the incomer,
// so it is there even when the machine is stopped.
const VOLTAGE_GEN: Gen = {
  formula: {
    sources: ["Current", "Operating Time"],
    fn: (v, m) => {
      const iRun = runningCurrent(v["Current"], dutyOf(v["Operating Time"], m));
      return jitter(V_NOMINAL * (1 - VOLTAGE_SAG * (iRun / I_RATED)), 0.008);
    },
  },
};

// Power factor while running: PF = active current / total current (poor at light load)
const PF_GEN: Gen = {
  formula: {
    sources: ["Current", "Operating Time"],
    fn: (v, m) => {
      const iRun = runningCurrent(v["Current"], dutyOf(v["Operating Time"], m));
      if (iRun <= 0) return 0;
      const active = Math.sqrt(Math.max(iRun ** 2 - I_MAGNETISING ** 2, 0));
      return jitter(active / iRun, 0.01);
    },
  },
};

// 3-phase power: P = sqrt(3) x V x I x PF  (I is the period average, PF the running one)
const POWER_GEN: Gen = {
  formula: {
    sources: ["Current", "Power Factor", "Voltage"],
    fn: (v) => (Math.sqrt(3) * v["Voltage"] * v["Current"] * v["Power Factor"]) / 1000, // kW
  },
};

// Energy over the period = average power x hours in the period
const ENERGY_GEN: Gen = {
  formula: { sources: ["Active Power"], fn: (v, m) => (v["Active Power"] * m) / 60 }, // kWh
};

// Temperature = ambient + rise ~ I^2 (heat) x share of the period it runs (heat is kept a little
// between runs). `extraC` = heat of the fault itself (friction, bad bearing, winding fault ...)
const tempGen = (extraC = 0): Gen => ({
  formula: {
    sources: ["Current", "Operating Time"],
    fn: (v, m) => {
      const duty = dutyOf(v["Operating Time"], m);
      const iRun = runningCurrent(v["Current"], duty);
      const rise = RISE_RATED * (iRun / I_RATED) ** 2 * (0.3 + 0.7 * duty);
      return AMBIENT + rise + (duty > 0.02 ? extraC : 0);
    },
    noise: true,
  },
});

// Noise (dB(A)): workshop background + grows with the working speed and the vibration
const noiseGen = (extraDb = 0): Gen => ({
  formula: {
    sources: ["Air Flow Rate", "Vibration Velocity"],
    fn: (v, _m, _e) => {
      const share = (v["Air Flow Rate"] / Q_NOMINAL) ** 3;
      return NOISE_BG + NOISE_PER_SHARE * share + 1.5 * v["Vibration Velocity"] + (share > 0.02 ? extraDb : 0);
    },
    noise: true,
  },
});

// Lubricant level (%) - a level, it does not depend on the other measurements
const lubeGen = (lo: number, hi: number): Gen => ({ random: [lo, hi] });

/* ================================================================== */
/* The measurements. ORDER MATTERS: a measurement is calculated after   */
/* the ones it uses (same order as the report is evaluated)             */
/* ================================================================== */

export const exhaustVentilationDefs: Def[] = [
  { name: "Air Flow Rate", unit: "m³/h", realism: [20, 100], range: [0, 60000, 32000], gen: flowGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 60], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 0], gen: IDLE_GEN },
  { name: "Pressure", unit: "bar", realism: [0.0002, 0.001], range: [0, 0.1, 0.0125], gen: pressureGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 163, 78.2], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 72, 45.6], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 72, 45.6], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 150, 55], gen: tempGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createExhaustVentilationSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    exhaustVentilationDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-69 / OPM-70) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      exhaustVentilationDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        Voltage: { range: [0, 500, V_NOMINAL], gen: { random: [V_NOMINAL * 0.985, V_NOMINAL * 1.012] } },
        Temperature: { range: [10, 150, AMBIENT], gen: { random: [AMBIENT - 4, AMBIENT + 1] } },
        "Noise Level": { range: [40, 115, 58], gen: { random: [56, 60] } },
        "Lubrication Level": { range: [0, 100, 88], gen: lubeGen(82, 94) },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(ExhaustVentilation_OperatingModeIdentity.ON, ScenarioCategory.Normal, exhaustVentilationDefs),
    S(ExhaustVentilation_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-173 .. F-175) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-173 Filter Bank Clogging
    // clogged filter bank: duct pressure rises a lot, less air is pulled (about 12 % less), the fan works harder
    S(ExhaustVentilation_FailureIdentity.FilterBankClogging, ScenarioCategory.Failure, derive(exhaustVentilationDefs, {
      "Air Flow Rate": { gen: flowGen([0.8, 0.9]) },
      "Pressure": { gen: pressureGen(2.2) },
      "Current": { gen: currentGen(1.08) },
    })),

    // F-174 Drive Belt Wear
    // worn drive belt: the belt slips, the fan turns slower (less air) and the belt squeals; it heats the pulley
    S(ExhaustVentilation_FailureIdentity.DriveBeltWear, ScenarioCategory.Failure, derive(exhaustVentilationDefs, {
      "Air Flow Rate": { gen: flowGen([0.8, 0.92]) },
      "Vibration Velocity": { gen: vibGen(1.2) },
      "Noise Level": { gen: noiseGen(4) },
      "Temperature": { gen: tempGen(4) },
    })),

    // F-175 Impeller Imbalance
    // impeller imbalance: dust build-up on the blades, strong vibration at the fan speed, louder, bearings heat up
    S(ExhaustVentilation_FailureIdentity.ImpellerImbalance, ScenarioCategory.Failure, derive(exhaustVentilationDefs, {
      "Vibration Velocity": { gen: vibGen(4) },
      "Noise Level": { gen: noiseGen(6) },
      "Temperature": { gen: tempGen(5) },
      "Current": { gen: currentGen(1.05) },
    })),
  ];

  /* ---------------- Breakdowns (F-176 .. F-177) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-176 Fan Bearing Failure
    // fan bearing failure: very high vibration and heat, the fan is stopped by its protection a large part of the time
    S(ExhaustVentilation_BreakdownIdentity.FanBearingFailure, ScenarioCategory.Breakdown, derive(exhaustVentilationDefs, {
      "Air Flow Rate": { gen: flowGen([0.4, 0.6]) },
      "Operating Time": { gen: opGen([0.4, 0.6]) },
      "Vibration Velocity": { gen: vibGen(7) },
      "Temperature": { gen: tempGen(38) },
      "Noise Level": { gen: noiseGen(11) },
      "Current": { gen: currentGen(1.25) },
      "Lubrication Level": { gen: lubeGen(25, 45) },
    })),

    // F-177 Fan Motor Failure
    // fan motor failure: the motor trips again and again, current above rated, hot winding, very little air
    S(ExhaustVentilation_BreakdownIdentity.FanMotorFailure, ScenarioCategory.Breakdown, derive(exhaustVentilationDefs, {
      "Air Flow Rate": { gen: flowGen([0.25, 0.4]) },
      "Operating Time": { gen: opGen([0.25, 0.4]) },
      "Current": { gen: currentGen(1.5) },
      "Temperature": { gen: tempGen(30) },
      "Vibration Velocity": { gen: vibGen(2.5) },
      "Noise Level": { gen: noiseGen(6) },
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
      "Air Flow Rate": { range: [0, 60000, 0], gen: { fixed: 0 } },
      "Vibration Velocity": { range: [0, 20, 1.0], gen: { random: [0.5, 1.2] } },
      Current: { range: [0, 163, 43.7], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.4], gen: PF_GEN },
      "Active Power": { range: [0, 72, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 72, 1], gen: ENERGY_GEN },
      Temperature: { range: [10, 150, 36], gen: tempGen() },
      "Noise Level": { range: [40, 115, 66], gen: { random: [62, 70] } },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = ExhaustVentilation_CorrectiveMaintenanceIdentity;
  const PM = ExhaustVentilation_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-173 .. CM-177) ---------------- */
  const corrective: Scenario[] = [
    // CM-173 Exhaust filter replacement - fan off
    S(CM.ExhaustFilterReplacement, CORRECTIVE, stoppedDefs()),
    // CM-174 Drive belt replacement and alignment - fan off
    S(CM.DriveBeltReplacementAndAlignment, CORRECTIVE, stoppedDefs()),
    // CM-175 Fan impeller cleaning and balancing - fan off
    S(CM.FanImpellerCleaningAndBalancing, CORRECTIVE, stoppedDefs()),
    // CM-176 Fan bearing replacement - fan off, bearings greased
    S(CM.FanBearingReplacement, CORRECTIVE, stoppedDefs(lubricated(90, 97))),
    // CM-177 Fan motor repair - short empty test run
    S(CM.FanMotorInspectionAndRepair, CORRECTIVE, stoppedDefs(testRun([3, 8], 1))),
  ];

  /* ---------------- Preventive (PM-171 .. PM-175, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-171 Filter bank inspection - fan off
    S(PM.FilterBankInspection, PREVENTIVE, stoppedDefs()),
    // PM-172 Drive belt inspection - fan off
    S(PM.DriveBeltInspection, PREVENTIVE, stoppedDefs()),
    // PM-173 Fan vibration inspection - short empty test run
    S(PM.FanVibrationInspection, PREVENTIVE, stoppedDefs(testRun([2, 5], 1))),
    // PM-174 Fan bearing lubrication - fan off, bearings greased
    S(PM.FanBearingLubrication, PREVENTIVE, stoppedDefs(lubricated(90, 97))),
    // PM-175 Fan motor inspection - short empty test run
    S(PM.FanMotorInspection, PREVENTIVE, stoppedDefs(testRun([2, 5], 1))),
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

const defaultSet = createExhaustVentilationSet(60);

export const ExhaustVentilation_Measurements       : Measurement[] = defaultSet.measurements;
export const ExhaustVentilation_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const ExhaustVentilation_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const ExhaustVentilation_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const ExhaustVentilation_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const ExhaustVentilation_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const ExhaustVentilation_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_ExhaustVentilation_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_ExhaustVentilation_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_ExhaustVentilation_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_ExhaustVentilationCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_ExhaustVentilationPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: ExhaustVentilation_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
  }));
}

/* ================================================================== */
/* Report column order                                                 */
/* ================================================================== */

export const REPORT_ORDER: MeasurementsName[] = [
  "Operating Time",
  "Idle Time",
  "Temperature",
  "Vibration Velocity",
  "Lubrication Level",
  "Noise Level",
  "Active Energy",
  "Active Power",
  "Voltage",
  "Current",
  "Power Factor",
  "Pressure",
  "Air Flow Rate",
];
