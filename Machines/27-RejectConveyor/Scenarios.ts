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
  RejectConveyor_OperatingModeIdentity,
  RejectConveyor_FailureIdentity,
  RejectConveyor_BreakdownIdentity,
  RejectConveyor_CorrectiveMaintenanceIdentity,
  RejectConveyor_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  RejectConveyor_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;
/* ================================================================== */
/* Previous machine - what this conveyor depends on                    */
/*                                                                     */
/* Can Inspection Machine MUST be simulated before this conveyor (earlier in the     */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* that Machine object.                                                 */
/*                                                                     */
/* What the conveyor takes from it, and why:                            */
/*   Rejected Production -> what is offered to the belt (supply)                   */
/*   Operating Time -> over how long it arrives = the arrival pace      */
/* ================================================================== */

export const PREVIOUS_MACHINE = "CanInspectionData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Belt conveyor that carries the cans from Can Inspection Machine to the reject bin.                                                               */
/* A 1.5 kW / 400 V induction motor drives the belt through a gearbox.  */
/*   arrival pace (can/h) = supply / running hours of the previous machine */
/*   fixed-speed belt: it always runs at the same speed while there is material (no pitch) */
/*   belt speed = roller rpm x roller circumference x (1 - slip)        */
/*   capacity (can/h) = nominal capacity x belt speed / nominal belt speed */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- mechanics (assumptions, see the report) ---- */
const NOMINAL_RATE = 700; // can/h, nominal flow of the line at this point
const CAPACITY_FACTOR = 5; // the belt can carry this much more than the nominal flow
const FIXED_BELT_SPEED = 20; // m/min, fixed belt speed (assumption)
const ROLLER_DIAMETER = 0.16; // m, drive roller
const NOMINAL_BELT_SPEED = FIXED_BELT_SPEED; // m/min
const NOMINAL_RPM = NOMINAL_BELT_SPEED / (Math.PI * ROLLER_DIAMETER); // rpm at the nominal flow
const CAPACITY_RATE = NOMINAL_RATE * Math.min(CAPACITY_FACTOR, 1.05); // can/h, fastest it can go (just above the nominal line rate, so a full buffer can drain)
const RUN_ON_MINUTES = 0.3; // the belt keeps running ~20 s after the last can has been delivered

/* ---- drive motor: 1.5 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 1.5; // kW, rated shaft power
const PF_RATED = 0.84;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.3; // empty belt: friction of belt, rollers and gearbox (share of rated torque)
const LOAD_RUN = 0.35; // extra load at the nominal flow with product on the belt
const RISE_RATED = 55; // K, winding / frame temperature rise at rated current, continuous duty
const VIB_BASE = 0.2; // mm/s, healthy small drive at standstill speed
const VIB_PER_SHARE = 1.4; // mm/s added at the nominal belt speed (ISO 10816 class I, good < 1.8)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 8; // dB(A) added at the nominal belt speed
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

// Pace at which the previous machine delivered what it passed on (can/h while it was running)
const arrivalOf = (supply: number, prevOp: number) => (supply > 0 && prevOp > 0.05 ? supply / (prevOp / 60) : 0);

// Roller speed follows the line: belt speed needed = arrival pace x pitch. This belt runs at a fixed speed whenever there is material.
// `factor` < 1 = the drive no longer transmits the full speed (broken belt / coupling).
const rpmGen = (factor: [number, number] = [1, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { supply: fed("Rejected Production"), prevOp: fed("Operating Time") },
    fn: (_v, _m, e) => {
      if (e.supply <= 0) return 0; // nothing to carry: the belt stands still
      const rpm = NOMINAL_RPM; // fixed-speed belt: it always runs at its own speed while there is material
      return rpm * between(factor[0], factor[1]) + between(-0.5, 0.5); // sensor jitter
    },
  },
});

// Belt speed (m/min) = roller surface speed minus slip (worn belt / slack belt loses grip)
const speedGen = (slip: [number, number] = [0.004, 0.012]): Gen => ({
  formula: {
    sources: ["Roller Rotation Speed"],
    fn: (v) => v["Roller Rotation Speed"] * Math.PI * ROLLER_DIAMETER * (1 - between(slip[0], slip[1])),
  },
});

// Running time: the belt only runs while there is something to carry = the time it needs to carry everything
// it is offered at the pace it can manage + a short run-on. Never longer than the period.
// `availability` = how much of that time the conveyor itself is able to run (1 = never stops).
const opGen = (availability: [number, number] = [0.992, 1]): Gen => ({
  formula: {
    sources: ["Conveyor Speed"],
    externals: { supply: fed("Rejected Production"), prevOp: fed("Operating Time") },
    fn: (v, m, e) => {
      if (e.supply <= 0) return 0;
      const capacity = (CAPACITY_RATE * v["Conveyor Speed"]) / NOMINAL_BELT_SPEED; // can/h at this belt speed
      const pace = Math.min(arrivalOf(e.supply, e.prevOp) || NOMINAL_RATE, capacity);
      const needed = pace > 0 ? e.supply / (pace / 60) : m; // minutes to carry all of it
      return Math.min(m, needed + RUN_ON_MINUTES) * between(availability[0], availability[1]);
    },
  },
});

// Output = what the previous machine delivered, limited by what THIS belt can carry in its running time.
//   capacity = nominal capacity x (belt speed / nominal belt speed) x running hours
// -> it can NEVER exceed what the previous machine delivered.
const PRODUCTION_GEN: Gen = {
  formula: {
    sources: ["Conveyor Speed", "Operating Time"],
    externals: { supply: fed("Rejected Production") },
    fn: (v, _m, e) => {
      const capacity = ((CAPACITY_RATE * v["Conveyor Speed"]) / NOMINAL_BELT_SPEED) * (v["Operating Time"] / 60);
      const carried = Math.min(e.supply, capacity);
      return Math.max(0, Math.round(carried));
    },
  },
};

/* ---------------------------------------------------------------------------
   Pass-through of the can flow: the line simulation flows "Total Production" serially through every
   machine of the machines list, so this element has to pass it on (it is not a can producer itself).
   Everything the previous element of the list delivered is passed to the next one unchanged (the belt runs beside the line: scrap / rejects only, the cans pass it by).
   Its own Stop / maintenance scenarios fix this at 0, which stops the line behind it as usual. */
const PASS_GEN: Gen = {
  formula: {
    sources: [],
    externals: { supply: { machine: "InspectionTransferConveyorData", measurement: "Total Production" } },
    fn: (_v, _m, e) => Math.max(0, Math.round(e.supply)),
  },
};

// Time balance: Operating + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: { sources: ["Operating Time"], fn: (v, m) => m - v["Operating Time"] },
};

// Vibration (ISO 10816): grows with the working speed; `extra` = mm/s added by the fault
const vibGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Conveyor Speed"],
    fn: (v, _m, _e) => {
      const share = v["Conveyor Speed"] / NOMINAL_BELT_SPEED;
      return share > 0.02 ? VIB_BASE + VIB_PER_SHARE * share + extra : 0.1;
    },
    noise: true,
  },
});

// Average current of the period = current while running x share of the period it runs.
const currentGen = (loadFactor = 1): Gen => ({
  formula: {
    sources: ["Conveyor Speed", "Operating Time"],
    fn: (v, m, _e) => {
      const duty = dutyOf(v["Operating Time"], m);
      if (duty <= 0) return 0;
      const share = v["Conveyor Speed"] / NOMINAL_BELT_SPEED;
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
    sources: ["Conveyor Speed", "Vibration Velocity"],
    fn: (v, _m, _e) => {
      const share = v["Conveyor Speed"] / NOMINAL_BELT_SPEED;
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

export const rejectConveyorDefs: Def[] = [
  { name: "Roller Rotation Speed", unit: "rpm", realism: [0.3, 1.5], range: [0, 300, 40], gen: rpmGen() },
  { name: "Conveyor Speed", unit: "m/min", realism: [0.1, 0.5], range: [0, 150, 20], gen: speedGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.6], gen: vibGen() },
  { name: "Rejected Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 6000, 700], gen: PRODUCTION_GEN },
  { name: "Current", unit: "A", realism: [0.03, 0.12], range: [0, 6, 2.1], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.72], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 3, 1.0], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 3, 1.0], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 120, 48], gen: tempGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 110, 66], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
  { name: "Total Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 60000, 34700], gen: PASS_GEN },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createRejectConveyorSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    rejectConveyorDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-53 / OPM-54) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      rejectConveyorDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        Voltage: { range: [0, 500, V_NOMINAL], gen: { random: [V_NOMINAL * 0.985, V_NOMINAL * 1.012] } },
        Temperature: { range: [10, 120, AMBIENT], gen: { random: [AMBIENT - 4, AMBIENT + 1] } },
        "Noise Level": { range: [40, 110, 58], gen: { random: [56, 60] } },
        "Lubrication Level": { range: [0, 100, 88], gen: lubeGen(82, 94) },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(RejectConveyor_OperatingModeIdentity.ON, ScenarioCategory.Normal, rejectConveyorDefs),
    S(RejectConveyor_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-133 .. F-135) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-133 Belt Surface Wear
    // worn belt surface: grip is lost (belt slower than the rollers), more friction, a little more vibration and noise
    S(RejectConveyor_FailureIdentity.BeltSurfaceWear, ScenarioCategory.Failure, derive(rejectConveyorDefs, {
      "Operating Time": { gen: opGen([0.92, 0.97]) },
      "Conveyor Speed": { gen: speedGen([0.05, 0.09]) },
      "Vibration Velocity": { gen: vibGen(0.8) },
      "Current": { gen: currentGen(1.12) },
      "Temperature": { gen: tempGen(2) },
      "Noise Level": { gen: noiseGen(3) },
    })),

    // F-134 Belt Elongation
    // stretched belt: slack belt slips on the drive roller and runs unevenly, rattles, dry guides
    S(RejectConveyor_FailureIdentity.BeltElongation, ScenarioCategory.Failure, derive(rejectConveyorDefs, {
      "Operating Time": { gen: opGen([0.93, 0.98]) },
      "Conveyor Speed": { gen: speedGen([0.025, 0.045]) },
      "Vibration Velocity": { gen: vibGen(0.7) },
      "Current": { gen: currentGen(1.15) },
      "Temperature": { gen: tempGen(3) },
      "Noise Level": { gen: noiseGen(4) },
      "Lubrication Level": { gen: lubeGen(55, 72) },
    })),

    // F-135 Sensor Detection Error
    // dirty / misaligned photoelectric sensor: nuisance stops and restarts (less running time), no change of the mechanics
    S(RejectConveyor_FailureIdentity.SensorDetectionError, ScenarioCategory.Failure, derive(rejectConveyorDefs, {
      "Operating Time": { gen: opGen([0.8, 0.9]) },
      "Vibration Velocity": { gen: vibGen(0.15) },
    })),
  ];

  /* ---------------- Breakdowns (F-136 .. F-137) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-136 Motor Failure
    // motor winding / overload: the motor trips again and again, current above rated, very hot, loud
    S(RejectConveyor_BreakdownIdentity.MotorFailure, ScenarioCategory.Breakdown, derive(rejectConveyorDefs, {
      "Operating Time": { gen: opGen([0.25, 0.45]) },
      "Conveyor Speed": { gen: speedGen([0.02, 0.04]) },
      "Vibration Velocity": { gen: vibGen(3) },
      "Current": { gen: currentGen(1.9) },
      "Temperature": { gen: tempGen(35) },
      "Noise Level": { gen: noiseGen(8) },
    })),

    // F-137 Belt Breakage
    // broken belt: the motor spins without load (current falls to the magnetising current, power factor collapses) but the belt barely moves the product
    S(RejectConveyor_BreakdownIdentity.BeltBreakage, ScenarioCategory.Breakdown, derive(rejectConveyorDefs, {
      "Conveyor Speed": { gen: speedGen([0.85, 0.95]) },
      "Operating Time": { gen: opGen([0.15, 0.3]) },
      "Vibration Velocity": { gen: vibGen(0.5) },
      "Current": { gen: currentGen(0.4) },
      "Temperature": { gen: tempGen(3) },
      "Noise Level": { gen: noiseGen(9) },
      "Lubrication Level": { gen: lubeGen(30, 50) },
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
      "Roller Rotation Speed": { range: [0, 300, 60], gen: { random: [NOMINAL_RPM * 0.5, NOMINAL_RPM * 0.8] } },
      "Conveyor Speed": { range: [0, 150, 30], gen: speedGen() },
      "Vibration Velocity": { range: [0, 20, 1.0], gen: vibGen() },
      Current: { range: [0, 6, 1.7], gen: currentGen(0.5) },
      "Power Factor": { range: [0, 1, 0.4], gen: PF_GEN },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Active Power": { range: [0, 3, 0.3], gen: POWER_GEN },
      "Active Energy": { range: [0, 3, 0.3], gen: ENERGY_GEN },
      Temperature: { range: [10, 120, 34], gen: tempGen() },
      "Noise Level": { range: [40, 110, 62], gen: noiseGen() },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = RejectConveyor_CorrectiveMaintenanceIdentity;
  const PM = RejectConveyor_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-133 .. CM-137) ---------------- */
  const corrective: Scenario[] = [
    // CM-133 Belt surface repair (belt worn) - machine off
    S(CM.BeltSurfaceInspectionAndReplacement, CORRECTIVE, stoppedDefs()),
    // CM-134 Belt tension adjustment - machine off, guides lubricated
    S(CM.BeltTensionAdjustment, CORRECTIVE, stoppedDefs(lubricated(88, 96))),
    // CM-135 Sensor cleaning and realignment - machine off
    S(CM.SensorCleaningAndRealignment, CORRECTIVE, stoppedDefs()),
    // CM-136 Drive motor repair / replacement - short empty test run of the repaired motor
    S(CM.DriveMotorInspectionAndRepair, CORRECTIVE, stoppedDefs(testRun([3, 8], 0.55))),
    // CM-137 Belt section replacement - machine off, guides lubricated
    S(CM.BeltSectionReplacement, CORRECTIVE, stoppedDefs(lubricated(88, 96))),
  ];

  /* ---------------- Preventive (PM-131 .. PM-135, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-131 Belt condition inspection - machine off
    S(PM.BeltConditionInspection, PREVENTIVE, stoppedDefs()),
    // PM-132 Belt tension inspection - machine off, guides lubricated
    S(PM.BeltTensionInspection, PREVENTIVE, stoppedDefs(lubricated(88, 96))),
    // PM-133 Photoelectric sensor cleaning - machine off
    S(PM.PhotoelectricSensorCleaning, PREVENTIVE, stoppedDefs()),
    // PM-134 Gearbox oil level inspection - machine off, oil topped up
    S(PM.GearboxOilLevelInspection, PREVENTIVE, stoppedDefs(lubricated(90, 97))),
    // PM-135 Drive motor inspection - short empty test run
    S(PM.DriveMotorInspection, PREVENTIVE, stoppedDefs(testRun([2, 5], 0.5))),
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

const defaultSet = createRejectConveyorSet(60);

export const RejectConveyor_Measurements       : Measurement[] = defaultSet.measurements;
export const RejectConveyor_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const RejectConveyor_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const RejectConveyor_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const RejectConveyor_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const RejectConveyor_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const RejectConveyor_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_RejectConveyor_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_RejectConveyor_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_RejectConveyor_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_RejectConveyorCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_RejectConveyorPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: RejectConveyor_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Rejected Production",
  "Conveyor Speed",
  "Roller Rotation Speed",
  "Total Production",
];
