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
  AirDryerFilters_OperatingModeIdentity,
  AirDryerFilters_FailureIdentity,
  AirDryerFilters_BreakdownIdentity,
  AirDryerFilters_CorrectiveMaintenanceIdentity,
  AirDryerFilters_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  AirDryerFilters_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;
/* ================================================================== */
/* Previous machine - what this dryer depends on                       */
/*                                                                     */
/* The compressor MUST be simulated before the dryer (earlier in the    */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* the AirCompressor Machine object.                                    */
/*                                                                     */
/*   Air Flow Rate  -> the flow the dryer has to treat                  */
/*   Pressure       -> the pressure that comes into the dryer           */
/*   Operating Time -> the dryer runs while the compressor runs         */
/* ================================================================== */

export const PREVIOUS_MACHINE = "AirCompressorData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Refrigerated air dryer with filters: a 5.5 kW / 400 V refrigerant compressor cools the compressed air to a pressure  */
/* dew point of about 3 deg C; the water is drained. Filters and the heat exchanger cause a pressure loss.              */
/*   dew point = design dew point + extra when the flow is above the rated flow + fault (refrigerant, drain)           */
/*   pressure out = pressure in - (clean loss + loss that grows with the square of the flow) x clogging               */
/*   refrigerant compressor load follows the air flow that comes from the air compressor                             */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- main drive: 5.5 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 5.5; // kW, rated shaft power
const PF_RATED = 0.85;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.45; // share of rated torque with no useful work
const LOAD_RUN = 0.4; // extra share at full duty
const RISE_RATED = 45; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.3; // mm/s, healthy machine at low load
const VIB_PER_SHARE = 1.2; // mm/s added at full load (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 6; // dB(A) added at full load

/* ---- dryer (assumptions) ---- */
const FLOW_RATED = 1800; // m3/h, rated flow of the dryer (a little above the compressor FAD)
const DEW_SET = 3; // deg C, pressure dew point at or below the rated flow
const DEW_PER_OVERFLOW = 5; // K per 100 % of flow above the rated flow
const DP_CLEAN = 0.25; // bar, pressure loss of clean filters and exchanger at the rated flow... plus the flow part below
const DP_FLOW = 0.25; // bar, additional loss at the rated flow (grows with flow^2)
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

// Running time: the dryer runs while the compressor runs. `availability` = refrigerant compressor trips
const opGen = (availability: [number, number] = [0.995, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { compressorOp: fed("Operating Time") },
    fn: (_v, _m, e) => e.compressorOp * between(availability[0], availability[1]),
  },
});

// Pressure dew point (deg C) = design value + extra when overloaded + what the fault adds.
// A drifting sensor adds a reading error (`extra` negative = reads too low).
const dewGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Operating Time"],
    externals: { flow: fed("Air Flow Rate") },
    fn: (v, _m, e) =>
      v["Operating Time"] <= 0.01
        ? 0
        : DEW_SET + DEW_PER_OVERFLOW * Math.max(0, e.flow / FLOW_RATED - 1) + extra + between(-0.3, 0.3),
    noise: true,
  },
});

// Pressure out of the dryer (bar) = pressure in - loss. `clogging` multiplies the loss (clogged filters, drain)
const pressureGen = (clogging = 1): Gen => ({
  formula: {
    sources: ["Operating Time"],
    externals: { flow: fed("Air Flow Rate"), pIn: fed("Pressure") },
    fn: (v, _m, e) =>
      v["Operating Time"] <= 0.01 ? 0 : e.pIn - (DP_CLEAN + DP_FLOW * (e.flow / FLOW_RATED) ** 2) * clogging + between(-0.03, 0.03),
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
    sources: [],
    externals: { flow: fed("Air Flow Rate") },
    fn: (v, _m, e) => {
      const share = e.flow / FLOW_RATED;
      return share > 0.02 ? VIB_BASE + VIB_PER_SHARE * share + extra : 0.1;
    },
    noise: true,
  },
});

// Average current of the period = current while running x share of the period it runs.
const currentGen = (loadFactor = 1): Gen => ({
  formula: {
    sources: ["Operating Time"],
    externals: { flow: fed("Air Flow Rate") },
    fn: (v, m, e) => {
      const duty = dutyOf(v["Operating Time"], m);
      if (duty <= 0) return 0;
      const share = e.flow / FLOW_RATED;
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
    sources: ["Vibration Velocity"],
    externals: { flow: fed("Air Flow Rate") },
    fn: (v, _m, e) => {
      const share = e.flow / FLOW_RATED;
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

export const airDryerFiltersDefs: Def[] = [
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 58], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 2], gen: IDLE_GEN },
  { name: "Dew Point", unit: "°C", realism: [0.1, 0.4], range: [-10, 40, 3], gen: dewGen() },
  { name: "Pressure", unit: "bar", realism: [0.02, 0.1], range: [0, 10, 6.5], gen: pressureGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 21, 9.0], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 9, 5.0], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 9, 5.0], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 150, 55], gen: tempGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createAirDryerFiltersSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    airDryerFiltersDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-61 / OPM-62) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      airDryerFiltersDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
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
    S(AirDryerFilters_OperatingModeIdentity.ON, ScenarioCategory.Normal, airDryerFiltersDefs),
    S(AirDryerFilters_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-153 .. F-155) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-153 Filter Clogging
    // clogged filter elements: much higher pressure loss across the dryer, a little less air downstream
    S(AirDryerFilters_FailureIdentity.FilterClogging, ScenarioCategory.Failure, derive(airDryerFiltersDefs, {
      "Operating Time": { gen: opGen([0.98, 0.998]) },
      "Pressure": { gen: pressureGen(4) },
    })),

    // F-154 Dew Point Sensor Drift
    // dew point sensor drift: the sensor reads 5 K too low (the real dew point is not changed, but nobody sees a problem)
    S(AirDryerFilters_FailureIdentity.DewPointSensorDrift, ScenarioCategory.Failure, derive(airDryerFiltersDefs, {
      "Dew Point": { gen: dewGen(-5) },
    })),

    // F-155 Drain Valve Clogging
    // clogged drain valve: water is not removed, wet air (dew point up), more pressure loss
    S(AirDryerFilters_FailureIdentity.DrainValveClogging, ScenarioCategory.Failure, derive(airDryerFiltersDefs, {
      "Operating Time": { gen: opGen([0.97, 0.995]) },
      "Dew Point": { gen: dewGen(4) },
      "Pressure": { gen: pressureGen(1.5) },
    })),
  ];

  /* ---------------- Breakdowns (F-156 .. F-157) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-156 Refrigerant Compressor Failure
    // refrigerant compressor failure: no cooling, the dew point goes up to ~ 20 deg C or more, the motor trips and overheats
    S(AirDryerFilters_BreakdownIdentity.RefrigerantCompressorFailure, ScenarioCategory.Breakdown, derive(airDryerFiltersDefs, {
      "Operating Time": { gen: opGen([0.3, 0.5]) },
      "Dew Point": { gen: dewGen(20) },
      "Current": { gen: currentGen(1.5) },
      "Temperature": { gen: tempGen(25) },
      "Vibration Velocity": { gen: vibGen(3.5) },
      "Noise Level": { gen: noiseGen(8) },
    })),

    // F-157 Refrigerant Leakage
    // refrigerant leakage: less cooling, dew point climbs, the compressor runs hard and stops on low pressure from time to time
    S(AirDryerFilters_BreakdownIdentity.RefrigerantLeakage, ScenarioCategory.Breakdown, derive(airDryerFiltersDefs, {
      "Operating Time": { gen: opGen([0.8, 0.9]) },
      "Dew Point": { gen: dewGen(12) },
      "Current": { gen: currentGen(0.85) },
      "Temperature": { gen: tempGen(6) },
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
      "Vibration Velocity": { range: [0, 20, 1.0], gen: { random: [0.4, 0.9] } },
      Current: { range: [0, 21, 6.5], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 9, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 9, 1], gen: ENERGY_GEN },
      Temperature: { range: [10, 150, 36], gen: tempGen() },
      "Noise Level": { range: [40, 115, 62], gen: { random: [60, 64] } },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = AirDryerFilters_CorrectiveMaintenanceIdentity;
  const PM = AirDryerFilters_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-153 .. CM-157) ---------------- */
  const corrective: Scenario[] = [
    // CM-153 Filter element replacement - dryer off
    S(CM.FilterElementReplacement, CORRECTIVE, stoppedDefs()),
    // CM-154 Dew point sensor cleaning and calibration - dryer off
    S(CM.DewPointSensorCleaningAndCalibration, CORRECTIVE, stoppedDefs()),
    // CM-155 Drain valve cleaning and replacement - dryer off
    S(CM.DrainValveCleaningAndReplacement, CORRECTIVE, stoppedDefs()),
    // CM-156 Refrigerant compressor inspection and replacement - short empty test run
    S(CM.RefrigerantCompressorInspectionAndReplacement, CORRECTIVE, stoppedDefs(testRun([3, 8], 1))),
    // CM-157 Refrigerant leak repair and recharge - short test run
    S(CM.RefrigerantLeakRepairAndRecharge, CORRECTIVE, stoppedDefs(testRun([3, 8], 1))),
  ];

  /* ---------------- Preventive (PM-151 .. PM-155, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-151 Filter differential pressure inspection - dryer off
    S(PM.FilterDifferentialPressureInspection, PREVENTIVE, stoppedDefs()),
    // PM-152 Dew point sensor inspection - dryer off
    S(PM.DewPointSensorInspection, PREVENTIVE, stoppedDefs()),
    // PM-153 Drain valve inspection - dryer off
    S(PM.DrainValveInspection, PREVENTIVE, stoppedDefs()),
    // PM-154 Heat exchanger cleaning - dryer off
    S(PM.HeatExchangerCleaning, PREVENTIVE, stoppedDefs()),
    // PM-155 Refrigerant compressor inspection - dryer off
    S(PM.RefrigerantCompressorInspection, PREVENTIVE, stoppedDefs()),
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

const defaultSet = createAirDryerFiltersSet(60);

export const AirDryerFilters_Measurements       : Measurement[] = defaultSet.measurements;
export const AirDryerFilters_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const AirDryerFilters_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const AirDryerFilters_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const AirDryerFilters_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const AirDryerFilters_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const AirDryerFilters_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_AirDryerFilters_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_AirDryerFilters_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_AirDryerFilters_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_AirDryerFiltersCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_AirDryerFiltersPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: AirDryerFilters_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Dew Point",
];
