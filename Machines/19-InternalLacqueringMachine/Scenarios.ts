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
  InternalLacquering_OperatingModeIdentity,
  InternalLacquering_FailureIdentity,
  InternalLacquering_BreakdownIdentity,
  InternalLacquering_CorrectiveMaintenanceIdentity,
  InternalLacquering_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  InternalLacquering_PM_FREQUENCY,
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
/* Internal Spray Conveyor MUST be simulated before this machine (earlier in the      */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* that Machine object.                                                 */
/*                                                                     */
/* What it takes from the previous machine, and why:                    */
/*   Total Production -> what is offered to this machine (supply)       */
/*   Operating Time   -> over how long it arrives = the arrival pace    */

/* ================================================================== */

export const PREVIOUS_MACHINE = "InternalSprayConveyorData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });

/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Internal lacquering (spray): a 18.5 kW / 400 V drive turns the can on its mandrel while the spray gun applies lacquer. Lacquer is  */
/* sprayed at a set pressure: a spray gun flow follows the square root of the pressure (orifice flow),           */
/* so the coating weight follows sqrt(pressure) and the lacquer use follows the coating weight.                   */
/*   coating weight (g per can) = target x sqrt(real pressure / setpoint)                                       */
/*   lacquer (kg) = cans x coating weight / 1000 / transfer efficiency (the rest is overspray to the extraction)*/
/*   rejected = cans whose coating weight is outside the tolerance                                              */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- line interface ---- */
const NOMINAL_RATE = 34700; // can/h, nominal flow of the line at this machine
const CAPACITY_FACTOR = 1.12; // the machine can run this much faster than the nominal flow
const CAPACITY_RATE = NOMINAL_RATE * Math.min(CAPACITY_FACTOR, 1.05); // can/h, fastest it can go (just above the nominal line rate, so a full buffer can drain)
const RUN_ON_MINUTES = 0.3; // keeps running after the last can has arrived (empties itself)

/* ---- setup / changeover (both are part of the idle time) ---- */
const SETUP_MINUTES: [number, number] = [0.4, 1.2]; // adjustment, first-piece check
const CHANGEOVER_EVERY_H = 6; // a lot / format change about every so many production hours
const CHANGEOVER_MINUTES: [number, number] = [5, 10];

/* ---- main drive: 18.5 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 18.5; // kW, rated shaft power
const PF_RATED = 0.85;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.4; // running without product (share of rated torque)
const LOAD_RUN = 0.4; // extra load at the nominal rate
const RISE_RATED = 50; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.6; // mm/s, healthy machine at low speed
const VIB_PER_SHARE = 1.8; // mm/s added at the nominal rate (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 10; // dB(A) added at the nominal rate

/* ---- lacquer system (assumptions) ---- */
const P_SET = 6; // bar, lacquer / atomising pressure setpoint
const W_TARGET = 0.35; // g, target coating weight per can
const W_TOL = 0.12; // +/- relative tolerance on the coating weight
const TRANSFER_EFFICIENCY = 0.5; // share of the sprayed lacquer that lands on the can
const BASE_REJECT_RATE = 0.002; // 0.2 % of the cans are rejected in normal operation
const REJECT_PER_UNIT_W = 1.2; // extra reject share per 100 % of coating weight error beyond the tolerance
const MAX_QUALITY_RATE = 0.3;
const AIR_PER_UNIT = 0.0008; // m3 of compressed air per can (atomising air, mandrel)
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

// Setup time (minutes, taken from the idle time): adjustment and first-piece check while the machine is on.
// After a fault it also covers resets and restarts.
const setupGen = (range: [number, number] = SETUP_MINUTES): Gen => ({
  formula: {
    sources: ["Operating Time", "Idle Time"],
    fn: (v) => (v["Operating Time"] <= 0 ? 0 : Math.min(between(range[0], range[1]), 0.4 * v["Idle Time"])),
  },
});

// Changeover (minutes, taken from the idle time): a lot / format change happens now and then (random event),
// it can never take more than the idle time that is left.
const CHANGEOVER_GEN: Gen = {
  formula: {
    sources: ["Operating Time", "Idle Time", "Setup Time"],
    fn: (v, m) => {
      if (v["Operating Time"] <= 0) return 0;
      const chance = 1 - Math.exp(-m / (60 * CHANGEOVER_EVERY_H));
      if (Math.random() >= chance) return 0;
      const room = Math.max(0, v["Idle Time"] - v["Setup Time"] - 0.5);
      return Math.min(between(CHANGEOVER_MINUTES[0], CHANGEOVER_MINUTES[1]), room);
    },
  },
};

// A pressure sensor that reads (1 + bias) x the real pressure. The controller regulates the READING,
// so the real pressure is reading / (1 + bias). bias = 0 is a healthy sensor.
const truePressure = (reported: number, sensorBias: number) => reported / (1 + sensorBias);

// Lacquer pressure (bar). `sag` = share of the setpoint it cannot hold (clogged filter / worn pump); `wander` = ripple
const pressureGen = (sag: [number, number] = [0, 0], wander = 0.05): Gen => ({
  formula: {
    sources: ["Operating Time"],
    fn: (v) => (v["Operating Time"] > 0.01 ? P_SET * (1 - between(sag[0], sag[1])) + between(-wander, wander) : 0),
    noise: true,
  },
});

// Coating weight (g/can) = target x sqrt(real pressure / setpoint). `mult` = nozzle wear / clogging effect
const weightGen = (mult = 1, sensorBias = 0): Gen => ({
  formula: {
    sources: ["Pressure", "Operating Time"],
    fn: (v) =>
      v["Operating Time"] <= 0.01
        ? 0
        : W_TARGET * Math.sqrt(Math.max(0, truePressure(v["Pressure"], sensorBias)) / P_SET) * mult * (1 + between(-0.01, 0.01)),
    noise: true,
  },
});

// Rejected cans (random events): base rate + cans whose coating weight is outside the tolerance
const rejGen = (extraRate = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Coating Weight"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) => {
      const n = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply);
      if (n <= 0) return 0;
      const error = Math.abs(v["Coating Weight"] / W_TARGET - 1);
      const rate = Math.min(MAX_QUALITY_RATE, BASE_REJECT_RATE + extraRate + REJECT_PER_UNIT_W * Math.max(0, error - W_TOL));
      return Math.min(Math.round(n), countOf(n * rate));
    },
  },
});

// Lacquer (kg) = cans x coating weight / transfer efficiency. `leak` = extra lacquer lost (leaks, pump bypass)
const lacquerGen = (leak = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Coating Weight"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      jitter(
        ((processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply) * v["Coating Weight"]) / 1000 / TRANSFER_EFFICIENCY) *
          (1 + leak),
        0.03
      ),
  },
});

// Output = what was processed minus the rejected ones -> never more than the previous machine delivered
const PRODUCTION_GEN: Gen = {
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Rejected Production"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      Math.max(0, Math.round(processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply)) - v["Rejected Production"]),
  },
};

// Compressed air (m3): per can, `leak` = extra share lost through leaks / stuck valves
const airGen = (leak = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      jitter(processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply) * AIR_PER_UNIT * (1 + leak), 0.04),
  },
});

// Gross output (can) = what the machine passed on + what it rejected, before the rejects are taken out:
//   Gross Production = Total Production (accepted) + Rejected Production
const GROSS_GEN: Gen = {
  formula: {
    sources: ["Total Production", "Rejected Production"],
    fn: (v) => Math.round(v["Total Production"] + v["Rejected Production"]),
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

export const internalLacqueringDefs: Def[] = [
  { name: "Actual Production Speed", unit: "can/h", realism: [60, 400], range: [0, 52050, 34353], gen: speedGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },
  { name: "Setup Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 0.8], gen: setupGen() },
  { name: "Changeover Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 1], gen: CHANGEOVER_GEN },
  { name: "Pressure", unit: "bar", realism: [0.02, 0.1], range: [0, 12, 6], gen: pressureGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 68, 29.1], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 30, 15.8], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 30, 15.8], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 150, 55], gen: tempGen() },
  { name: "Coating Weight", unit: "g", realism: [0.001, 0.004], range: [0, 2, 0.35], gen: weightGen() },
  { name: "Rejected Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 12000, 90], gen: rejGen() },
  { name: "Total Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 60000, 34700], gen: PRODUCTION_GEN },
  { name: "Lacquer Consumption", unit: "kg", amount: true, realism: [0, 0], range: [0, 60, 24.3], gen: lacquerGen() },
  { name: "Compressed Air Consumption", unit: "m³", amount: true, realism: [0, 0], range: [0, 200, 27.8], gen: airGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
  { name: "Gross Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 80000, 36000], gen: GROSS_GEN },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createInternalLacqueringSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    internalLacqueringDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-37 / OPM-38) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      internalLacqueringDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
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
    S(InternalLacquering_OperatingModeIdentity.ON, ScenarioCategory.Normal, internalLacqueringDefs),
    S(InternalLacquering_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-093 .. F-095) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-093 Spray Gun Clogging
    // clogged spray gun: less lacquer comes out (coating weight low), uneven film, more rejects
    S(InternalLacquering_FailureIdentity.SprayGunClogging, ScenarioCategory.Failure, derive(internalLacqueringDefs, {
      "Operating Time": { gen: opGen([0.93, 0.98]) },
      "Coating Weight": { gen: weightGen(0.85) },
      "Rejected Production": { gen: rejGen(0.01) },
    })),

    // F-094 Filter Clogging
    // clogged lacquer filter: pressure at the gun falls, so the coating weight falls with sqrt(pressure), pump works harder
    S(InternalLacquering_FailureIdentity.FilterClogging, ScenarioCategory.Failure, derive(internalLacqueringDefs, {
      "Operating Time": { gen: opGen([0.95, 0.99]) },
      "Pressure": { gen: pressureGen([0.1, 0.2], 0.08) },
      "Current": { gen: currentGen(1.06) },
      "Rejected Production": { gen: rejGen(0.004) },
    })),

    // F-095 Pressure Sensor Drift
    // pressure sensor drift: reads 10 % LOW, so the controller pushes 10 % too hard - the real pressure is above the setpoint, the coating is too heavy (more lacquer used, more rejects)
    S(InternalLacquering_FailureIdentity.PressureSensorDrift, ScenarioCategory.Failure, derive(internalLacqueringDefs, {
      "Operating Time": { gen: opGen([0.97, 0.995]) },
      "Pressure": { gen: pressureGen([0, 0], 0.15) },
      "Coating Weight": { gen: weightGen(1, -0.1) },
      "Rejected Production": { gen: rejGen(0.002) },
    })),
  ];

  /* ---------------- Breakdowns (F-096 .. F-097) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-096 Lacquer Pump Failure
    // lacquer pump failure: pressure cannot be held, very light coating, repeated trips, hot pump motor
    S(InternalLacquering_BreakdownIdentity.LacquerPumpFailure, ScenarioCategory.Breakdown, derive(internalLacqueringDefs, {
      "Operating Time": { gen: opGen([0.3, 0.5]) },
      "Pressure": { gen: pressureGen([0.35, 0.55], 0.15) },
      "Current": { gen: currentGen(1.4) },
      "Temperature": { gen: tempGen(25) },
      "Vibration Velocity": { gen: vibGen(2.5) },
      "Noise Level": { gen: noiseGen(7) },
      "Rejected Production": { gen: rejGen(0.06) },
      "Lubrication Level": { gen: lubeGen(40, 60) },
    })),

    // F-097 Extraction Fan Motor Failure
    // extraction fan motor failure: lacquer mist is not removed, safety interlock stops the machine most of the time, overspray wastes lacquer
    S(InternalLacquering_BreakdownIdentity.ExtractionFanMotorFailure, ScenarioCategory.Breakdown, derive(internalLacqueringDefs, {
      "Operating Time": { gen: opGen([0.2, 0.4]) },
      "Setup Time": { gen: setupGen([3, 8]) },
      "Lacquer Consumption": { gen: lacquerGen(0.12) },
      "Rejected Production": { gen: rejGen(0.015) },
      "Noise Level": { gen: noiseGen(4) },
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
      Current: { range: [0, 68, 21.2], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 30, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 30, 1], gen: ENERGY_GEN },
      Temperature: { range: [10, 150, 36], gen: tempGen() },
      "Noise Level": { range: [40, 115, 66], gen: { random: [62, 68] } },
      Pressure: { range: [0, 12, 2], gen: { random: [P_SET * 0.3, P_SET * 0.6] } },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = InternalLacquering_CorrectiveMaintenanceIdentity;
  const PM = InternalLacquering_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-093 .. CM-097) ---------------- */
  const corrective: Scenario[] = [
    // CM-093 Spray gun cleaning and replacement - machine off
    S(CM.SprayGunCleaningAndReplacement, CORRECTIVE, stoppedDefs()),
    // CM-094 Lacquer filter replacement - machine off
    S(CM.LacquerFilterReplacement, CORRECTIVE, stoppedDefs()),
    // CM-095 Pressure sensor cleaning and calibration - machine off
    S(CM.PressureSensorCleaningAndCalibration, CORRECTIVE, stoppedDefs()),
    // CM-096 Lacquer pump overhaul - machine off, pump oil changed
    S(CM.LacquerPumpOverhaul, CORRECTIVE, stoppedDefs(lubricated(90, 97))),
    // CM-097 Extraction fan motor replacement - short empty test run
    S(CM.ExtractionFanMotorReplacement, CORRECTIVE, stoppedDefs(testRun([3, 7], 1))),
  ];

  /* ---------------- Preventive (PM-091 .. PM-095, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-091 Spray gun inspection - machine off
    S(PM.SprayGunInspection, PREVENTIVE, stoppedDefs()),
    // PM-092 Lacquer filter inspection - machine off
    S(PM.LacquerFilterInspection, PREVENTIVE, stoppedDefs()),
    // PM-093 Pressure sensor inspection - machine off
    S(PM.PressureSensorInspection, PREVENTIVE, stoppedDefs()),
    // PM-094 Lacquer pump inspection - machine off, oil topped up
    S(PM.LacquerPumpInspection, PREVENTIVE, stoppedDefs(lubricated(88, 96))),
    // PM-095 Extraction fan inspection - short empty test run
    S(PM.ExtractionFanInspection, PREVENTIVE, stoppedDefs(testRun([2, 5], 1))),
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

const defaultSet = createInternalLacqueringSet(60);

export const InternalLacquering_Measurements       : Measurement[] = defaultSet.measurements;
export const InternalLacquering_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const InternalLacquering_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const InternalLacquering_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const InternalLacquering_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const InternalLacquering_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const InternalLacquering_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_InternalLacquering_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_InternalLacquering_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_InternalLacquering_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_InternalLacqueringCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_InternalLacqueringPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: InternalLacquering_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Rejected Production",
  "Actual Production Speed",
  "Setup Time",
  "Changeover Time",
  "Pressure",
  "Compressed Air Consumption",
  "Lacquer Consumption",
  "Coating Weight",
  "Gross Production",
];
