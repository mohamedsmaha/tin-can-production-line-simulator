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
  CoolingWater_OperatingModeIdentity,
  CoolingWater_FailureIdentity,
  CoolingWater_BreakdownIdentity,
  CoolingWater_CorrectiveMaintenanceIdentity,
  CoolingWater_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  CoolingWater_PM_FREQUENCY,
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
/*   Active Power of: AirCompressorData, BodyMakerData, NeckerFlangerData, PrintingData*/
/* ================================================================== */

export const PREVIOUS_MACHINE = "AirCompressorData"; // the biggest heat source (the others are listed in `power`)

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });
const power = (machine: string) => ({ machine, measurement: "Active Power" });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Closed-loop cooling water system: a 15 kW / 400 V circulation pump sends cooling water to the compressor oil   */
/* cooler, the body maker hydraulics / coolant, the decorator and the necker. A cooling tower / chiller removes     */
/* the heat. The heat taken is a fraction of the electrical power of each machine:                                 */
/*   heat load (kW) = sum of (heat fraction x active power) of the machines                                         */
/*   water flow (m3/h) = heat load / (1.163 x delta T)   (1.163 = specific heat 4.186 kJ/kgK x 1000 kg/m3 / 3600)    */
/*   supply temperature rises when the demand is close to the capacity or the exchanger is fouled                   */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- main drive: 15 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 15; // kW, rated shaft power
const PF_RATED = 0.84;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.45; // share of rated torque with no useful work
const LOAD_RUN = 0.45; // extra share at full duty
const RISE_RATED = 45; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.4; // mm/s, healthy machine at low load
const VIB_PER_SHARE = 1.4; // mm/s added at full load (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 8; // dB(A) added at full load

/* ---- cooling system (assumptions) ---- */
const HEAT_FRACTION_30 = 0.75; // share of the electrical power of the compressor that goes into the water
const HEAT_FRACTION_5 = 0.5; // share of the electrical power of the body maker that goes into the water
const HEAT_FRACTION_23 = 0.25; // share of the electrical power of the necker that goes into the water
const HEAT_FRACTION_12 = 0.25; // share of the electrical power of the decorator that goes into the water
const DELTA_T = 4.5; // K, design temperature rise of the water over the consumers
const HEADROOM = 1.1; // the loop is run 10 % above the calculated flow
const FLOW_CAPACITY = 40; // m3/h, pump / loop capacity
const SUPPLY_T = 29; // deg C, supply water temperature (tower / chiller)
const SUPPLY_RISE_PER_OVERLOAD = 12; // K per 100 % of flow above 85 % of the loop capacity
const P_SET = 4.2; // bar, pump pressure at zero flow (pump curve: falls with the flow squared)
const P_DROP_AT_CAPACITY = 0.8; // bar lost at full flow
const MAKEUP_SHARE = 0.012; // share of the circulating water that is lost by evaporation, blow-down and drift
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

// Cooling water flow (m3/h) needed to take the heat of the machines away, limited by the loop capacity.
// `capacityFactor` < 1 = clogged filter, worn pump, partly closed valves.
const flowGen = (capacityFactor: [number, number] = [1, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { p30: power("AirCompressorData"), p5: power("BodyMakerData"), p23: power("NeckerFlangerData"), p12: power("PrintingData") },
    fn: (_v, _m, e) => {
      const heatKw = HEAT_FRACTION_30 * e.p30 + HEAT_FRACTION_5 * e.p5 + HEAT_FRACTION_23 * e.p23 + HEAT_FRACTION_12 * e.p12; // kW
      if (heatKw < 1) return 0;
      const need = ((heatKw / (1.163 * DELTA_T)) * HEADROOM);
      return Math.min(need, FLOW_CAPACITY * between(capacityFactor[0], capacityFactor[1])) * (1 + between(-0.01, 0.01));
    },
  },
});

// Running time: the pump runs while there is heat to remove. `availability` = trips of the pump / fan
const opGen = (availability: [number, number] = [0.995, 1]): Gen => ({
  formula: {
    sources: ["Cooling Water Flow"],
    fn: (v, m) => (v["Cooling Water Flow"] <= 0 ? 0 : m * between(availability[0], availability[1])),
  },
});

// Pump pressure (bar) = pump curve (falls with the flow squared) - `drop` (clogged filter)
const pressureGen = (drop = 0, wander = 0.05): Gen => ({
  formula: {
    sources: ["Cooling Water Flow"],
    fn: (v) =>
      v["Cooling Water Flow"] <= 0
        ? 0
        : P_SET - P_DROP_AT_CAPACITY * (v["Cooling Water Flow"] / FLOW_CAPACITY) ** 2 - drop + between(-wander, wander),
    noise: true,
  },
});

// Make-up water (m3) = what evaporates / is blown down (a share of the circulating water) + leaks
const waterGen = (leakM3PerHour = 0): Gen => ({
  formula: {
    sources: ["Cooling Water Flow", "Operating Time"],
    fn: (v) => jitter((v["Cooling Water Flow"] * MAKEUP_SHARE + leakM3PerHour) * (v["Operating Time"] / 60), 0.05),
  },
});

// Supply water temperature (deg C): the tower temperature, higher when the loop is close to its capacity.
// `extra` = fouled heat exchanger, failed tower fan, drifting sensor (reading error)
const supplyTempGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Cooling Water Flow"],
    fn: (v) =>
      v["Cooling Water Flow"] <= 0
        ? AMBIENT
        : SUPPLY_T + SUPPLY_RISE_PER_OVERLOAD * Math.max(0, v["Cooling Water Flow"] / FLOW_CAPACITY - 0.85) + extra + between(-0.4, 0.4),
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
    sources: ["Cooling Water Flow"],
    fn: (v, _m, _e) => {
      const share = v["Cooling Water Flow"] / FLOW_CAPACITY;
      return share > 0.02 ? VIB_BASE + VIB_PER_SHARE * share + extra : 0.1;
    },
    noise: true,
  },
});

// Average current of the period = current while running x share of the period it runs.
const currentGen = (loadFactor = 1): Gen => ({
  formula: {
    sources: ["Cooling Water Flow", "Operating Time"],
    fn: (v, m, _e) => {
      const duty = dutyOf(v["Operating Time"], m);
      if (duty <= 0) return 0;
      const share = v["Cooling Water Flow"] / FLOW_CAPACITY;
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

// Noise (dB(A)): workshop background + grows with the working speed and the vibration
const noiseGen = (extraDb = 0): Gen => ({
  formula: {
    sources: ["Cooling Water Flow", "Vibration Velocity"],
    fn: (v, _m, _e) => {
      const share = v["Cooling Water Flow"] / FLOW_CAPACITY;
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

export const coolingWaterDefs: Def[] = [
  { name: "Cooling Water Flow", unit: "m³/h", realism: [0.2, 1], range: [0, 60, 25], gen: flowGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 58], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 2], gen: IDLE_GEN },
  { name: "Pressure", unit: "bar", realism: [0.02, 0.1], range: [0, 10, 3.9], gen: pressureGen() },
  { name: "Water Consumption", unit: "m³", amount: true, realism: [0, 0], range: [0, 5, 0.3], gen: waterGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 56, 25.8], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 24, 14.4], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 24, 14.4], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 60, 29], gen: supplyTempGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createCoolingWaterSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    coolingWaterDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-63 / OPM-64) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      coolingWaterDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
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
    S(CoolingWater_OperatingModeIdentity.ON, ScenarioCategory.Normal, coolingWaterDefs),
    S(CoolingWater_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-158 .. F-160) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-158 Water Filter Clogging
    // clogged water filter cartridge: pressure loss, less water flows (cooling capacity falls), pump works harder
    S(CoolingWater_FailureIdentity.WaterFilterClogging, ScenarioCategory.Failure, derive(coolingWaterDefs, {
      "Cooling Water Flow": { gen: flowGen([0.8, 0.9]) },
      "Pressure": { gen: pressureGen(1) },
      "Current": { gen: currentGen(1.08) },
    })),

    // F-159 Heat Exchanger Fouling
    // heat exchanger fouling: heat is not rejected, supply water gets warmer, a little more pump effort
    S(CoolingWater_FailureIdentity.HeatExchangerFouling, ScenarioCategory.Failure, derive(coolingWaterDefs, {
      "Temperature": { gen: supplyTempGen(6) },
      "Current": { gen: currentGen(1.05) },
    })),

    // F-160 Temperature Sensor Drift
    // temperature sensor drift: the sensor reads 4 K too high, so the loop works harder than necessary (more water, more pump power)
    S(CoolingWater_FailureIdentity.TemperatureSensorDrift, ScenarioCategory.Failure, derive(coolingWaterDefs, {
      "Cooling Water Flow": { gen: flowGen([1, 1]) },
      "Temperature": { gen: supplyTempGen(4) },
      "Current": { gen: currentGen(1.1) },
    })),
  ];

  /* ---------------- Breakdowns (F-161 .. F-162) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-161 Pump Seal Leakage
    // pump seal leakage: pressure cannot be held, a lot of water is lost, the pump trips often
    S(CoolingWater_BreakdownIdentity.PumpSealLeakage, ScenarioCategory.Breakdown, derive(coolingWaterDefs, {
      "Operating Time": { gen: opGen([0.35, 0.55]) },
      "Cooling Water Flow": { gen: flowGen([0.4, 0.6]) },
      "Pressure": { gen: pressureGen(1.5, 0.15) },
      "Water Consumption": { gen: waterGen(1.2) },
      "Vibration Velocity": { gen: vibGen(1.8) },
      "Noise Level": { gen: noiseGen(6) },
      "Temperature": { gen: supplyTempGen(8) },
    })),

    // F-162 Cooling Fan Motor Failure
    // cooling fan motor failure: the tower cannot cool the water, supply temperature climbs, the fan motor trips
    S(CoolingWater_BreakdownIdentity.CoolingFanMotorFailure, ScenarioCategory.Breakdown, derive(coolingWaterDefs, {
      "Operating Time": { gen: opGen([0.5, 0.7]) },
      "Temperature": { gen: supplyTempGen(12) },
      "Current": { gen: currentGen(1.3) },
      "Vibration Velocity": { gen: vibGen(2.5) },
      "Noise Level": { gen: noiseGen(5) },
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
      "Cooling Water Flow": { range: [0, 60, 0], gen: { fixed: 0 } },
      "Vibration Velocity": { range: [0, 20, 1.0], gen: { random: [0.4, 0.9] } },
      Current: { range: [0, 56, 18.3], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 24, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 24, 1], gen: ENERGY_GEN },
      Temperature: { range: [10, 60, 29], gen: { random: [27, 31] } },
      "Noise Level": { range: [40, 115, 64], gen: { random: [60, 66] } },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = CoolingWater_CorrectiveMaintenanceIdentity;
  const PM = CoolingWater_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-158 .. CM-162) ---------------- */
  const corrective: Scenario[] = [
    // CM-158 Water filter cartridge replacement - system off
    S(CM.WaterFilterCartridgeReplacement, CORRECTIVE, stoppedDefs()),
    // CM-159 Heat exchanger chemical cleaning - system off
    S(CM.HeatExchangerChemicalCleaning, CORRECTIVE, stoppedDefs()),
    // CM-160 Temperature sensor replacement and calibration - system off
    S(CM.TemperatureSensorReplacementAndCalibration, CORRECTIVE, stoppedDefs()),
    // CM-161 Pump mechanical seal replacement - system off, pump oil changed
    S(CM.PumpMechanicalSealReplacement, CORRECTIVE, stoppedDefs(lubricated(90, 97))),
    // CM-162 Cooling fan motor replacement - short empty test run
    S(CM.CoolingFanMotorReplacement, CORRECTIVE, stoppedDefs(testRun([3, 8], 1))),
  ];

  /* ---------------- Preventive (PM-156 .. PM-160, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-156 Water filter inspection - system off
    S(PM.WaterFilterInspection, PREVENTIVE, stoppedDefs()),
    // PM-157 Heat exchanger inspection and cleaning - system off
    S(PM.HeatExchangerInspectionAndCleaning, PREVENTIVE, stoppedDefs()),
    // PM-158 Temperature sensor inspection - system off
    S(PM.TemperatureSensorInspection, PREVENTIVE, stoppedDefs()),
    // PM-159 Circulation pump inspection - system off, oil topped up
    S(PM.CirculationPumpInspection, PREVENTIVE, stoppedDefs(lubricated(88, 96))),
    // PM-160 Cooling fan inspection - short empty test run
    S(PM.CoolingFanInspection, PREVENTIVE, stoppedDefs(testRun([2, 5], 1))),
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

const defaultSet = createCoolingWaterSet(60);

export const CoolingWater_Measurements       : Measurement[] = defaultSet.measurements;
export const CoolingWater_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const CoolingWater_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const CoolingWater_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const CoolingWater_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const CoolingWater_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const CoolingWater_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_CoolingWater_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_CoolingWater_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_CoolingWater_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_CoolingWaterCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_CoolingWaterPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: CoolingWater_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Water Consumption",
  "Cooling Water Flow",
];
