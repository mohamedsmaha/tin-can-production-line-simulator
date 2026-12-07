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
  SheetTransferConveyor_OperatingModeIdentity,
  SheetTransferConveyor_FailureIdentity,
  SheetTransferConveyor_BreakdownIdentity,
  SheetTransferConveyor_CorrectiveMaintenanceIdentity,
  SheetTransferConveyor_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  SheetTransferConveyor_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;

/* ================================================================== */
/* Previous machine (the Sheet Feeder) - what this conveyor depends on */
/*                                                                     */
/* The feeder MUST be simulated before the conveyor (earlier in the     */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* the SheetFeeder Machine object.                                      */
/* ================================================================== */

export const PREVIOUS_MACHINE = "SheetFeedingData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });

/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Roller conveyor that takes the sheets from the feeder to the next   */
/* station. A 2.2 kW / 400 V induction motor drives the rollers through */
/* a gearbox and a chain. The conveyor is speed-synchronised to the     */
/* feeder:  every sheet needs one "pitch" (sheet length + gap) of belt. */
/*                                                                     */
/*   feeder sheets/s x pitch = belt speed (m/s)                         */
/*   belt speed = roller rpm x roller circumference x (1 - slip)        */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- mechanics ---- */
const NOMINAL_FEEDER_SPEED = 7000; // sheet/h  (feeder nominal, see SheetFeeder)
const SHEET_PITCH = 0.62; // m of conveyor used by ONE sheet (0.50 m sheet + 0.12 m gap)
const MIN_PITCH = 0.55; // m, tightest spacing the conveyor can physically carry
const ROLLER_DIAMETER = 0.1; // m
const CONVEYOR_LENGTH = 2.5; // m, a sheet needs length / speed seconds to cross it
const NOMINAL_BELT_SPEED = (NOMINAL_FEEDER_SPEED / 3600) * SHEET_PITCH; // 1.21 m/s
const NOMINAL_RPM = (NOMINAL_BELT_SPEED * 60) / (Math.PI * ROLLER_DIAMETER); // ~230 rpm

const RUN_ON_MINUTES = 0.3; // conveyor keeps running ~20 s after the last sheet has left the feeder
const SCRAP_PER_JAM = 2; // sheets that have to be removed from the line at every jam

/* ---- how much of the feeder's defects reach the conveyor ---- */
const SKEW_CARRY = 0.4; // share of the feeder's misaligned sheets that arrive still skewed
const JAM_FROM_DOUBLE = 0.25; // jams caused by every double-fed sheet pair coming from the feeder
const JAM_FROM_SKEW = 0.1; // jams caused by every skewed sheet coming from the feeder

/* ---- drive motor: 2.2 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V (the conveyor has no voltage sensor: mains is assumed nominal)
const I_RATED = 4.9; // A
const PF_RATED = 0.84;
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant: 2.66 A
const LOAD_AT_NOMINAL = 0.55; // motor loaded to 55 % at nominal speed with sheets on the belt
const RISE_RATED = 55; // K, winding/frame temperature rise at rated current, continuous duty

/* ================================================================== */
/* Small helpers                                                       */
/* ================================================================== */

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
// +/- pct around a value. 0 stays 0 (an OFF machine must not show a reading)
const jitter = (x: number, pct: number) => x * (1 + (Math.random() * 2 - 1) * pct);

// share of the period the conveyor was moving (0..1)
const dutyOf = (operatingMin: number, periodMin: number) =>
  periodMin > 0 ? Math.min(1, Math.max(0, operatingMin / periodMin)) : 0;

// Motor current WHILE RUNNING. Torque (active) current grows with load,
// the magnetising current is always there:  I = sqrt(Ir^2 + Ia^2)
const motorCurrent = (beltSpeed: number, loadFactor: number): number => {
  const load = LOAD_AT_NOMINAL * loadFactor * (beltSpeed / NOMINAL_BELT_SPEED);
  return Math.hypot(I_MAGNETISING, IA_RATED * load);
};

// The reported Current is averaged over the period (zero while stopped),
// so the current WHILE RUNNING = average / duty. Used by power factor and temperature.
const runningCurrent = (avgCurrent: number, duty: number): number =>
  duty > 0.02 ? Math.min(15, avgCurrent / duty) : 0;

/* ================================================================== */
/* Equations (shared by normal / failure / maintenance)                */
/* ================================================================== */

// Roller speed follows the line (synchronisation with the feeder).
// The conveyor is offered `supply` sheets = what the feeder delivered + what was waiting in the buffer
// (the line simulation puts this in the feeder's "Total Production"). While there is something to carry the
// rollers turn at the feeder's pace; if the feeder is stopped they turn at the nominal pace to empty the buffer.
// `factor` < 1 = the drive no longer transmits the full speed (broken chain).
const rpmGen = (factor: [number, number] = [1, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { feederSpeed: fed("Actual Production Speed"), supply: fed("Total Production") },
    fn: (_v, _m, e) => {
      if (e.supply <= 0) return 0; // nothing to carry: the rollers stand still
      const lineSpeed = e.feederSpeed > 0 ? e.feederSpeed : NOMINAL_FEEDER_SPEED; // sheet/h
      const beltSpeed = (lineSpeed / 3600) * SHEET_PITCH; // m/s needed to keep the pitch
      const rpm = ((beltSpeed * 60) / (Math.PI * ROLLER_DIAMETER)) * between(factor[0], factor[1]);
      return rpm + between(-1.5, 1.5); // sensor jitter
    },
  },
});

// Belt speed = roller surface speed minus slip (worn rollers / slack chain lose grip)
const speedGen = (slip: [number, number] = [0.004, 0.012]): Gen => ({
  formula: {
    sources: ["Roller Rotation Speed"],
    fn: (v) =>
      ((v["Roller Rotation Speed"] * Math.PI * ROLLER_DIAMETER) / 60) * (1 - between(slip[0], slip[1])),
  },
});

// Running time: the conveyor only runs while there are sheets to carry = the time it needs to carry everything
// it is offered (`supply`: feeder output + sheets waiting in the buffer, at the line's pace) + a short run-on.
// It can never run longer than the period. With an empty buffer this is the same as the feeder's running time.
// `availability` = how much of that time the conveyor itself is able to run (1 = never fails).
const opGen = (availability: [number, number] = [0.992, 1]): Gen => ({
  formula: {
    sources: [],
    externals: { supply: fed("Total Production"), feederSpeed: fed("Actual Production Speed") },
    fn: (_v, m, e) => {
      if (e.supply <= 0) return 0;
      const lineRate = (e.feederSpeed > 0 ? e.feederSpeed : NOMINAL_FEEDER_SPEED) / 60; // sheets per minute
      const needed = e.supply / lineRate; // minutes to carry all of it
      return Math.min(m, needed + RUN_ON_MINUTES) * between(availability[0], availability[1]);
    },
  },
});

// Time balance: Operating + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: { sources: ["Operating Time"], fn: (v, m) => m - v["Operating Time"] },
};

// Vibration (ISO 10816, small machine): grows with roller speed; `extra` = mm/s added by the fault
const vibGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Roller Rotation Speed"],
    fn: (v) => {
      const rpm = v["Roller Rotation Speed"];
      return rpm > 1 ? 0.1 + 1.6 * (rpm / NOMINAL_RPM) + extra : 0.1;
    },
    noise: true,
  },
});

// Jams: own rate (per running hour, more at high speed) + jams caused by what the FEEDER sends
// (double sheets and skewed sheets pile up at the transfer).
const jamGen = (ownPerHour: number): Gen => ({
  formula: {
    sources: ["Conveyor Speed", "Operating Time"],
    externals: { doubles: fed("Double Feeding Quantity"), skewed: fed("Misalignment Quantity") },
    fn: (v, _m, e) => {
      const ratio = v["Conveyor Speed"] / NOMINAL_BELT_SPEED;
      const own = ownPerHour * (v["Operating Time"] / 60) * (0.4 + 0.6 * ratio ** 2);
      return poisson(own + JAM_FROM_DOUBLE * e.doubles + JAM_FROM_SKEW * e.skewed);
    },
  },
});

// Misalignment: own rate (more with vibration) + a share of the sheets that already left the feeder skewed
const misGen = (ownPerHour: number): Gen => ({
  formula: {
    sources: ["Vibration Velocity", "Operating Time"],
    externals: { skewed: fed("Misalignment Quantity") },
    fn: (v, _m, e) =>
      poisson(ownPerHour * (v["Operating Time"] / 60) * (v["Vibration Velocity"] / 2) + SKEW_CARRY * e.skewed),
  },
});

// Output = what the feeder delivered, limited by what THIS conveyor can carry, minus scrapped sheets.
//   capacity = (belt speed / tightest pitch) x running hours
// -> it can NEVER exceed the feeder's production.
const PRODUCTION_GEN: Gen = {
  formula: {
    sources: ["Conveyor Speed", "Operating Time", "Feeding Jam Quantity"],
    externals: { feederProduction: fed("Total Production") },
    fn: (v, _m, e) => {
      const capacity = ((v["Conveyor Speed"] * 3600) / MIN_PITCH) * (v["Operating Time"] / 60);
      const carried = Math.min(e.feederProduction, capacity);
      return Math.max(0, carried - SCRAP_PER_JAM * v["Feeding Jam Quantity"]);
    },
  },
};

// seconds a sheet needs to cross the conveyor
const TRANSFER_GEN: Gen = {
  formula: {
    sources: ["Conveyor Speed"],
    fn: (v) => (v["Conveyor Speed"] > 0.02 ? jitter(CONVEYOR_LENGTH / v["Conveyor Speed"], 0.01) : 0),
  },
};

// Average current of the period = current while running x share of the period it runs.
// `loadFactor` > 1 = more friction / mechanical resistance (worn parts, overload)
const currentGen = (loadFactor = 1): Gen => ({
  formula: {
    sources: ["Conveyor Speed", "Operating Time"],
    fn: (v, m) => {
      const duty = dutyOf(v["Operating Time"], m);
      return duty > 0 ? jitter(motorCurrent(v["Conveyor Speed"], loadFactor) * duty, 0.02) : 0;
    },
  },
});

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
    sources: ["Current", "Power Factor"],
    fn: (v) => (Math.sqrt(3) * V_NOMINAL * v["Current"] * v["Power Factor"]) / 1000, // kW
  },
};

// Energy over the period = average power x hours in the period
const ENERGY_GEN: Gen = {
  formula: { sources: ["Active Power"], fn: (v, m) => (v["Active Power"] * m) / 60 }, // kWh
};

// Motor temperature = ambient + rise ~ I^2 (heat) x share of the period it runs.
// `extraC` = additional heat of the fault itself (bearing friction, winding fault ...)
const tempGen = (extraC = 0): Gen => ({
  formula: {
    sources: ["Current", "Operating Time"],
    fn: (v, m) => {
      const duty = dutyOf(v["Operating Time"], m);
      const iRun = runningCurrent(v["Current"], duty);
      const rise = RISE_RATED * (iRun / I_RATED) ** 2 * duty;
      return AMBIENT + rise + (duty > 0.02 ? extraC : 0);
    },
    noise: true,
  },
});

// Noise (dB(A)): workshop background + grows with roller speed and vibration; `extraDb` = fault noise
const noiseGen = (extraDb = 0): Gen => ({
  formula: {
    sources: ["Roller Rotation Speed", "Vibration Velocity"],
    fn: (v) => {
      const rpm = v["Roller Rotation Speed"];
      return 58 + 8 * (rpm / NOMINAL_RPM) + 1.5 * v["Vibration Velocity"] + (rpm > 1 ? extraDb : 0);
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

export const sheetTransferConveyorDefs: Def[] = [
  /* ------------- Drive (follows the feeder) ------------- */
  { name: "Roller Rotation Speed", unit: "rpm", realism: [0.5, 2], range: [0, 600, 230], gen: rpmGen() },
  { name: "Conveyor Speed", unit: "m/s", realism: [0.003, 0.012], range: [0, 3, 1.2], gen: speedGen() },

  /* ------------- Time split of the period (minutes) ------------- */
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },

  /* ------------- Condition monitoring ------------- */
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },

  /* ------------- Defects (random events, Poisson) ------------- */
  { name: "Feeding Jam Quantity", unit: "count", amount: true, integer: true, realism: [0, 0], range: [0, 100, 1], gen: jamGen(0.6) },
  { name: "Misalignment Quantity", unit: "count", amount: true, integer: true, realism: [0, 0], range: [0, 100, 1], gen: misGen(0.5) },

  /* ------------- Output ------------- */
  { name: "Total Production", unit: "sheet", amount: true, integer: true, realism: [0, 0], range: [0, 12000, 5800], gen: PRODUCTION_GEN },
  { name: "Sheet Transfer Time", unit: "s", realism: [0.005, 0.02], range: [0, 20, 2.1], gen: TRANSFER_GEN },

  /* ------------- Electrical ------------- */
  { name: "Current", unit: "A", realism: [0.03, 0.12], range: [0, 10, 3], gen: currentGen() },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.65], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 5, 1.3], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 5, 1.3], gen: ENERGY_GEN },

  /* ------------- Temperature / noise / lubrication ------------- */
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 120, 52], gen: tempGen() },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 110, 68], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createSheetTransferConveyorSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    sheetTransferConveyorDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-3 / OPM-4) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was.
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      sheetTransferConveyorDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        Temperature: { range: [10, 120, AMBIENT], gen: { random: [AMBIENT - 4, AMBIENT + 1] } },
        "Noise Level": { range: [40, 110, 58], gen: { random: [56, 60] } },
        "Lubrication Level": { range: [0, 100, 88], gen: lubeGen(82, 94) },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(SheetTransferConveyor_OperatingModeIdentity.ON, ScenarioCategory.Normal, sheetTransferConveyorDefs),
    S(SheetTransferConveyor_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-008 .. F-010) ----------------
     Only the real cause is changed (running ability, slip, friction, extra vibration / heat / noise,
     defect rates, lubricant). Power, energy, idle time, production, transfer time ... follow from
     the equations - and the output can still never exceed what the feeder delivers. */
  const failures: Scenario[] = [
    // F-008 Roller Surface Wear
    // smooth rollers: sheets slip (belt slower than the rollers), skew and jam, a bit more friction
    S(SheetTransferConveyor_FailureIdentity.RollerSurfaceWear, ScenarioCategory.Failure, derive(sheetTransferConveyorDefs, {
      "Operating Time": { gen: opGen([0.9, 0.96]) },
      "Conveyor Speed": { gen: speedGen([0.06, 0.1]) },
      "Vibration Velocity": { gen: vibGen(0.9) },
      "Feeding Jam Quantity": { gen: jamGen(3.5) },
      "Misalignment Quantity": { gen: misGen(4) },
      "Current": { gen: currentGen(1.12) },
      "Temperature": { gen: tempGen(2) },
      "Noise Level": { gen: noiseGen(3) },
    })),

    // F-009 Bearing Wear
    // friction heat, vibration approaching the ISO 10816 alarm zone (4.5 mm/s), growl, grease gone
    S(SheetTransferConveyor_FailureIdentity.BearingWear, ScenarioCategory.Failure, derive(sheetTransferConveyorDefs, {
      "Operating Time": { gen: opGen([0.93, 0.98]) },
      "Vibration Velocity": { gen: vibGen(2.4) },
      "Feeding Jam Quantity": { gen: jamGen(1.5) },
      "Misalignment Quantity": { gen: misGen(2.5) },
      "Current": { gen: currentGen(1.3) },
      "Temperature": { gen: tempGen(14) },
      "Noise Level": { gen: noiseGen(6) },
      "Lubrication Level": { gen: lubeGen(45, 65) },
    })),

    // F-010 Drive Chain Elongation
    // slack chain: jerky drive, lost timing -> many misaligned sheets, rattle, dry chain
    S(SheetTransferConveyor_FailureIdentity.DriveChainElongation, ScenarioCategory.Failure, derive(sheetTransferConveyorDefs, {
      "Operating Time": { gen: opGen([0.88, 0.95]) },
      "Conveyor Speed": { gen: speedGen([0.03, 0.05]) },
      "Vibration Velocity": { gen: vibGen(0.9) },
      "Feeding Jam Quantity": { gen: jamGen(2.5) },
      "Misalignment Quantity": { gen: misGen(6) },
      "Current": { gen: currentGen(1.2) },
      "Temperature": { gen: tempGen(4) },
      "Noise Level": { gen: noiseGen(5) },
      "Lubrication Level": { gen: lubeGen(55, 70) },
    })),
  ];

  /* ---------------- Breakdowns (F-011 .. F-012) ----------------
     Still "running" but clearly on its way to a complete stop: it can only move sheets for a small part
     of the time the feeder works, so the output collapses. */
  const breakdowns: Scenario[] = [
    // F-011 Motor Failure
    // winding / overload: motor trips over and over, current above rated (4.9 A), very hot, loud
    S(SheetTransferConveyor_BreakdownIdentity.MotorFailure, ScenarioCategory.Breakdown, derive(sheetTransferConveyorDefs, {
      "Operating Time": { gen: opGen([0.25, 0.45]) },
      "Conveyor Speed": { gen: speedGen([0.02, 0.04]) },
      "Vibration Velocity": { gen: vibGen(3.2) },
      "Feeding Jam Quantity": { gen: jamGen(4) },
      "Misalignment Quantity": { gen: misGen(3) },
      "Current": { gen: currentGen(2.3) },
      "Temperature": { gen: tempGen(35) },
      "Noise Level": { gen: noiseGen(8) },
    })),

    // F-012 Drive Chain Breakage
    // the motor spins (no load: current falls to the magnetising current, power factor collapses)
    // but the rollers barely turn; sheets pile up -> jams
    S(SheetTransferConveyor_BreakdownIdentity.DriveChainBreakage, ScenarioCategory.Breakdown, derive(sheetTransferConveyorDefs, {
      "Roller Rotation Speed": { gen: rpmGen([0.15, 0.35]) },
      "Operating Time": { gen: opGen([0.12, 0.25]) },
      "Vibration Velocity": { gen: vibGen(0.5) },
      "Feeding Jam Quantity": { gen: jamGen(70) },
      "Misalignment Quantity": { gen: misGen(3) },
      "Temperature": { gen: tempGen(3) },
      "Noise Level": { gen: noiseGen(9) },
      "Lubrication Level": { gen: lubeGen(30, 50) },
    })),
  ];

  /* ------------- Maintenance helpers ------------- */
  // Machine powered, conveyor turning EMPTY for a few minutes (test run after the work):
  // low load -> current close to the magnetising current, poor power factor.
  const testRun = (minutes: [number, number], rpm: [number, number]): Patches => {
    const avgMin = (minutes[0] + minutes[1]) / 2;
    const avgRpm = (rpm[0] + rpm[1]) / 2;
    return {
      "Operating Time": { range: [0, 60, avgMin], gen: { random: minutes } },
      "Idle Time": { range: [0, 60, 60 - avgMin], gen: IDLE_GEN },
      "Roller Rotation Speed": { range: [0, 600, avgRpm], gen: { random: rpm } },
      "Conveyor Speed": { range: [0, 3, 0.6], gen: speedGen() },
      "Vibration Velocity": { range: [0, 20, 1.2], gen: vibGen() },
      Current: { range: [0, 10, 0.3], gen: currentGen(0.35) },
      "Power Factor": { range: [0, 1, 0.3], gen: PF_GEN },
      "Active Power": { range: [0, 5, 0.1], gen: POWER_GEN },
      "Active Energy": { range: [0, 5, 0.1], gen: ENERGY_GEN },
      Temperature: { range: [10, 120, 34], gen: tempGen() },
      "Noise Level": { range: [40, 110, 64], gen: noiseGen() },
    };
  };

  // Lubricant just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = SheetTransferConveyor_CorrectiveMaintenanceIdentity;
  const PM = SheetTransferConveyor_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-008 .. CM-012) ---------------- */
  const corrective: Scenario[] = [
    // CM-008 Roller replacement (F-008) - machine off
    S(CM.ConveyorRollerReplacement, CORRECTIVE, stoppedDefs()),
    // CM-009 Bearing replacement (F-009) - machine off, new grease
    S(CM.BearingReplacement, CORRECTIVE, stoppedDefs(lubricated(92, 98))),
    // CM-010 Drive chain replacement (F-010) - machine off, new chain lubricated
    S(CM.DriveChainReplacement, CORRECTIVE, stoppedDefs(lubricated(88, 96))),
    // CM-011 Drive motor repair / replacement (F-011) - test run of the repaired motor
    S(CM.DriveMotorRepair, CORRECTIVE, stoppedDefs(testRun([3, 8], [120, 230]))),
    // CM-012 Broken chain replacement + sprocket inspection (F-012) - machine off, new chain lubricated
    S(CM.BrokenDriveChainReplacement, CORRECTIVE, stoppedDefs(lubricated(88, 96))),
  ];

  /* ---------------- Preventive (PM-006 .. PM-010) - all DAILY ---------------- */
  const preventive: Scenario[] = [
    // PM-006 Roller surface inspection - machine off
    S(PM.ConveyorRollerInspection, PREVENTIVE, stoppedDefs()),
    // PM-007 Drive motor inspection - short empty test run
    S(PM.DriveMotorInspection, PREVENTIVE, stoppedDefs(testRun([2, 5], [100, 180]))),
    // PM-008 Gearbox oil level and leakage check - machine off, oil topped up
    S(PM.GearboxOilInspection, PREVENTIVE, stoppedDefs(lubricated(90, 97))),
    // PM-009 Chain tension check and lubrication - machine off, chain lubricated
    S(PM.DriveChainInspection, PREVENTIVE, stoppedDefs(lubricated(88, 96))),
    // PM-010 Bearing inspection and lubrication - machine off, bearings greased
    S(PM.BearingInspection, PREVENTIVE, stoppedDefs(lubricated(90, 97))),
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

const defaultSet = createSheetTransferConveyorSet(60);

export const SheetTransferConveyor_Measurements       : Measurement[] = defaultSet.measurements;
export const SheetTransferConveyor_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const SheetTransferConveyor_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const SheetTransferConveyor_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const SheetTransferConveyor_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const SheetTransferConveyor_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const SheetTransferConveyor_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_SheetTransferConveyor_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Name.ts)
export function Create_SheetTransferConveyor_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_SheetTransferConveyor_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_SheetTransferConveyorCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_SheetTransferConveyorPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: SheetTransferConveyor_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
  }));
}

/* ================================================================== */
/* Report column order (the numbering from the measurements table)     */
/* ================================================================== */

export const REPORT_ORDER: MeasurementsName[] = [
  "Total Production",       // 21
  "Operating Time",         // 22
  "Idle Time",              // 23
  "Temperature",            // 24
  "Vibration Velocity",     // 25
  "Lubrication Level",      // 26
  "Noise Level",            // 27
  "Active Energy",          // 28
  "Active Power",           // 29
  "Current",                // 30
  "Power Factor",           // 31
  "Feeding Jam Quantity",   // 32
  "Misalignment Quantity",  // 33
  "Conveyor Speed",         // 34
  "Roller Rotation Speed",  // 35
  "Sheet Transfer Time",    // 36
];
