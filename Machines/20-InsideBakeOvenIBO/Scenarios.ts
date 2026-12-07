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
  InsideBakeOven_OperatingModeIdentity,
  InsideBakeOven_FailureIdentity,
  InsideBakeOven_BreakdownIdentity,
  InsideBakeOven_CorrectiveMaintenanceIdentity,
  InsideBakeOven_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  InsideBakeOven_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;
/* ================================================================== */
/* Previous machine - what this machine depends on                     */
/*                                                                     */
/* Internal Lacquering Machine MUST be simulated before this machine (earlier in the      */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* that Machine object.                                                 */
/*                                                                     */
/* What it takes from the previous machine, and why:                    */
/*   Total Production -> what is offered to this machine (supply)       */
/*   Operating Time   -> over how long it arrives = the arrival pace    */

/* ================================================================== */

export const PREVIOUS_MACHINE = "InternalLacqueringData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });

/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Inside bake oven (IBO): cans ride on a chain through a gas-fired hot-air oven. Circulation fans (55 kW / 400 V) move the hot air;  */
/* burners keep the set temperature. The oven stays hot while the line waits, so gas is used all the time:        */
/*   dwell time = oven length / chain speed;  chain speed follows the line (cans per minute x pitch)             */
/*   gas (m3) = full-load gas x (hold share + (1 - hold share) x load x running share) / burner efficiency       */
/*   zone temperature deviation grows when the load is above nominal or the burner / sensor is faulty            */
/* The oven air temperature (not the motor) is the "Temperature" of this machine.                                */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- line interface ---- */
const NOMINAL_RATE = 34700; // can/h, nominal flow of the line at this machine
const CAPACITY_FACTOR = 1.15; // the machine can run this much faster than the nominal flow
const CAPACITY_RATE = NOMINAL_RATE * Math.min(CAPACITY_FACTOR, 1.05); // can/h, fastest it can go (just above the nominal line rate, so a full buffer can drain)
const RUN_ON_MINUTES = 2.3; // keeps running after the last can has arrived (empties itself)

/* ---- main drive: 55 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 55; // kW, rated shaft power
const PF_RATED = 0.86;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.6; // running without product (share of rated torque)
const LOAD_RUN = 0.25; // extra load at the nominal rate
const RISE_RATED = 55; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.7; // mm/s, healthy machine at low speed
const VIB_PER_SHARE = 2.0; // mm/s added at the nominal rate (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 10; // dB(A) added at the nominal rate

/* ---- oven (assumptions) ---- */
const SETPOINT = 205; // deg C, oven air setpoint
const OVEN_LENGTH = 100; // m of chain inside the oven (folded passes)
const BELT_NOMINAL = 50; // m/min, chain speed at the nominal flow (dwell = OVEN_LENGTH / chain speed ~ 2 min)
const GAS_FULL = 85; // m3/h natural gas at full load (burner heat input / 9.5 kWh per m3)
const GAS_HOLD = 0.45; // share of the full-load gas needed just to keep the oven hot with no product
const ZONE_DEV_BASE = 0.8; // K, healthy zone-to-zone temperature deviation
const ZONE_DEV_PER_OVERLOAD = 12; // K per 100 % of load above 90 % of the nominal flow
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

// Pace at which the previous machine delivered (can/h while it was running)
const arrivalOf = (supply: number, prevOp: number) => (supply > 0 && prevOp > 0.05 ? supply / (prevOp / 60) : 0);

// can really processed: what it was offered, limited by what it can do while running
const processedOf = (speed: number, operatingMin: number, supply: number) =>
  Math.max(0, Math.min(supply, (speed * operatingMin) / 60));

// Working pace (can/h while running) = the pace the previous machine delivers, never faster than the
// machine's own capacity. `capacityFactor` < 1 = it cannot reach its full rate (wear, slow drive ...).
const speedGen = (capacityFactor: [number, number] = [1, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { supply: fed("Total Production"), prevOp: fed("Operating Time") },
    fn: (_v, _m, e) => {
      if (e.supply <= 0) return 0; // nothing to process: the machine stands still
      // It works at the pace the material arrives at, and never faster than its own capacity. When the
      // machine in front is stopped its operating time is 0 and the material comes out of the buffer:
      // the machine then runs at its OWN capacity instead of stopping with its neighbour.
      const arrival = arrivalOf(e.supply, e.prevOp) || CAPACITY_RATE;
      const capacity = CAPACITY_RATE * between(capacityFactor[0], capacityFactor[1]);
      return Math.min(arrival, capacity) * (1 + between(-0.004, 0.004));
    },
  },
});

// Running time: only while there is product = the time needed to process everything offered at its own pace
// + a short run-on. Never longer than the period.
// `availability` = how much of that time the machine itself is able to run (1 = never stops).
const opGen = (availability: [number, number] = [0.992, 1]): Gen => ({
  formula: {
    sources: ["Actual Production Speed"],
    externals: { supply: fed("Total Production") },
    fn: (v, m, e) => {
      const speed = v["Actual Production Speed"];
      if (e.supply <= 0 || speed <= 0) return 0;
      const needed = e.supply / (speed / 60); // minutes to process all of it
      return Math.min(m, needed + RUN_ON_MINUTES) * between(availability[0], availability[1]);
    },
  },
});

// Chain speed (m/min) follows the line: nominal chain speed x working pace / nominal pace. `slip` = elongated chain
// that does not carry the full speed.
const chainSpeedGen = (slip: [number, number] = [0.002, 0.006]): Gen => ({
  formula: {
    sources: ["Actual Production Speed"],
    fn: (v) => BELT_NOMINAL * (v["Actual Production Speed"] / NOMINAL_RATE) * (1 - between(slip[0], slip[1])),
  },
});

// Zone temperature deviation (K): the hottest and coldest zone differ more when the oven is overloaded.
// `extra` = deviation added by the fault (drifting thermocouple, weak burner, failed fan)
const zoneDevGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed"],
    fn: (v) =>
      ZONE_DEV_BASE + ZONE_DEV_PER_OVERLOAD * Math.max(0, v["Actual Production Speed"] / NOMINAL_RATE - 0.9) + extra,
    noise: true,
  },
});

// Oven air temperature (deg C) = setpoint, a little lower when the zones are uneven. `bias` = what the fault does
// to the reading (cold burner / failed flame: negative).
const processTempGen = (bias = 0): Gen => ({
  formula: {
    sources: ["Zone Temperature Deviation"],
    fn: (v) => SETPOINT + bias - 0.5 * v["Zone Temperature Deviation"] + between(-0.8, 0.8),
    noise: true,
  },
});

// Natural gas (m3) = full-load gas x (hold + (1 - hold) x load x running share) x period / burner efficiency.
// The oven burns gas even when no cans are in it (hold share). `efficiencyLoss` = dirty / badly set burner.
const gasGen = (efficiencyLoss = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    fn: (v, m) => {
      const duty = dutyOf(v["Operating Time"], m);
      const load = v["Actual Production Speed"] / NOMINAL_RATE;
      return jitter(((GAS_FULL * (GAS_HOLD + (1 - GAS_HOLD) * load * duty) * m) / 60) / (1 - efficiencyLoss), 0.02);
    },
  },
});

// Output = what was processed (nothing is lost inside this machine) -> never more than the previous machine delivered
const PRODUCTION_GEN: Gen = {
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) => Math.max(0, Math.round(processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply))),
  },
};

// Time balance: Operating + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: { sources: ["Operating Time"], fn: (v, m) => m - v["Operating Time"] },
};

// Vibration (ISO 10816): grows with the working speed; `extra` = mm/s added by the fault
const vibGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed"],
    fn: (v, _m, _e) => {
      const share = v["Actual Production Speed"] / NOMINAL_RATE;
      return share > 0.02 ? VIB_BASE + VIB_PER_SHARE * share + extra : 0.1;
    },
    noise: true,
  },
});

// Average current of the period = current while running x share of the period it runs.
const currentGen = (loadFactor = 1): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    fn: (v, m, _e) => {
      const duty = dutyOf(v["Operating Time"], m);
      if (duty <= 0) return 0;
      const share = v["Actual Production Speed"] / NOMINAL_RATE;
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
    sources: ["Actual Production Speed", "Vibration Velocity"],
    fn: (v, _m, _e) => {
      const share = v["Actual Production Speed"] / NOMINAL_RATE;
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

export const insideBakeOvenDefs: Def[] = [
  { name: "Actual Production Speed", unit: "can/h", realism: [60, 400], range: [0, 52050, 34353], gen: speedGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },
  { name: "Conveyor Speed", unit: "m/min", realism: [0.1, 0.5], range: [0, 100, 50], gen: chainSpeedGen() },
  { name: "Zone Temperature Deviation", unit: "°C", realism: [0.05, 0.3], range: [0, 60, 1.5], gen: zoneDevGen() },
  { name: "Temperature", unit: "°C", realism: [0.2, 0.8], range: [10, 300, 205], gen: processTempGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 199, 88.5], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 88, 49.9], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 88, 49.9], gen: ENERGY_GEN },
  { name: "Total Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 60000, 34700], gen: PRODUCTION_GEN },
  { name: "Natural Gas Consumption", unit: "m³", amount: true, realism: [0, 0], range: [0, 200, 82.5], gen: gasGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createInsideBakeOvenSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    insideBakeOvenDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-39 / OPM-40) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      insideBakeOvenDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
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
    S(InsideBakeOven_OperatingModeIdentity.ON, ScenarioCategory.Normal, insideBakeOvenDefs),
    S(InsideBakeOven_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-098 .. F-100) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-098 Thermocouple Drift
    // thermocouple drift: the controller works from a wrong reading, so the oven runs hot / uneven (zone deviation up, more gas)
    S(InsideBakeOven_FailureIdentity.ThermocoupleDrift, ScenarioCategory.Failure, derive(insideBakeOvenDefs, {
      "Operating Time": { gen: opGen([0.97, 0.995]) },
      "Zone Temperature Deviation": { gen: zoneDevGen(8) },
      "Temperature": { gen: processTempGen(6) },
      "Natural Gas Consumption": { gen: gasGen(0.06) },
    })),

    // F-099 Oven Chain Elongation
    // oven chain elongation: the slack chain slips and jerks, lost pace, more vibration and drive current, uneven heating
    S(InsideBakeOven_FailureIdentity.OvenChainElongation, ScenarioCategory.Failure, derive(insideBakeOvenDefs, {
      "Operating Time": { gen: opGen([0.92, 0.97]) },
      "Conveyor Speed": { gen: chainSpeedGen([0.03, 0.06]) },
      "Vibration Velocity": { gen: vibGen(0.9) },
      "Current": { gen: currentGen(1.1) },
      "Zone Temperature Deviation": { gen: zoneDevGen(3) },
      "Noise Level": { gen: noiseGen(3) },
      "Lubrication Level": { gen: lubeGen(50, 68) },
    })),

    // F-100 Burner Efficiency Loss
    // burner efficiency loss: dirty burner head / bad air-gas ratio, more gas for the same heat, oven colder and less even
    S(InsideBakeOven_FailureIdentity.BurnerEfficiencyLoss, ScenarioCategory.Failure, derive(insideBakeOvenDefs, {
      "Operating Time": { gen: opGen([0.95, 0.99]) },
      "Zone Temperature Deviation": { gen: zoneDevGen(6) },
      "Temperature": { gen: processTempGen(-5) },
      "Natural Gas Consumption": { gen: gasGen(0.18) },
    })),
  ];

  /* ---------------- Breakdowns (F-101 .. F-102) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-101 Flame Sensor Failure
    // flame sensor failure: the burner trips again and again, the oven cools down, the line cannot keep its pace
    S(InsideBakeOven_BreakdownIdentity.FlameSensorFailure, ScenarioCategory.Breakdown, derive(insideBakeOvenDefs, {
      "Operating Time": { gen: opGen([0.2, 0.4]) },
      "Zone Temperature Deviation": { gen: zoneDevGen(25) },
      "Temperature": { gen: processTempGen(-35) },
      "Natural Gas Consumption": { gen: gasGen(0.35) },
      "Noise Level": { gen: noiseGen(4) },
    })),

    // F-102 Circulation Fan Motor Failure
    // circulation fan motor failure: hot air no longer circulates, strong zone differences, high vibration, fan motor overloaded
    S(InsideBakeOven_BreakdownIdentity.CirculationFanMotorFailure, ScenarioCategory.Breakdown, derive(insideBakeOvenDefs, {
      "Operating Time": { gen: opGen([0.3, 0.5]) },
      "Zone Temperature Deviation": { gen: zoneDevGen(30) },
      "Temperature": { gen: processTempGen(-20) },
      "Vibration Velocity": { gen: vibGen(3.5) },
      "Current": { gen: currentGen(1.45) },
      "Noise Level": { gen: noiseGen(8) },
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
      "Actual Production Speed": { range: [0, 52050, 0], gen: { fixed: 0 } },
      "Vibration Velocity": { range: [0, 20, 1.0], gen: { random: [0.5, 1.1] } },
      Current: { range: [0, 199, 72.0], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 88, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 88, 1], gen: ENERGY_GEN },
      Temperature: { range: [10, 150, 36], gen: { random: [AMBIENT - 4, AMBIENT + 1] } },
      "Noise Level": { range: [40, 115, 66], gen: { random: [62, 68] } },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = InsideBakeOven_CorrectiveMaintenanceIdentity;
  const PM = InsideBakeOven_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-098 .. CM-102) ---------------- */
  const corrective: Scenario[] = [
    // CM-098 Thermocouple calibration or replacement - oven off (cooled down)
    S(CM.ThermocoupleCalibrationOrReplacement, CORRECTIVE, stoppedDefs()),
    // CM-099 Oven chain tension adjustment - oven off, chain lubricated
    S(CM.OvenChainTensionAdjustment, CORRECTIVE, stoppedDefs(lubricated(88, 96))),
    // CM-100 Burner head cleaning and adjustment - oven off
    S(CM.BurnerHeadCleaningAndAdjustment, CORRECTIVE, stoppedDefs()),
    // CM-101 Flame sensor replacement and safety test - oven off
    S(CM.FlameSensorReplacementAndSafetyTest, CORRECTIVE, stoppedDefs()),
    // CM-102 Circulation fan motor replacement - short empty test run of the fan
    S(CM.CirculationFanMotorReplacement, CORRECTIVE, stoppedDefs(testRun([3, 8], 1))),
  ];

  /* ---------------- Preventive (PM-096 .. PM-100, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-096 Thermocouple inspection - oven off
    S(PM.ThermocoupleInspection, PREVENTIVE, stoppedDefs()),
    // PM-097 Oven chain tension and lubrication - oven off, chain lubricated
    S(PM.OvenChainTensionAndLubrication, PREVENTIVE, stoppedDefs(lubricated(88, 96))),
    // PM-098 Burner inspection - oven off
    S(PM.BurnerInspection, PREVENTIVE, stoppedDefs()),
    // PM-099 Flame sensor cleaning - oven off
    S(PM.FlameSensorCleaning, PREVENTIVE, stoppedDefs()),
    // PM-100 Circulation fan inspection - short empty test run
    S(PM.CirculationFanInspection, PREVENTIVE, stoppedDefs(testRun([2, 5], 1))),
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

const defaultSet = createInsideBakeOvenSet(60);

export const InsideBakeOven_Measurements       : Measurement[] = defaultSet.measurements;
export const InsideBakeOven_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const InsideBakeOven_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const InsideBakeOven_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const InsideBakeOven_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const InsideBakeOven_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const InsideBakeOven_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_InsideBakeOven_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_InsideBakeOven_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_InsideBakeOven_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_InsideBakeOvenCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_InsideBakeOvenPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: InsideBakeOven_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Total Production",
  "Actual Production Speed",
  "Conveyor Speed",
  "Natural Gas Consumption",
  "Zone Temperature Deviation",
];
