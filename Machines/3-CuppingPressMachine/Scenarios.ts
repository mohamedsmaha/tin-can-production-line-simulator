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
  CuppingPress_OperatingModeIdentity,
  CuppingPress_FailureIdentity,
  CuppingPress_BreakdownIdentity,
  CuppingPress_CorrectiveMaintenanceIdentity,
  CuppingPress_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  CuppingPress_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;

/* ================================================================== */
/* Previous machine (the Sheet Transfer Conveyor)                      */
/*                                                                     */
/* The conveyor MUST be simulated before the press (earlier in the      */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* the SheetTransferConveyor Machine object.                            */
/*                                                                     */
/* What the press takes from the conveyor, and why:                     */
/*   Total Production      -> the sheets offered to the press (supply)  */
/*   Operating Time        -> over how long they arrive = arrival pace  */
/*   Conveyor Speed        -> the fastest pace the belt can deliver     */
/*   Sheet Transfer Time   -> the last sheet reaches the press this     */
/*                            many seconds after the belt's last sheet  */
/*   Misalignment Quantity -> skewed sheets enter the die off-centre    */
/*                            (dimensional deviation, defects)          */
/*   Feeding Jam Quantity  -> sheets that went through a pile-up arrive */
/*                            creased (defects)                         */
/* ================================================================== */

export const PREVIOUS_MACHINE = "SheetTransferConveyorData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });

/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Hydraulic forming / pressing station. A 15 kW / 400 V induction     */
/* motor drives the hydraulic pump. Cylinder bore 160 mm at 180 bar     */
/* -> ~360 kN press force. The die is multi-cavity: every stroke       */
/* presses SHEETS_PER_STROKE sheets, which is what lets a hydraulic    */
/* press keep up with the ~7000 sheet/h of the line (about 4 s/cycle). */
/*                                                                     */
/*   sheets pressed = min(supply, press pace x running time)           */
/*   cups made      = sheets pressed x CUPS_PER_SHEET  <- conversion   */
/*   good cups      = cups made - rejected  (reworked cups are         */
/*                    repaired and rejoin the good output)             */
/*                                                                     */
/* The press takes SHEETS and delivers CUPS. Input side (what the      */
/* conveyor hands over, Raw Material) is counted in sheets; output     */
/* side (Total Production, Rejected, Defect, Rework, Actual Production */
/* Speed) is counted in cups.                                          */
/*   pump motor load = unloaded circulation + pressing share           */
/*   thickness      = incoming thickness - compression(TRUE pressure)  */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- line interface ---- */
const NOMINAL_LINE_SPEED = 7000; // sheet/h, nominal pace of the line (feeder / conveyor)
const CONVEYOR_MIN_PITCH = 0.55; // m, tightest spacing on the belt (same value as in the conveyor)
const RUN_ON_MINUTES = 0.2; // ram returns and the pump unloads ~12 s after the last sheet

/* ---- press mechanics ---- */
const SHEETS_PER_STROKE = 8; // multi-cavity die
const MIN_CYCLE_S = 3.6; // s, fastest full cycle (approach - press - dwell - return)
const PRESS_CAPACITY = (3600 / MIN_CYCLE_S) * SHEETS_PER_STROKE; // 8000 sheet/h, ~14 % above the line pace
const DRY_CYCLE_DUTY = 0.5; // empty test cycles run at half the production stroke rate

/* ---- hydraulics ---- */
const P_SET = 180; // bar, working (pressing) pressure setpoint

/* ---- sheet -> cup conversion (the ONE place that defines it) ---- */
// A 0.50 x 0.35 m sheet is blanked into 6 cup blanks (3 x 2 pattern) in the die. Change this number and
// every cup count follows (production, speed, defects, rework, rejected, scrap mass).
const CUPS_PER_SHEET = 6;
const NOMINAL_CUP_SPEED = NOMINAL_LINE_SPEED * CUPS_PER_SHEET; // cup/h at the nominal line pace (42 000)

/* ---- material / product ---- */
const SHEET_MASS = 0.57; // kg per blank sheet (0.50 x 0.35 m, 1.3 mm aluminium)
const TRIM_SCRAP_RATIO = 0.25; // share of the sheet that is left as skeleton scrap after blanking the cups
const CUP_MASS = (SHEET_MASS * (1 - TRIM_SCRAP_RATIO)) / CUPS_PER_SHEET; // kg per finished cup (~71 g)
const T_INCOMING = 1.3; // mm, thickness before pressing
const T_TARGET = 1.2; // mm, thickness after pressing at the setpoint pressure
const K_THK = (T_INCOMING - T_TARGET) / P_SET; // mm of compression per bar
const THK_TOL = 0.03; // mm, +/- tolerance on the pressed thickness

/* ---- dimensional deviation (mm, mean absolute) ---- */
const DD_BASE = 0.05; // die / ram repeatability
const DD_TOL = 0.12; // mm, above this a sheet is out of tolerance
const DD_PER_PRESSURE_ERROR = 0.25; // mm per 100 % pressure error (springback, incomplete forming)
const DD_PER_SKEW_SHARE = 25; // mm per 100 % of the sheets that arrive skewed from the conveyor
const DD_SKEW_CAP = 0.4; // mm, the die guides / centring pins limit how far a skewed sheet can be off
const DD_PER_VIB = 0.01; // mm per mm/s of vibration
const DD_PER_K_OVER = 0.0012; // mm per K of oil temperature above 50 deg C (thin oil, die growth)

/* ---- quality ---- */
const BASE_DEFECT_RATE = 0.004; // 0.4 % of the pressed sheets are defective in normal operation
const DEFECT_PER_MM_DEV = 0.6; // extra defect share per mm of deviation above tolerance
const DEFECT_PER_MM_THK = 3.0; // extra defect share per mm of thickness outside tolerance
const SKEW_DEFECT = 0.5; // share of a skewed sheet's cups that are spoiled (sheet arrives off-centre)
const JAM_DEFECT = 0.5; // share of one sheet's cups spoiled per conveyor jam (creased edges)
const MAX_QUALITY_RATE = 0.3; // the tolerance-related defect share never goes above 30 % of the pressed sheets
const REWORK_SHARE: [number, number] = [0.3, 0.45]; // share of the defects that can be reworked

/* ---- lubricant ---- */
const LUBE_ML_PER_STROKE = 0.6; // mL of oil / grease used per stroke (guideways, central lubrication)

/* ---- setup / changeover (both are part of the idle time) ---- */
const SETUP_MINUTES: [number, number] = [0.4, 1.2]; // pressure / stroke adjustment, first-piece check
const CHANGEOVER_EVERY_H = 6; // a lot / format change about every 6 production hours
const CHANGEOVER_MINUTES: [number, number] = [4, 9]; // quick tool change

/* ---- pump motor: 15 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const I_RATED = 28; // A
const PF_RATED = 0.86;
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant: 14.3 A
const LOAD_UNLOADED = 0.3; // pump circulating at low pressure (ram not pressing)
const LOAD_PRESSING = 0.45; // extra load at the setpoint pressure with the nominal stroke rate
const RISE_RATED = 40; // K, oil temperature rise at rated current, continuous duty

/* ================================================================== */
/* Small helpers                                                       */
/* ================================================================== */

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
// +/- pct around a value. 0 stays 0 (an OFF machine must not show a reading)
const jitter = (x: number, pct: number) => x * (1 + (Math.random() * 2 - 1) * pct);

// share of the period the press was running (0..1)
const dutyOf = (operatingMin: number, periodMin: number) =>
  periodMin > 0 ? Math.min(1, Math.max(0, operatingMin / periodMin)) : 0;

// SHEETS the press really pressed: what it was offered (sheets), limited by what it can press while running.
// `cupSpeed` is the reported Actual Production Speed (cup/h), so it is divided back to sheets here.
const processedOf = (cupSpeed: number, operatingMin: number, supply: number) =>
  Math.max(0, Math.min(supply, ((cupSpeed / CUPS_PER_SHEET) * operatingMin) / 60));

// The cups made from a number of sheets
const cupsOf = (sheets: number) => sheets * CUPS_PER_SHEET;

// Random count with mean `lambda`: Poisson for small means, normal approximation for large ones
// (the counts of cups are in the hundreds / thousands now, where the two are the same thing).
const gauss = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-12)) * Math.cos(2 * Math.PI * Math.random());
const countOf = (lambda: number) =>
  lambda <= 0 ? 0 : lambda < 40 ? poisson(lambda) : Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gauss()));

// A pressure sensor that reads (1 + bias) x the real pressure. The PLC regulates the READING, so the
// real pressure is reading / (1 + bias). bias = 0 is a healthy sensor.
const truePressure = (reported: number, sensorBias: number) => reported / (1 + sensorBias);

// Stroke rate relative to the line pace (speed is in cup/h). Without sheets (speed 0) but with pressure
// the ram is doing dry test cycles.
const strokeShare = (cupSpeed: number, pressure: number) =>
  cupSpeed > 1 ? cupSpeed / NOMINAL_CUP_SPEED : pressure > 20 ? DRY_CYCLE_DUTY : 0;

// Motor current WHILE RUNNING: the pump circulates oil all the time (unloaded share) and works harder
// at the pressing pressure. Torque (active) current follows the load, the magnetising current is always
// there:  I = sqrt(Ir^2 + Ia^2). `loadFactor` > 1 = more losses (worn pump, leaks, over-pressure).
const motorCurrent = (pressure: number, speed: number, loadFactor: number): number => {
  const load = Math.min(
    1.7,
    loadFactor * (LOAD_UNLOADED + LOAD_PRESSING * (pressure / P_SET) * strokeShare(speed, pressure))
  );
  return Math.hypot(I_MAGNETISING, IA_RATED * load);
};

// The reported Current is averaged over the period (zero while stopped),
// so the current WHILE RUNNING = average / duty. Used by voltage, power factor and temperature.
const runningCurrent = (avgCurrent: number, duty: number): number =>
  duty > 0.02 ? Math.min(60, avgCurrent / duty) : 0;

/* ================================================================== */
/* Equations (shared by normal / failure / maintenance)                */
/* ================================================================== */

// Press pace (CUP/h while running). The sheets arrive at the pace the conveyor delivered them:
//   offered sheets / the time the conveyor needed to deliver them,  never faster than the belt can go.
// The press follows that pace unless its own capacity is lower (slow ram, worn pump ...); the pace in
// sheets/h is then converted to cups/h with CUPS_PER_SHEET.
// `capacityFactor` < 1 = the press cannot reach its full cycle rate.
const speedGen = (capacityFactor: [number, number] = [1, 1]): Gen => ({
  formula: {
    sources: [],
    externals: {
      supply: fed("Total Production"),
      convOp: fed("Operating Time"),
      convSpeed: fed("Conveyor Speed"),
    },
    fn: (_v, _m, e) => {
      if (e.supply <= 0 || e.convOp <= 0.05) return 0; // nothing arrives: the press stands still
      const arrival = e.supply / (e.convOp / 60); // sheet/h while the conveyor was running
      const beltLimit = e.convSpeed > 0.02 ? (e.convSpeed * 3600) / CONVEYOR_MIN_PITCH : NOMINAL_LINE_SPEED;
      const capacity = PRESS_CAPACITY * between(capacityFactor[0], capacityFactor[1]);
      return Math.min(arrival, beltLimit, capacity) * CUPS_PER_SHEET * (1 + between(-0.004, 0.004));
    },
  },
});

// Running time: the press only runs while there are sheets to press = the time it needs to press everything
// it is offered at its own pace + a short run-on (ram return, pump unloading, and the seconds the last
// sheet needs to travel from the conveyor). It can never run longer than the period.
// `availability` = how much of that time the press itself is able to run (1 = never stops).
const opGen = (availability: [number, number] = [0.992, 1]): Gen => ({
  formula: {
    sources: ["Actual Production Speed"],
    externals: { supply: fed("Total Production"), transfer: fed("Sheet Transfer Time") },
    fn: (v, m, e) => {
      const speed = v["Actual Production Speed"];
      if (e.supply <= 0 || speed <= 0) return 0;
      const needed = e.supply / (speed / CUPS_PER_SHEET / 60); // minutes to press all of it
      const runOn = RUN_ON_MINUTES + e.transfer / 60;
      return Math.min(m, needed + runOn) * between(availability[0], availability[1]);
    },
  },
});

// Time balance: Operating + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: { sources: ["Operating Time"], fn: (v, m) => m - v["Operating Time"] },
};

// Setup time (minutes, taken from the idle time): pressure / stroke adjustment and first-piece check while the
// machine is on. After a fault it also covers resets, restarts and bleeding / re-teaching the machine.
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

// Pressing pressure (bar, what the sensor reads). It sits at the setpoint with a little ripple.
// `sag` = share of the setpoint the circuit cannot hold (leaking seal, worn pump); negative = overshoot
// (bad PLC control). `wander` = ripple / sensor noise in bar.
const pressureGen = (sag: [number, number] = [0, 0], wander = 2): Gen => ({
  formula: {
    sources: ["Operating Time"],
    fn: (v) => (v["Operating Time"] > 0.01 ? P_SET * (1 - between(sag[0], sag[1])) + between(-wander, wander) : 0),
    noise: true,
  },
});

// Vibration (ISO 10816, medium machine): pump and motor run all the time, pressure pulsation adds to it.
// `extra` = mm/s added by the fault (cavitation, air in the oil, worn pump, water hammer)
const vibGen = (extra = 0, sensorBias = 0): Gen => ({
  formula: {
    sources: ["Pressure", "Operating Time"],
    fn: (v) => {
      if (v["Operating Time"] <= 0.01) return 0.1;
      const p = truePressure(v["Pressure"], sensorBias);
      return 0.4 + 1.1 * (p / P_SET) ** 2 + extra;
    },
    noise: true,
  },
});

// Average current of the period = current while running x share of the period it runs.
const currentGen = (loadFactor = 1, sensorBias = 0): Gen => ({
  formula: {
    sources: ["Pressure", "Actual Production Speed", "Operating Time"],
    fn: (v, m) => {
      const duty = dutyOf(v["Operating Time"], m);
      if (duty <= 0) return 0;
      const p = truePressure(v["Pressure"], sensorBias);
      return jitter(motorCurrent(p, v["Actual Production Speed"], loadFactor) * duty, 0.02);
    },
  },
});

// Mains voltage: nominal, with a small sag under load and a slow wander. It is measured at the incomer, so it
// is there even when the press is stopped.
const VOLTAGE_GEN: Gen = {
  formula: {
    sources: ["Current", "Operating Time"],
    fn: (v, m) => {
      const duty = dutyOf(v["Operating Time"], m);
      const iRun = runningCurrent(v["Current"], duty);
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

// Oil temperature = ambient + rise ~ I^2 (heat losses). The oil keeps part of its heat while the press waits,
// so the rise does not follow the running share one-to-one. `extraC` = heat of the fault itself
// (oil throttled through a leaking seal or a worn pump ...)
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

// Lubricant used: a dose per stroke + whatever leaks out while the circuit is under pressure
const lubeConsGen = (leakLitresPerHour = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) => {
      const strokes = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply) / SHEETS_PER_STROKE;
      const litres = (strokes * LUBE_ML_PER_STROKE) / 1000 + leakLitresPerHour * (v["Operating Time"] / 60);
      return jitter(litres, 0.06);
    },
  },
});

// Lubricant level (%) - a level, it does not depend on the other measurements
const lubeGen = (lo: number, hi: number): Gen => ({ random: [lo, hi] });

// Pressed thickness (mm): the incoming sheet is compressed in proportion to the REAL pressure.
// `spread` = sheet-to-sheet variation (poor pressure control)
const thicknessGen = (sensorBias = 0, spread = 0.004): Gen => ({
  formula: {
    sources: ["Pressure", "Operating Time"],
    fn: (v) => {
      if (v["Operating Time"] <= 0.01) return 0;
      const p = truePressure(v["Pressure"], sensorBias);
      return T_INCOMING - K_THK * p + between(-spread, spread);
    },
    noise: true,
  },
});

// Dimensional deviation (mm): ram repeatability + springback when the pressure is off the setpoint
// (either way) + sheets that enter the die skewed (from the conveyor) + vibration + hot, thin oil.
// `extra` = deviation added by the fault (ram position / dwell errors)
const ddGen = (sensorBias = 0, extra = 0): Gen => ({
  formula: {
    sources: ["Pressure", "Vibration Velocity", "Temperature", "Actual Production Speed", "Operating Time"],
    externals: { supply: fed("Total Production"), skewed: fed("Misalignment Quantity") },
    fn: (v, _m, e) => {
      const n = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply);
      if (n <= 0) return 0;
      const p = truePressure(v["Pressure"], sensorBias);
      const pressureError = Math.abs(p / P_SET - 1);
      const skewShare = e.skewed / Math.max(n, 100);
      return (
        DD_BASE +
        DD_PER_PRESSURE_ERROR * pressureError +
        Math.min(DD_SKEW_CAP, DD_PER_SKEW_SHARE * skewShare) +
        DD_PER_VIB * v["Vibration Velocity"] +
        DD_PER_K_OVER * Math.max(0, v["Temperature"] - 50) +
        extra
      );
    },
    noise: true,
  },
});

// Defective CUPS (random events): a base rate + cups out of tolerance (deviation, thickness) +
// what the CONVEYOR hands over (skewed sheets, sheets creased in a jam: every spoiled sheet costs some of its
// CUPS_PER_SHEET cups). `extraRate` = share added by the fault.
const defectGen = (extraRate = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Thickness", "Dimensional Deviation"],
    externals: {
      supply: fed("Total Production"),
      skewed: fed("Misalignment Quantity"),
      jams: fed("Feeding Jam Quantity"),
    },
    fn: (v, _m, e) => {
      const sheets = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply);
      if (sheets <= 0) return 0;
      const n = cupsOf(sheets); // cups pressed
      const devExcess = Math.max(0, v["Dimensional Deviation"] - DD_TOL);
      const thkExcess = Math.max(0, Math.abs(v["Thickness"] - T_TARGET) - THK_TOL);
      const rate = Math.min(
        MAX_QUALITY_RATE,
        BASE_DEFECT_RATE + extraRate + DEFECT_PER_MM_DEV * devExcess + DEFECT_PER_MM_THK * thkExcess
      );
      // can never be more defects than cups pressed
      return Math.min(
        Math.round(n),
        countOf(n * rate + CUPS_PER_SHEET * (SKEW_DEFECT * e.skewed + JAM_DEFECT * e.jams))
      );
    },
  },
});

// Rework: the part of the defects that can be repaired / re-pressed
const reworkGen = (share: [number, number] = REWORK_SHARE): Gen => ({
  formula: {
    sources: ["Defect Quantity"],
    fn: (v) => Math.round(v["Defect Quantity"] * between(share[0], share[1])),
  },
});

// Rejected = defects that cannot be reworked
const REJECTED_GEN: Gen = {
  formula: {
    sources: ["Defect Quantity", "Rework Quantity"],
    fn: (v) => Math.max(0, v["Defect Quantity"] - v["Rework Quantity"]),
  },
};

// Output (CUPS) = cups made from the sheets pressed, minus the rejected ones (reworked cups rejoin the good
// output). -> it can NEVER exceed what the conveyor delivered x CUPS_PER_SHEET.
const PRODUCTION_GEN: Gen = {
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Rejected Production"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      Math.max(
        0,
        Math.round(cupsOf(processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply))) -
          v["Rejected Production"]
      ),
  },
};

// Raw material (kg): every sheet that goes into the die, good or not
const RAW_GEN: Gen = {
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) =>
      jitter(processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply) * SHEET_MASS, 0.005),
  },
};

// Scrap (kg): the skeleton left after blanking the cups out of every sheet + the mass of the rejected cups
const SCRAP_GEN: Gen = {
  formula: {
    sources: ["Actual Production Speed", "Operating Time", "Rejected Production"],
    externals: { supply: fed("Total Production") },
    fn: (v, _m, e) => {
      const sheets = processedOf(v["Actual Production Speed"], v["Operating Time"], e.supply);
      const rejectedCups = Math.min(v["Rejected Production"], cupsOf(sheets));
      return jitter(sheets * SHEET_MASS * TRIM_SCRAP_RATIO + rejectedCups * CUP_MASS, 0.05);
    },
  },
};

/* ================================================================== */
/* The measurements. ORDER MATTERS: a measurement is calculated after   */
/* the ones it uses (same order as the report is evaluated)             */
/* ================================================================== */

export const CuppingPressDefs: Def[] = [
  /* ------------- Pace and time split of the period (follow the conveyor) ------------- */
  { name: "Actual Production Speed", unit: "cup/h", realism: [120, 480], range: [0, 60000, 41900], gen: speedGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },
  { name: "Setup Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 0.8], gen: setupGen() },
  { name: "Changeover Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 1], gen: CHANGEOVER_GEN },

  /* ------------- Hydraulics and condition monitoring ------------- */
  { name: "Pressure", unit: "bar", realism: [0.5, 2.5], range: [0, 250, 180], gen: pressureGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.5], gen: vibGen() },

  /* ------------- Electrical ------------- */
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 60, 19.5], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.78], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 25, 10.4], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 25, 10.4], gen: ENERGY_GEN },

  /* ------------- Temperature / lubricant ------------- */
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 120, 52], gen: tempGen() },
  { name: "Lubricant Consumption", unit: "L", amount: true, realism: [0, 0], range: [0, 5, 0.45], gen: lubeConsGen() },

  /* ------------- Product quality ------------- */
  { name: "Thickness", unit: "mm", realism: [0.001, 0.004], range: [0, 2, 1.2], gen: thicknessGen() },
  { name: "Dimensional Deviation", unit: "mm", realism: [0.002, 0.008], range: [0, 2, 0.08], gen: ddGen() },

  /* ------------- Defects (random events, Poisson) ------------- */
  { name: "Defect Quantity", unit: "cup", amount: true, integer: true, realism: [0, 0], range: [0, 9000, 150], gen: defectGen() },
  { name: "Rework Quantity", unit: "cup", amount: true, integer: true, realism: [0, 0], range: [0, 9000, 57], gen: reworkGen() },
  { name: "Rejected Production", unit: "cup", amount: true, integer: true, realism: [0, 0], range: [0, 9000, 95], gen: REJECTED_GEN },

  /* ------------- Output and material ------------- */
  { name: "Total Production", unit: "cup", amount: true, integer: true, realism: [0, 0], range: [0, 72000, 34700], gen: PRODUCTION_GEN },
  { name: "Raw Material Consumption", unit: "kg", amount: true, realism: [0, 0], range: [0, 8000, 3300], gen: RAW_GEN },
  { name: "Scrap Quantity", unit: "kg", amount: true, realism: [0, 0], range: [0, 3000, 830], gen: SCRAP_GEN },

  /* ------------- Lubricant level ------------- */
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createCuppingPressSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    CuppingPressDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-5 / OPM-6) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // oil temperature = workshop, lubricant level stays where it was, and the mains voltage
  // (measured at the incomer, so it is there while the pump is off).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      CuppingPressDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        Voltage: { range: [0, 500, V_NOMINAL], gen: { random: [V_NOMINAL * 0.985, V_NOMINAL * 1.012] } },
        Temperature: { range: [10, 120, AMBIENT], gen: { random: [AMBIENT - 3, AMBIENT + 3] } },
        "Lubrication Level": { range: [0, 100, 88], gen: lubeGen(82, 94) },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(CuppingPress_OperatingModeIdentity.ON, ScenarioCategory.Normal, CuppingPressDefs),
    S(CuppingPress_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-015 .. F-017) ----------------
     Degraded operation: the press still makes sheets, but worse. Only the real cause is changed;
     everything else (power, energy, thickness, defects, scrap ...) follows from the equations. */
  const SENSOR_BIAS = -0.1; // the pressure sensor reads 10 % LOW, so the PLC pushes 10 % too hard

  const failures: Scenario[] = [
    // F-015 Pressure Sensor Inaccuracy
    // The reading looks fine (the PLC holds it at the setpoint, with more ripple) but the REAL pressure is
    // ~200 bar: thinner sheets, more springback, more motor current, hotter oil, more vibration.
    S(CuppingPress_FailureIdentity.PressureSensorInaccuracy, ScenarioCategory.Failure, derive(CuppingPressDefs, {
      "Operating Time": { gen: opGen([0.97, 0.995]) },
      "Pressure": { gen: pressureGen([0, 0], 8) },
      "Vibration Velocity": { gen: vibGen(0.1, SENSOR_BIAS) },
      "Current": { gen: currentGen(1, SENSOR_BIAS) },
      "Thickness": { gen: thicknessGen(SENSOR_BIAS, 0.008) },
      "Dimensional Deviation": { gen: ddGen(SENSOR_BIAS) },
      "Defect Quantity": { gen: defectGen(0.004) },
    })),

    // F-016 PLC Control Fault
    // Erratic valve timing: pressure overshoots and oscillates, ram position / dwell vary from stroke to stroke
    // (big dimensional deviation, uneven thickness), slower cycles, water-hammer vibration, resets.
    S(CuppingPress_FailureIdentity.PLCControlFault, ScenarioCategory.Failure, derive(CuppingPressDefs, {
      "Actual Production Speed": { gen: speedGen([0.8, 0.88]) }, // capacity 6400-7000 sheet/h: just below the line pace
      "Operating Time": { gen: opGen([0.85, 0.93]) },
      "Setup Time": { gen: setupGen([2, 5]) },
      "Pressure": { gen: pressureGen([-0.03, 0.06], 16) },
      "Vibration Velocity": { gen: vibGen(1.0) },
      "Current": { gen: currentGen(1.1) },
      "Temperature": { gen: tempGen(3) },
      "Thickness": { gen: thicknessGen(0, 0.02) },
      "Dimensional Deviation": { gen: ddGen(0, 0.07) },
      "Defect Quantity": { gen: defectGen(0.01) },
      "Rework Quantity": { gen: reworkGen([0.15, 0.3]) }, // misformed sheets are mostly scrap
    })),

    // F-017 Safety Light Curtain Fault
    // Dirty / misaligned curtain: nuisance trips stop the cycle, every trip needs a reset and a restart
    // (much less running time, a few sheets spoiled by half-finished strokes). While it runs the press is as fast
    // as ever and the hydraulics are healthy.
    S(CuppingPress_FailureIdentity.SafetyLightCurtainFault, ScenarioCategory.Failure, derive(CuppingPressDefs, {
      "Operating Time": { gen: opGen([0.78, 0.9]) },
      "Setup Time": { gen: setupGen([3, 7]) },
      "Vibration Velocity": { gen: vibGen(0.15) },
      "Defect Quantity": { gen: defectGen(0.002) },
    })),
  ];

  /* ---------------- Breakdowns (F-013 .. F-014) ----------------
     Still "running" but clearly on its way to a complete stop: pressure cannot be held, the cycle is slow,
     the press trips again and again, so the output collapses (and the conveyor in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-013 Hydraulic Cylinder Seal Failure
    // Oil bypasses / leaks past the piston seal: pressure only reaches ~65-70 % of the setpoint, slow ram,
    // incomplete pressing (thicker, off-size sheets that can mostly be re-pressed), oil level falls fast,
    // air in the oil (vibration), the oil is heated by the bypass flow.
    S(CuppingPress_BreakdownIdentity.HydraulicCylinderSealFailure, ScenarioCategory.Breakdown, derive(CuppingPressDefs, {
      "Actual Production Speed": { gen: speedGen([0.75, 0.9]) },
      "Operating Time": { gen: opGen([0.35, 0.55]) },
      "Setup Time": { gen: setupGen([4, 9]) },
      "Pressure": { gen: pressureGen([0.28, 0.42], 4) },
      "Vibration Velocity": { gen: vibGen(1.6) },
      "Current": { gen: currentGen(1.15) },
      "Temperature": { gen: tempGen(14) },
      "Lubricant Consumption": { gen: lubeConsGen(1.8) },
      "Defect Quantity": { gen: defectGen(0.03) },
      "Rework Quantity": { gen: reworkGen([0.55, 0.7]) },
      "Lubrication Level": { gen: lubeGen(40, 60) },
    })),

    // F-014 Hydraulic Pump Internal Wear
    // Internal leakage: the pump delivers less oil (slow ram) and cannot build full pressure under load;
    // the lost energy is turned into heat (oil far above normal, thermal trips), growl and high vibration,
    // current up for less work.
    S(CuppingPress_BreakdownIdentity.HydraulicPumpWear, ScenarioCategory.Breakdown, derive(CuppingPressDefs, {
      "Actual Production Speed": { gen: speedGen([0.55, 0.72]) },
      "Operating Time": { gen: opGen([0.45, 0.65]) },
      "Setup Time": { gen: setupGen([3, 7]) },
      "Pressure": { gen: pressureGen([0.15, 0.28], 5) },
      "Vibration Velocity": { gen: vibGen(2.8) },
      "Current": { gen: currentGen(1.45) },
      "Temperature": { gen: tempGen(22) },
      "Lubricant Consumption": { gen: lubeConsGen(0.25) },
      "Defect Quantity": { gen: defectGen(0.015) },
      "Lubrication Level": { gen: lubeGen(70, 86) },
    })),
  ];

  /* ------------- Maintenance helpers ------------- */
  // Machine powered, ram cycling EMPTY for a few minutes (test after the work, or a check with the
  // hydraulics on): no sheets, so no production / quality / material numbers. The pump runs at light
  // load: low current, poor power factor, oil only a little warm.
  const testRun = (minutes: [number, number], pressure: [number, number]): Patches => {
    const avgMin = (minutes[0] + minutes[1]) / 2;
    const avgP = (pressure[0] + pressure[1]) / 2;
    return {
      "Operating Time": { range: [0, 60, avgMin], gen: { random: minutes } },
      "Idle Time": { range: [0, 60, 60 - avgMin], gen: IDLE_GEN },
      Pressure: { range: [0, 250, avgP], gen: { random: pressure } },
      "Vibration Velocity": { range: [0, 20, 1.0], gen: vibGen() },
      Current: { range: [0, 60, 1.6], gen: currentGen() },
      "Power Factor": { range: [0, 1, 0.55], gen: PF_GEN },
      "Active Power": { range: [0, 25, 0.7], gen: POWER_GEN },
      "Active Energy": { range: [0, 25, 0.7], gen: ENERGY_GEN },
      Temperature: { range: [10, 120, 34], gen: tempGen() },
    };
  };

  // Oil just refilled / replaced
  const lubricated = (lo: number, hi: number): Patches => ({
    "Lubrication Level": { range: [0, 100, (lo + hi) / 2], gen: lubeGen(lo, hi) },
  });

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = CuppingPress_CorrectiveMaintenanceIdentity;
  const PM = CuppingPress_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-013 .. CM-017) ---------------- */
  const corrective: Scenario[] = [
    // CM-013 Cylinder seal replacement (F-013) - new oil, then a leak test at working pressure
    S(CM.HydraulicCylinderSealReplacement, CORRECTIVE, stoppedDefs({ ...testRun([4, 8], [140, 180]), ...lubricated(92, 98) })),
    // CM-014 Pump cleaning and repair (F-014) - oil changed / filtered, run-in of the pump
    S(CM.HydraulicPumpRepair, CORRECTIVE, stoppedDefs({ ...testRun([5, 10], [100, 170]), ...lubricated(90, 97) })),
    // CM-015 Pressure sensor cleaning and calibration (F-015) - pump run to apply the reference pressures
    S(CM.PressureSensorCalibration, CORRECTIVE, stoppedDefs(testRun([4, 8], [40, 180]))),
    // CM-016 PLC inspection and repair (F-016) - program reloaded, dry cycles to check the sequence
    S(CM.PLCControllerRepair, CORRECTIVE, stoppedDefs(testRun([3, 6], [100, 160]))),
    // CM-017 Light curtain cleaning and repair (F-017) - machine off
    S(CM.SafetyLightCurtainRepair, CORRECTIVE, stoppedDefs()),
  ];

  /* ---------------- Preventive (PM-011 .. PM-015) ---------------- */
  const preventive: Scenario[] = [
    // PM-011 Cylinder seal inspection (every 30 days) - machine off, oil level checked / topped up
    S(PM.HydraulicCylinderInspection, PREVENTIVE, stoppedDefs(lubricated(85, 95))),
    // PM-012 Pump inspection (every 30 days) - short run to listen to the pump and check pressure / heat
    S(PM.HydraulicPumpInspection, PREVENTIVE, stoppedDefs(testRun([3, 6], [90, 140]))),
    // PM-013 Pressure sensor calibration check (every 90 days) - a few reference pressures
    S(PM.PressureSensorInspection, PREVENTIVE, stoppedDefs(testRun([4, 8], [60, 180]))),
    // PM-014 PLC inspection (every 90 days) - powered, pump off (backup, I/O check)
    S(PM.PLCControllerInspection, PREVENTIVE, stoppedDefs()),
    // PM-015 Light curtain inspection (every 7 days) - short test cycles to check the stop function
    S(PM.SafetyLightCurtainInspection, PREVENTIVE, stoppedDefs(testRun([1, 3], [60, 120]))),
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

const defaultSet = createCuppingPressSet(60);

export const CuppingPress_Measurements       : Measurement[] = defaultSet.measurements;
export const CuppingPress_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const CuppingPress_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const CuppingPress_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const CuppingPress_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const CuppingPress_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const CuppingPress_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_CuppingPress_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_CuppingPress_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_CuppingPress_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_CuppingPressCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_CuppingPressPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: CuppingPress_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
  }));
}

/* ================================================================== */
/* Report column order (the numbering from the measurements table)     */
/* ================================================================== */

export const REPORT_ORDER: MeasurementsName[] = [
  "Total Production",         // 37
  "Rejected Production",      // 38
  "Raw Material Consumption", // 39
  "Scrap Quantity",           // 40
  "Lubricant Consumption",    // 41
  "Actual Production Speed",  // 42
  "Operating Time",           // 43
  "Idle Time",                // 44
  "Temperature",              // 45
  "Vibration Velocity",       // 46
  "Pressure",                 // 47
  "Lubrication Level",        // 48
  "Setup Time",               // 49
  "Changeover Time",          // 50
  "Defect Quantity",          // 51
  "Dimensional Deviation",    // 52
  "Thickness",                // 53
  "Rework Quantity",          // 54
  "Active Energy",            // 55
  "Active Power",             // 56
  "Voltage",                  // 57
  "Current",                  // 58
  "Power Factor",             // 59
];