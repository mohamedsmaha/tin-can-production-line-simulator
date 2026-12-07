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
  CanInspection_OperatingModeIdentity,
  CanInspection_FailureIdentity,
  CanInspection_BreakdownIdentity,
  CanInspection_CorrectiveMaintenanceIdentity,
  CanInspection_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  CanInspection_PM_FREQUENCY,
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
/* Necker Discharge Conveyor MUST be simulated before this machine (earlier in the      */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* that Machine object.                                                 */
/*                                                                     */
/* What it takes from the previous machine, and why:                    */
/*   Total Production -> what is offered to this machine (supply)       */
/*   Operating Time   -> over how long it arrives = the arrival pace    */
/*   Defect Quantity / Total Production / Dimensional Deviation of the Necker and Thickness of the Body Maker -> what the camera finds */
/* ================================================================== */

export const PREVIOUS_MACHINE = "NeckerDischargeConveyorData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });

const UP_NECKER = (measurement: string) => ({ machine: "NeckerFlangerData", measurement }); // a few machines back
const UP_BODYMAKER = (measurement: string) => ({ machine: "BodyMakerData", measurement });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Can inspection machine: a 11 kW / 400 V drive moves the cans past cameras (neck, wall, base, flange). A reject   */
/* valve blows bad cans out. What it finds depends on what the earlier machines made:                                */
/*   true defects = escape rate + share of the necker's defect rate + dimensions out of tolerance                    */
/*   detected = true defects x detection probability (dirty lens / weak LED lower it)                                 */
/*   false rejects = good cans rejected by mistake;  some of them are re-tested and accepted (rework)               */
/*   rejected = detected + false rejects - reworked  (these go to the reject conveyor)                              */
/*   good output = cans inspected - rejected  (this is what goes on to the accumulation conveyor)                   */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- line interface ---- */
const NOMINAL_RATE = 34700; // can/h, nominal flow of the line at this machine
const CAPACITY_FACTOR = 1.12; // the machine can run this much faster than the nominal flow
const CAPACITY_RATE = NOMINAL_RATE * Math.min(CAPACITY_FACTOR, 1.05); // can/h, fastest it can go (just above the nominal line rate, so a full buffer can drain)
const RUN_ON_MINUTES = 0.2; // keeps running after the last can has arrived (empties itself)

/* ---- main drive: 11 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 11; // kW, rated shaft power
const PF_RATED = 0.84;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.35; // running without product (share of rated torque)
const LOAD_RUN = 0.4; // extra load at the nominal rate
const RISE_RATED = 50; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.4; // mm/s, healthy machine at low speed
const VIB_PER_SHARE = 1.2; // mm/s added at the nominal rate (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 8; // dB(A) added at the nominal rate

/* ---- inspection (assumptions) ---- */
const DETECT_PROB = 0.985; // share of the real defects the vision system finds
const ESCAPE_RATE = 0.002; // 0.2 % of the cans have a defect that came from the earlier machines in normal operation
const NECKER_CARRY = 0.3; // share of the necker's defect rate that is still present in the cans that reach the camera
const DD_TOL = 0.12; // mm, neck dimension deviation above which the can is out of tolerance
const DEFECT_PER_MM_DEV = 0.8; // extra defect share per mm of deviation above tolerance
const MAX_QUALITY_RATE = 0.3;
const FALSE_REJECT_RATE = 0.001; // 0.1 % of the good cans are rejected by mistake
const RETEST_SHARE: [number, number] = [0.5, 0.8]; // share of the false rejects that pass a second look
const MEASURE_NOISE = 0.003; // mm, camera measurement noise
const AIR_PER_UNIT = 0.0002; // m3 of compressed air per can inspected (cleaning blow-off)
const AIR_PER_REJECT = 0.003; // m3 of compressed air per reject-valve shot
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

// Neck dimension deviation (mm) as MEASURED by the camera = the deviation made by the necker + measurement noise
const devGen = (noise = MEASURE_NOISE): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    externals: { neckDev: UP_NECKER("Dimensional Deviation") },
    fn: (v, _m, e) =>
      v["Operating Time"] <= 0.01 || v["Actual Production Speed"] <= 0 ? 0 : Math.max(0, e.neckDev + between(-noise, noise)),
    noise: true,
  },
});

// Wall thickness (mm) as measured = the thickness made by the body maker + measurement noise
const thkGen = (noise = 0.001): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    externals: { bodyThk: UP_BODYMAKER("Thickness") },
    fn: (v, _m, e) =>
      v["Operating Time"] <= 0.01 || v["Actual Production Speed"] <= 0 ? 0 : Math.max(0, e.bodyThk + between(-noise, noise)),
    noise: true,
  },
});

// Defects found (random events): real defects x detection probability.
// `extraRate` = share of defective cans added by the fault, `detect` = detection probability.
const defectGen = (extraRate = 0, detect = DETECT_PROB): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Dimensional Deviation"],
    externals: {
      supply: fed("Total Production"),
      neckDefects: UP_NECKER("Defect Quantity"),
      neckTotal: UP_NECKER("Total Production"),
    },
    fn: (v, _m, e) => {
      const n = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply);
      if (n <= 0) return 0;
      const neckRate = e.neckDefects / Math.max(e.neckTotal + e.neckDefects, 1); // defect rate seen at the necker
      const rate = Math.min(
        MAX_QUALITY_RATE,
        ESCAPE_RATE + extraRate + NECKER_CARRY * neckRate + DEFECT_PER_MM_DEV * Math.max(0, v["Dimensional Deviation"] - DD_TOL)
      );
      return Math.min(Math.round(n), countOf(n * rate * detect));
    },
  },
});

// Good cans rejected by mistake (random events). `extraRate` = share added by the fault (dirty lens, bad lighting, encoder error)
const falseRejGen = (extraRate = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) => {
      const n = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply);
      return n <= 0 ? 0 : countOf(n * (FALSE_REJECT_RATE + extraRate));
    },
  },
});

// Rework: false rejects that pass a second inspection and go back into the good flow
const reworkGen = (share: [number, number] = RETEST_SHARE): Gen => ({
  formula: {
    sources: ["False Reject Quantity"],
    fn: (v) => Math.round(v["False Reject Quantity"] * between(share[0], share[1])),
  },
});

// Rejected = defects found + false rejects - those accepted after the re-test
const REJECTED_GEN: Gen = {
  formula: {
    sources: ["Defect Quantity", "False Reject Quantity", "Rework Quantity"],
    fn: (v) => Math.max(0, v["Defect Quantity"] + v["False Reject Quantity"] - v["Rework Quantity"]),
  },
};

// Good output = cans inspected - rejected
const PRODUCTION_GEN: Gen = {
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Rejected Production"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      Math.max(0, Math.round(processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply)) - v["Rejected Production"]),
  },
};

// Compressed air (m3): cleaning blow-off per can + one valve shot per reject. `leak` = leaking / stuck valve
const airGen = (leak = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Rejected Production"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      jitter(
        (processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply) * AIR_PER_UNIT +
          v["Rejected Production"] * AIR_PER_REJECT) *
          (1 + leak),
        0.04
      ),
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

export const canInspectionDefs: Def[] = [
  { name: "Actual Production Speed", unit: "can/h", realism: [60, 400], range: [0, 52050, 34353], gen: speedGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 41, 16.9], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 18, 8.8], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 18, 8.8], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 150, 55], gen: tempGen() },
  { name: "Dimensional Deviation", unit: "mm", realism: [0.002, 0.008], range: [0, 1, 0.07], gen: devGen() },
  { name: "Thickness", unit: "mm", realism: [0.0005, 0.002], range: [0, 0.3, 0.105], gen: thkGen() },
  { name: "Defect Quantity", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 12000, 80], gen: defectGen() },
  { name: "False Reject Quantity", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 3000, 40], gen: falseRejGen() },
  { name: "Rework Quantity", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 3000, 28], gen: reworkGen() },
  { name: "Rejected Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 12000, 92], gen: REJECTED_GEN },
  { name: "Total Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 60000, 34700], gen: PRODUCTION_GEN },
  { name: "Compressed Air Consumption", unit: "m³", amount: true, realism: [0, 0], range: [0, 100, 11], gen: airGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
  { name: "Gross Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 80000, 36000], gen: GROSS_GEN },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createCanInspectionSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    canInspectionDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-49 / OPM-50) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      canInspectionDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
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
    S(CanInspection_OperatingModeIdentity.ON, ScenarioCategory.Normal, canInspectionDefs),
    S(CanInspection_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-123 .. F-125) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-123 Lens Contamination
    // dirty camera lens: the image is blurred, real defects are missed more often (detection falls) and good cans are rejected by mistake
    S(CanInspection_FailureIdentity.LensContamination, ScenarioCategory.Failure, derive(canInspectionDefs, {
      "Operating Time": { gen: opGen([0.97, 0.995]) },
      "Defect Quantity": { gen: defectGen(0, 0.88) },
      "False Reject Quantity": { gen: falseRejGen(0.004) },
    })),

    // F-124 LED Light Degradation
    // LED lighting degradation: weak lighting, defects are missed and shadows look like defects
    S(CanInspection_FailureIdentity.LEDLightDegradation, ScenarioCategory.Failure, derive(canInspectionDefs, {
      "Operating Time": { gen: opGen([0.97, 0.995]) },
      "Defect Quantity": { gen: defectGen(0, 0.9) },
      "False Reject Quantity": { gen: falseRejGen(0.006) },
    })),

    // F-125 Encoder Signal Error
    // encoder signal error: the camera trigger does not match the can position, many wrong images (false rejects), nuisance stops
    S(CanInspection_FailureIdentity.EncoderSignalError, ScenarioCategory.Failure, derive(canInspectionDefs, {
      "Operating Time": { gen: opGen([0.88, 0.95]) },
      "False Reject Quantity": { gen: falseRejGen(0.012) },
      "Defect Quantity": { gen: defectGen(0, 0.93) },
    })),
  ];

  /* ---------------- Breakdowns (F-126 .. F-127) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-126 Reject Valve Failure
    // reject valve failure: the valve does not always blow the bad can out, repeated stops, compressed air escapes
    S(CanInspection_BreakdownIdentity.RejectValveFailure, ScenarioCategory.Breakdown, derive(canInspectionDefs, {
      "Operating Time": { gen: opGen([0.3, 0.5]) },
      "Compressed Air Consumption": { gen: airGen(0.8) },
      "False Reject Quantity": { gen: falseRejGen(0.003) },
      "Noise Level": { gen: noiseGen(5) },
    })),

    // F-127 Vision Controller Fault
    // vision controller fault: the system restarts again and again, almost no good inspection time, random decisions
    S(CanInspection_BreakdownIdentity.VisionControllerFault, ScenarioCategory.Breakdown, derive(canInspectionDefs, {
      "Operating Time": { gen: opGen([0.15, 0.35]) },
      "False Reject Quantity": { gen: falseRejGen(0.02) },
      "Defect Quantity": { gen: defectGen(0, 0.7) },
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
      Current: { range: [0, 41, 12.5], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 18, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 18, 1], gen: ENERGY_GEN },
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
  const CM = CanInspection_CorrectiveMaintenanceIdentity;
  const PM = CanInspection_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-123 .. CM-127) ---------------- */
  const corrective: Scenario[] = [
    // CM-123 Camera lens cleaning - machine off
    S(CM.CameraLensCleaning, CORRECTIVE, stoppedDefs()),
    // CM-124 LED lighting unit replacement - machine off
    S(CM.LEDLightingUnitReplacement, CORRECTIVE, stoppedDefs()),
    // CM-125 Encoder cleaning and calibration - machine off
    S(CM.EncoderCleaningAndCalibration, CORRECTIVE, stoppedDefs()),
    // CM-126 Reject valve replacement and test - short empty test run
    S(CM.RejectValveReplacementAndTest, CORRECTIVE, stoppedDefs(testRun([2, 5], 1))),
    // CM-127 Controller power supply replacement - machine off
    S(CM.ControllerPowerSupplyReplacement, CORRECTIVE, stoppedDefs()),
  ];

  /* ---------------- Preventive (PM-121 .. PM-125, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-121 Camera lens cleaning - machine off
    S(PM.CameraLensCleaning, PREVENTIVE, stoppedDefs()),
    // PM-122 LED lighting inspection - machine off
    S(PM.LEDLightingInspection, PREVENTIVE, stoppedDefs()),
    // PM-123 Encoder inspection - machine off
    S(PM.EncoderInspection, PREVENTIVE, stoppedDefs()),
    // PM-124 Reject valve test - short empty test run
    S(PM.RejectValveTest, PREVENTIVE, stoppedDefs(testRun([2, 4], 1))),
    // PM-125 Safety guard inspection - machine off
    S(PM.SafetyGuardInspection, PREVENTIVE, stoppedDefs()),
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

const defaultSet = createCanInspectionSet(60);

export const CanInspection_Measurements       : Measurement[] = defaultSet.measurements;
export const CanInspection_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const CanInspection_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const CanInspection_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const CanInspection_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const CanInspection_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const CanInspection_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_CanInspection_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_CanInspection_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_CanInspection_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_CanInspectionCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_CanInspectionPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: CanInspection_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Defect Quantity",
  "Dimensional Deviation",
  "Thickness",
  "Rework Quantity",
  "Compressed Air Consumption",
  "False Reject Quantity",
  "Gross Production",
];
