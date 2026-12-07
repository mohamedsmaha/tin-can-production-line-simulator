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
  Trimming_OperatingModeIdentity,
  Trimming_FailureIdentity,
  Trimming_BreakdownIdentity,
  Trimming_CorrectiveMaintenanceIdentity,
  Trimming_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  Trimming_PM_FREQUENCY,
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
/* Body Transfer Conveyor MUST be simulated before this machine (earlier in the      */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* that Machine object.                                                 */
/*                                                                     */
/* What it takes from the previous machine, and why:                    */
/*   Total Production -> what is offered to this machine (supply)       */
/*   Operating Time   -> over how long it arrives = the arrival pace    */
/*   Dimensional Deviation of the BodyMaker (two machines back) -> part of it stays in the trimmed can */
/* ================================================================== */

export const PREVIOUS_MACHINE = "BodyTransferConveyorData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });

const UP_BODYMAKER = (measurement: string) => ({ machine: "BodyMakerData", measurement }); // two machines back
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Trimmer (cut-edge): a 30 kW / 400 V motor spins the can on a chuck while a knife cuts the uneven top edge   */
/* (earing) so every can has the same height. The cut ring is the scrap that goes to the scrap conveyor.          */
/*   trim height deviation = repeatability + vibration + the body's own deviation (body maker) + knife wear      */
/*   rejected = base rate + share outside tolerance                                                             */
/*   scrap (kg) = cans x trimmed ring mass + rejected cans x can mass                                           */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- line interface ---- */
const NOMINAL_RATE = 34700; // can/h, nominal flow of the line at this machine
const CAPACITY_FACTOR = 1.12; // the machine can run this much faster than the nominal flow
const CAPACITY_RATE = NOMINAL_RATE * Math.min(CAPACITY_FACTOR, 1.05); // can/h, fastest it can go (just above the nominal line rate, so a full buffer can drain)
const RUN_ON_MINUTES = 0.2; // keeps running after the last can has arrived (empties itself)

/* ---- setup / changeover (both are part of the idle time) ---- */
const SETUP_MINUTES: [number, number] = [0.4, 1.2]; // adjustment, first-piece check
const CHANGEOVER_EVERY_H = 8; // a lot / format change about every so many production hours
const CHANGEOVER_MINUTES: [number, number] = [4, 9];

/* ---- main drive: 30 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 30; // kW, rated shaft power
const PF_RATED = 0.86;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.3; // running without product (share of rated torque)
const LOAD_RUN = 0.5; // extra load at the nominal rate
const RISE_RATED = 55; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.6; // mm/s, healthy machine at low speed
const VIB_PER_SHARE = 2.0; // mm/s added at the nominal rate (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 12; // dB(A) added at the nominal rate

/* ---- tooling / product (assumptions) ---- */
const DD_BASE = 0.05; // mm, spindle / knife repeatability
const DD_TOL = 0.15; // mm, above this the can height is out of tolerance
const DD_PER_VIB = 0.012; // mm per mm/s of vibration
const DD_UPSTREAM = 0.6; // share of the body maker's deviation that is still there after trimming
const BASE_REJECT_RATE = 0.003; // 0.3 % of the cans are rejected in normal operation
const REJECT_PER_MM_DEV = 0.7; // extra reject share per mm of deviation above tolerance
const MAX_QUALITY_RATE = 0.3; // the tolerance related reject share never goes above 30 %
const TRIM_RING_KG = 0.0035; // kg of aluminium cut off every can (earing, ~3.5 g)
const CAN_MASS = 0.0675; // kg per trimmed can (body 71 g minus the trimmed ring)
const AIR_PER_UNIT = 0.0008; // m3 of compressed air per can (chuck clamp, blow-off of the scrap ring)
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

// Trim height deviation (mm): repeatability + vibration + the body's own deviation. `extra` = knife / chuck fault
const ddGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Vibration Velocity", "Actual Production Speed", "Operating Time"],
    externals: { bodyDev: UP_BODYMAKER("Dimensional Deviation") },
    fn: (v, _m, e) =>
      v["Operating Time"] <= 0.01 || v["Actual Production Speed"] <= 0
        ? 0
        : DD_BASE + DD_PER_VIB * v["Vibration Velocity"] + DD_UPSTREAM * e.bodyDev + extra,
    noise: true,
  },
});

// Rejected cans (random events): base rate + cans out of height tolerance. `extraRate` = share added by the fault
const rejGen = (extraRate = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Dimensional Deviation"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) => {
      const n = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply);
      if (n <= 0) return 0;
      const rate = Math.min(
        MAX_QUALITY_RATE,
        BASE_REJECT_RATE + extraRate + REJECT_PER_MM_DEV * Math.max(0, v["Dimensional Deviation"] - DD_TOL)
      );
      return Math.min(Math.round(n), countOf(n * rate));
    },
  },
});

// Scrap (kg): the trimmed ring of every can + the mass of the rejected cans.
// This is what the scrap conveyor receives.
const SCRAP_GEN: Gen = {
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Rejected Production"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      jitter(
        processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply) * TRIM_RING_KG +
          v["Rejected Production"] * CAN_MASS,
        0.04
      ),
  },
};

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

export const trimmingDefs: Def[] = [
  { name: "Actual Production Speed", unit: "can/h", realism: [60, 400], range: [0, 52050, 34353], gen: speedGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },
  { name: "Setup Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 0.8], gen: setupGen() },
  { name: "Changeover Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 1], gen: CHANGEOVER_GEN },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 109, 46.4], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 48, 25.6], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 48, 25.6], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 150, 55], gen: tempGen() },
  { name: "Dimensional Deviation", unit: "mm", realism: [0.002, 0.008], range: [0, 1, 0.07], gen: ddGen() },
  { name: "Rejected Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 12000, 150], gen: rejGen() },
  { name: "Total Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 60000, 34700], gen: PRODUCTION_GEN },
  { name: "Scrap Quantity", unit: "kg", amount: true, realism: [0, 0], range: [0, 900, 155], gen: SCRAP_GEN },
  { name: "Compressed Air Consumption", unit: "m³", amount: true, realism: [0, 0], range: [0, 200, 33], gen: airGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
  { name: "Gross Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 80000, 36000], gen: GROSS_GEN },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createTrimmingSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    trimmingDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-13 / OPM-14) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      trimmingDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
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
    S(Trimming_OperatingModeIdentity.ON, ScenarioCategory.Normal, trimmingDefs),
    S(Trimming_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-033 .. F-035) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-033 Dull Trimming Knife
    // dull trimming knife: ragged cut and uneven height (more deviation, more rejects), more cutting force (current, heat)
    S(Trimming_FailureIdentity.DullTrimmingKnife, ScenarioCategory.Failure, derive(trimmingDefs, {
      "Operating Time": { gen: opGen([0.95, 0.99]) },
      "Dimensional Deviation": { gen: ddGen(0.06) },
      "Rejected Production": { gen: rejGen(0.015) },
      "Current": { gen: currentGen(1.15) },
      "Temperature": { gen: tempGen(4) },
      "Noise Level": { gen: noiseGen(2) },
    })),

    // F-034 Chuck Pad Wear
    // worn chuck pad: the can slips and wobbles on the chuck, more vibration and height deviation, more rejects
    S(Trimming_FailureIdentity.ChuckPadWear, ScenarioCategory.Failure, derive(trimmingDefs, {
      "Operating Time": { gen: opGen([0.95, 0.99]) },
      "Vibration Velocity": { gen: vibGen(1) },
      "Dimensional Deviation": { gen: ddGen(0.05) },
      "Rejected Production": { gen: rejGen(0.012) },
      "Noise Level": { gen: noiseGen(3) },
    })),

    // F-035 Scrap Removal Clogging
    // clogged scrap channel: the cut rings pile up and block the exit, the machine stops often to clear it (much less running time)
    S(Trimming_FailureIdentity.ScrapRemovalClogging, ScenarioCategory.Failure, derive(trimmingDefs, {
      "Operating Time": { gen: opGen([0.8, 0.9]) },
      "Setup Time": { gen: setupGen([2, 5]) },
      "Rejected Production": { gen: rejGen(0.004) },
    })),
  ];

  /* ---------------- Breakdowns (F-036 .. F-037) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-036 Spindle Bearing Failure
    // spindle bearing failure: very high vibration and heat, loud, the machine is stopped by protection most of the time, cans out of tolerance
    S(Trimming_BreakdownIdentity.SpindleBearingFailure, ScenarioCategory.Breakdown, derive(trimmingDefs, {
      "Actual Production Speed": { gen: speedGen([0.7, 0.9]) },
      "Operating Time": { gen: opGen([0.25, 0.45]) },
      "Vibration Velocity": { gen: vibGen(5) },
      "Current": { gen: currentGen(1.35) },
      "Temperature": { gen: tempGen(32) },
      "Noise Level": { gen: noiseGen(11) },
      "Dimensional Deviation": { gen: ddGen(0.1) },
      "Rejected Production": { gen: rejGen(0.05) },
      "Lubrication Level": { gen: lubeGen(25, 45) },
    })),

    // F-037 Pneumatic Cylinder Failure
    // pneumatic cylinder failure: the chuck / pusher does not clamp reliably, many stops, compressed air leaks away
    S(Trimming_BreakdownIdentity.PneumaticCylinderFailure, ScenarioCategory.Breakdown, derive(trimmingDefs, {
      "Operating Time": { gen: opGen([0.3, 0.5]) },
      "Setup Time": { gen: setupGen([3, 8]) },
      "Compressed Air Consumption": { gen: airGen(0.8) },
      "Rejected Production": { gen: rejGen(0.03) },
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
      Current: { range: [0, 109, 31.0], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 48, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 48, 1], gen: ENERGY_GEN },
      Temperature: { range: [10, 150, 36], gen: tempGen() },
      "Noise Level": { range: [40, 115, 66], gen: { random: [62, 68] } },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = Trimming_CorrectiveMaintenanceIdentity;
  const PM = Trimming_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-033 .. CM-037) ---------------- */
  const corrective: Scenario[] = [
    // CM-033 Trimming knife replacement and clearance adjustment - machine off
    S(CM.TrimmingKnifeReplacementAndClearanceAdjustment, CORRECTIVE, stoppedDefs()),
    // CM-034 Chuck pad inspection and replacement - machine off
    S(CM.ChuckPadInspectionAndReplacement, CORRECTIVE, stoppedDefs()),
    // CM-035 Scrap channel cleaning - machine off
    S(CM.ScrapChannelCleaning, CORRECTIVE, stoppedDefs()),
    // CM-036 Spindle bearing replacement - machine off, bearings greased
    S(CM.SpindleBearingReplacement, CORRECTIVE, stoppedDefs(lubricated(90, 97))),
    // CM-037 Pneumatic cylinder replacement - machine off
    S(CM.PneumaticCylinderReplacement, CORRECTIVE, stoppedDefs()),
  ];

  /* ---------------- Preventive (PM-031 .. PM-035, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-031 Trimming knife inspection - machine off
    S(PM.TrimmingKnifeInspection, PREVENTIVE, stoppedDefs()),
    // PM-032 Chuck pad inspection - machine off
    S(PM.ChuckPadInspection, PREVENTIVE, stoppedDefs()),
    // PM-033 Scrap channel cleaning - machine off
    S(PM.ScrapChannelCleaning, PREVENTIVE, stoppedDefs()),
    // PM-034 Spindle bearing inspection - machine off, bearings greased
    S(PM.SpindleBearingInspection, PREVENTIVE, stoppedDefs(lubricated(90, 97))),
    // PM-035 Pneumatic cylinder inspection - machine off
    S(PM.PneumaticCylinderInspection, PREVENTIVE, stoppedDefs()),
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

const defaultSet = createTrimmingSet(60);

export const Trimming_Measurements       : Measurement[] = defaultSet.measurements;
export const Trimming_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const Trimming_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const Trimming_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const Trimming_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const Trimming_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const Trimming_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_Trimming_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_Trimming_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_Trimming_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_TrimmingCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_TrimmingPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: Trimming_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Scrap Quantity",
  "Compressed Air Consumption",
  "Dimensional Deviation",
  "Gross Production",
];
