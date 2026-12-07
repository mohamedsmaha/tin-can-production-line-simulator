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
  AirCompressor_OperatingModeIdentity,
  AirCompressor_FailureIdentity,
  AirCompressor_BreakdownIdentity,
  AirCompressor_CorrectiveMaintenanceIdentity,
  AirCompressor_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  AirCompressor_PM_FREQUENCY,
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
/*   Compressed Air Consumption of: BodyMakerData, TrimmingData, PrintingData, ExternalCoatingData*/
/*     InternalLacqueringData, NeckerFlangerData, CanInspectionData, PalletizerData*/
/* ================================================================== */

export const PREVIOUS_MACHINE = "PalletizerData"; // the last air consumer of the line (the others are listed in `air`)

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });
const air = (machine: string) => ({ machine, measurement: "Compressed Air Consumption" });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Screw air compressor (oil-injected, load / unload control): a 160 kW / 400 V motor drives the airend. The line's  */
/* machines draw compressed air; the compressor must make exactly what they use plus the leaks in the pipework.     */
/*   demand (m3/h) = sum of the air used by the machines (m3 per period x 60 / period minutes) x (1 + leak share)    */
/*   delivered flow = demand, limited by the free air delivery (FAD) of the compressor                              */
/*   motor load = unloaded share (~40 %) + loaded share x flow / FAD ->  current, power, heat                       */
/*   specific energy check: 160 kW / 1650 m3/h = 0.097 kWh/m3 (typical for a 7 bar screw compressor)                */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- main drive: 160 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 160; // kW, rated shaft power
const PF_RATED = 0.9;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.4; // share of rated torque with no useful work
const LOAD_RUN = 0.6; // extra share at full duty
const RISE_RATED = 55; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.8; // mm/s, healthy machine at low load
const VIB_PER_SHARE = 2.2; // mm/s added at full load (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 10; // dB(A) added at full load

/* ---- compressor (assumptions) ---- */
const FAD = 1650; // m3/h free air delivery at 7 bar
const P_SET = 7; // bar, line pressure (load / unload band 6.5 - 7.5 bar)
const LEAK_SHARE = 0.12; // share of the production that leaks away in the pipework (typical 10 - 20 %)
const MIN_FLOW_SHARE = 0.02; // below this share of the FAD the compressor is stopped
const OIL_L_PER_M3 = 0.00002; // L of oil lost per m3 of air (carry-over + drains)
const SAG_PER_OVERLOAD = 8; // bar lost per 100 % of load above 92 % of the FAD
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

// Delivered air flow (m3/h): what the machines use (their air per period turned into m3/h) plus the leaks,
// limited by what the compressor can deliver. `capacityFactor` < 1 = clogged intake, worn airend, tripping motor.
const flowGen = (capacityFactor: [number, number] = [1, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { a5: air("BodyMakerData"), a7: air("TrimmingData"), a12: air("PrintingData"), a14: air("ExternalCoatingData"), a19: air("InternalLacqueringData"), a23: air("NeckerFlangerData"), a25: air("CanInspectionData"), a29: air("PalletizerData") },
    fn: (_v, m, e) => {
      const demand = ((e.a5 + e.a7 + e.a12 + e.a14 + e.a19 + e.a23 + e.a25 + e.a29) * 60) / m * (1 + LEAK_SHARE); // m3/h
      if (demand < FAD * MIN_FLOW_SHARE) return 0;
      return Math.min(demand, FAD * between(capacityFactor[0], capacityFactor[1])) * (1 + between(-0.005, 0.005));
    },
  },
});

// Running time: with load / unload control the motor runs the whole period whenever there is demand.
// `availability` = how much of the period it can run (tripping motor, thermal shutdowns).
const opGen = (availability: [number, number] = [0.995, 1]): Gen => ({
  formula: {
    sources: ["Air Flow Rate"],
    fn: (v, m) => (v["Air Flow Rate"] <= 0 ? 0 : m * between(availability[0], availability[1])),
  },
});

// Line pressure (bar): the setpoint, minus `drop` (saturated separator, clogged filters), minus a sag when the demand
// reaches the capacity of the compressor.
const pressureGen = (drop = 0, wander = 0.15): Gen => ({
  formula: {
    sources: ["Air Flow Rate"],
    fn: (v) =>
      v["Air Flow Rate"] <= 0
        ? 0
        : P_SET - drop - SAG_PER_OVERLOAD * Math.max(0, v["Air Flow Rate"] / FAD - 0.92) + between(-wander, wander),
    noise: true,
  },
});

// Oil lost (L) = air delivered x oil carry-over. `mult` = saturated oil separator (much more carry-over)
const oilGen = (mult = 1): Gen => ({
  formula: {
    sources: ["Air Flow Rate", "Operating Time"],
    fn: (v) => jitter(v["Air Flow Rate"] * (v["Operating Time"] / 60) * OIL_L_PER_M3 * mult, 0.08),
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
      const share = v["Air Flow Rate"] / FAD;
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
      const share = v["Air Flow Rate"] / FAD;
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
      const share = v["Air Flow Rate"] / FAD;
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

export const airCompressorDefs: Def[] = [
  { name: "Air Flow Rate", unit: "m³/h", realism: [5, 25], range: [0, 1800, 1100], gen: flowGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 58], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 2], gen: IDLE_GEN },
  { name: "Pressure", unit: "bar", realism: [0.02, 0.1], range: [0, 10, 7], gen: pressureGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 552, 275.9], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 256, 170.8], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 256, 170.8], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 150, 55], gen: tempGen() },
  { name: "Lubricant Consumption", unit: "L", amount: true, realism: [0, 0], range: [0, 2, 0.03], gen: oilGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createAirCompressorSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    airCompressorDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-59 / OPM-60) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      airCompressorDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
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
    S(AirCompressor_OperatingModeIdentity.ON, ScenarioCategory.Normal, airCompressorDefs),
    S(AirCompressor_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-148 .. F-150) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-148 Intake Filter Clogging
    // clogged intake filter: the airend cannot breathe, the delivery falls (about 10 % less air) and the motor works at a worse point
    S(AirCompressor_FailureIdentity.IntakeFilterClogging, ScenarioCategory.Failure, derive(airCompressorDefs, {
      "Air Flow Rate": { gen: flowGen([0.86, 0.93]) },
      "Current": { gen: currentGen(1.05) },
      "Temperature": { gen: tempGen(3) },
    })),

    // F-149 Oil Separator Saturation
    // saturated oil separator: pressure drop across it, much more oil in the air, hotter oil
    S(AirCompressor_FailureIdentity.OilSeparatorSaturation, ScenarioCategory.Failure, derive(airCompressorDefs, {
      "Pressure": { gen: pressureGen(0.5) },
      "Lubricant Consumption": { gen: oilGen(8) },
      "Current": { gen: currentGen(1.08) },
      "Temperature": { gen: tempGen(5) },
    })),

    // F-150 Cooler Fouling
    // fouled cooler: the oil cannot be cooled, high discharge temperature, thermal shutdowns now and then
    S(AirCompressor_FailureIdentity.CoolerFouling, ScenarioCategory.Failure, derive(airCompressorDefs, {
      "Operating Time": { gen: opGen([0.93, 0.98]) },
      "Temperature": { gen: tempGen(15) },
      "Noise Level": { gen: noiseGen(2) },
    })),
  ];

  /* ---------------- Breakdowns (F-151 .. F-152) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-151 Airend Bearing Failure
    // airend bearing failure: high vibration and heat, the compressor trips and delivers a part of the demand
    S(AirCompressor_BreakdownIdentity.AirendBearingFailure, ScenarioCategory.Breakdown, derive(airCompressorDefs, {
      "Air Flow Rate": { gen: flowGen([0.35, 0.5]) },
      "Operating Time": { gen: opGen([0.35, 0.5]) },
      "Vibration Velocity": { gen: vibGen(5) },
      "Current": { gen: currentGen(1.3) },
      "Temperature": { gen: tempGen(30) },
      "Noise Level": { gen: noiseGen(9) },
      "Lubrication Level": { gen: lubeGen(40, 60) },
    })),

    // F-152 Motor Failure
    // drive motor failure: the motor trips again and again, current above rated, hot winding
    S(AirCompressor_BreakdownIdentity.MotorFailure, ScenarioCategory.Breakdown, derive(airCompressorDefs, {
      "Air Flow Rate": { gen: flowGen([0.25, 0.4]) },
      "Operating Time": { gen: opGen([0.25, 0.4]) },
      "Current": { gen: currentGen(1.6) },
      "Temperature": { gen: tempGen(28) },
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
      "Air Flow Rate": { range: [0, 1800, 0], gen: { fixed: 0 } },
      "Vibration Velocity": { range: [0, 20, 1.0], gen: { random: [0.5, 1.1] } },
      Current: { range: [0, 552, 156.0], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 256, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 256, 1], gen: ENERGY_GEN },
      Temperature: { range: [10, 150, 40], gen: tempGen() },
      "Noise Level": { range: [40, 115, 70], gen: { random: [66, 72] } },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = AirCompressor_CorrectiveMaintenanceIdentity;
  const PM = AirCompressor_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-148 .. CM-152) ---------------- */
  const corrective: Scenario[] = [
    // CM-148 Intake filter replacement - compressor off
    S(CM.IntakeFilterReplacement, CORRECTIVE, stoppedDefs()),
    // CM-149 Oil separator replacement - compressor off, new oil
    S(CM.OilSeparatorReplacement, CORRECTIVE, stoppedDefs(lubricated(92, 98))),
    // CM-150 Cooler cleaning - compressor off
    S(CM.CoolerCleaning, CORRECTIVE, stoppedDefs()),
    // CM-151 Airend bearing replacement - compressor off, new oil
    S(CM.AirendBearingReplacement, CORRECTIVE, stoppedDefs(lubricated(92, 98))),
    // CM-152 Drive motor repair - short empty test run
    S(CM.DriveMotorInspectionAndRepair, CORRECTIVE, stoppedDefs(testRun([3, 8], 1))),
  ];

  /* ---------------- Preventive (PM-146 .. PM-150, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-146 Intake filter inspection - compressor off
    S(PM.IntakeFilterInspection, PREVENTIVE, stoppedDefs()),
    // PM-147 Oil separator differential pressure inspection - compressor off
    S(PM.OilSeparatorDifferentialPressureInspection, PREVENTIVE, stoppedDefs()),
    // PM-148 Cooler cleaning - compressor off
    S(PM.CoolerCleaning, PREVENTIVE, stoppedDefs()),
    // PM-149 Drain valve inspection - compressor off
    S(PM.DrainValveInspection, PREVENTIVE, stoppedDefs()),
    // PM-150 Airend inspection and oil analysis - compressor off, oil topped up
    S(PM.AirendInspectionAndOilAnalysis, PREVENTIVE, stoppedDefs(lubricated(90, 97))),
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

const defaultSet = createAirCompressorSet(60);

export const AirCompressor_Measurements       : Measurement[] = defaultSet.measurements;
export const AirCompressor_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const AirCompressor_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const AirCompressor_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const AirCompressor_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const AirCompressor_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const AirCompressor_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_AirCompressor_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_AirCompressor_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_AirCompressor_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_AirCompressorCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_AirCompressorPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: AirCompressor_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Lubricant Consumption",
];
