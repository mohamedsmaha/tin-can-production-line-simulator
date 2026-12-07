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
  CanWasher_OperatingModeIdentity,
  CanWasher_FailureIdentity,
  CanWasher_BreakdownIdentity,
  CanWasher_CorrectiveMaintenanceIdentity,
  CanWasher_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  CanWasher_PM_FREQUENCY,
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
/* Trimmed Can Conveyor MUST be simulated before this machine (earlier in the      */
/* machines list). PREVIOUS_MACHINE has to be EXACTLY the `name` of     */
/* that Machine object.                                                 */
/*                                                                     */
/* What it takes from the previous machine, and why:                    */
/*   Total Production -> what is offered to this machine (supply)       */
/*   Operating Time   -> over how long it arrives = the arrival pace    */

/* ================================================================== */

export const PREVIOUS_MACHINE = "TrimmedCanConveyorData";

const fed = (measurement: string) => ({ machine: PREVIOUS_MACHINE, measurement });

/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Can washer: a 45 kW / 400 V drive moves the mesh belt through spray zones (acid wash, rinse, final DI rinse).   */
/* A pump sprays the solution at a set pressure; a heater keeps the wash zone at its temperature.                 */
/*   water flow (m3/h) = nominal flow x sqrt(pressure / set pressure) x (1 - nozzle clogging)  (orifice flow)    */
/*   pH = reference pH - 1.1 x log10(concentration / set concentration)                                          */
/*   rinse conductivity = base + carry-over of the solution (too much chemical) + too little rinse water        */
/* The wash zone temperature (not the motor) is the "Temperature" of this machine.                              */
/* ================================================================== */

const AMBIENT = 28; // deg C, workshop

/* ---- line interface ---- */
const NOMINAL_RATE = 34700; // can/h, nominal flow of the line at this machine
const CAPACITY_FACTOR = 1.15; // the machine can run this much faster than the nominal flow
const CAPACITY_RATE = NOMINAL_RATE * Math.min(CAPACITY_FACTOR, 1.05); // can/h, fastest it can go (just above the nominal line rate, so a full buffer can drain)
const RUN_ON_MINUTES = 0.8; // keeps running after the last can has arrived (empties itself)

/* ---- setup / changeover (both are part of the idle time) ---- */
const SETUP_MINUTES: [number, number] = [0.4, 1.0]; // adjustment, first-piece check
const CHANGEOVER_EVERY_H = 12; // a lot / format change about every so many production hours
const CHANGEOVER_MINUTES: [number, number] = [3, 6];

/* ---- main drive: 45 kW, 400 V, 3-phase ---- */
const V_NOMINAL = 400; // V
const VOLTAGE_SAG = 0.012; // share of the voltage lost at rated current (feeder impedance)
const MOTOR_KW = 45; // kW, rated shaft power
const PF_RATED = 0.85;
const EFFICIENCY = 0.93;
const I_RATED = (MOTOR_KW * 1000) / (Math.sqrt(3) * V_NOMINAL * PF_RATED * EFFICIENCY); // A, rated current
const IA_RATED = I_RATED * PF_RATED; // active (torque) component at full load
const I_MAGNETISING = Math.sqrt(I_RATED ** 2 - IA_RATED ** 2); // reactive part, ~constant
const LOAD_IDLE = 0.45; // running without product (share of rated torque)
const LOAD_RUN = 0.35; // extra load at the nominal rate
const RISE_RATED = 50; // K, temperature rise at rated current, continuous duty
const VIB_BASE = 0.5; // mm/s, healthy machine at low speed
const VIB_PER_SHARE = 1.6; // mm/s added at the nominal rate (ISO 10816)
const NOISE_BG = 58; // dB(A) workshop background
const NOISE_PER_SHARE = 10; // dB(A) added at the nominal rate

/* ---- washer (assumptions) ---- */
const P_SET = 2.5; // bar, spray pressure
const T_SET = 65; // deg C, wash zone temperature
const CONC_SET = 2; // %, cleaner concentration
const PH_SET = 2.2; // pH of the acid wash at the set concentration
const PH_PER_DECADE = 1.1; // pH change for a factor 10 in concentration
const WATER_NOMINAL = 10.5; // m3/h, spray water at the set pressure (~0.25 L per can at 42 000 cans/h)
const BELT_NOMINAL = 40; // m/min, mesh belt speed at the nominal flow
const COND_BASE = 12; // uS/cm, final rinse water conductivity when everything is right
const COND_PER_CONC = 40; // uS/cm per 100 % of concentration above the set value (chemical carry-over)
const COND_PER_FLOW = 30; // uS/cm per 100 % lack of rinse water flow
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

// Spray pressure (bar). `sag` = share of the setpoint it cannot hold (pump seal leak); negative = overshoot
// (clogged nozzles push the pressure up). `wander` = ripple.
const pressureGen = (sag: [number, number] = [0, 0], wander = 0.04): Gen => ({
  formula: {
    sources: ["Operating Time"],
    fn: (v) => (v["Operating Time"] > 0.01 ? P_SET * (1 - between(sag[0], sag[1])) + between(-wander, wander) : 0),
    noise: true,
  },
});

// Mesh belt speed (m/min) follows the line. `slip` = broken / slack mesh belt
const beltGen = (slip: [number, number] = [0.002, 0.006]): Gen => ({
  formula: {
    sources: ["Actual Production Speed"],
    fn: (v) => BELT_NOMINAL * (v["Actual Production Speed"] / NOMINAL_RATE) * (1 - between(slip[0], slip[1])),
  },
});

// Wash zone temperature (deg C): the heater holds the setpoint minus the heat lost. `loss` = degraded heater (K).
// More throughput takes more heat out of the tank.
const processTempGen = (loss = 0): Gen => ({
  formula: {
    sources: ["Actual Production Speed", "Operating Time"],
    fn: (v) =>
      v["Operating Time"] <= 0.01
        ? T_SET - between(0, 2)
        : T_SET - loss - 3 * Math.max(0, v["Actual Production Speed"] / NOMINAL_RATE - 1) + between(-0.6, 0.6),
    noise: true,
  },
});

// Spray water (m3) = flow x sqrt(pressure / set pressure) x (1 - clogging) x running hours + leak.
const waterGen = (clog = 0, leakM3PerHour = 0): Gen => ({
  formula: {
    sources: ["Pressure", "Operating Time"],
    fn: (v) =>
      jitter(
        (WATER_NOMINAL * Math.sqrt(Math.max(0, v["Pressure"]) / P_SET) * (1 - clog) + leakM3PerHour) * (v["Operating Time"] / 60),
        0.03
      ),
  },
});

// Cleaner concentration (%) = set value x dosing factor. `dose` > 1 = over-dosing (faulty dosing pump / controller)
const concGen = (dose = 1): Gen => ({
  formula: { sources: [], fn: () => CONC_SET * dose * (1 + between(-0.02, 0.02)), noise: true },
});

// pH follows the concentration: pH = PH_SET - PH_PER_DECADE x log10(conc / set)
const phGen: Gen = {
  formula: {
    sources: ["Chemical Concentration"],
    fn: (v) =>
      v["Chemical Concentration"] <= 0 ? 0 : PH_SET - PH_PER_DECADE * Math.log10(v["Chemical Concentration"] / CONC_SET) + between(-0.03, 0.03),
  },
};

// Final rinse conductivity (uS/cm) = base + chemical carry-over (concentration above set) + lack of rinse water.
const condGen = (extra = 0): Gen => ({
  formula: {
    sources: ["Chemical Concentration", "Water Consumption", "Operating Time"],
    fn: (v) => {
      if (v["Operating Time"] <= 0.01) return 0;
      const flow = v["Water Consumption"] / (v["Operating Time"] / 60); // m3/h while running
      const lack = Math.max(0, 1 - flow / WATER_NOMINAL);
      const carry = Math.max(0, v["Chemical Concentration"] / CONC_SET - 1);
      return COND_BASE + COND_PER_CONC * carry + COND_PER_FLOW * lack + extra + between(-1, 1);
    },
    noise: true,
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

export const canWasherDefs: Def[] = [
  { name: "Actual Production Speed", unit: "can/h", realism: [60, 400], range: [0, 52050, 34353], gen: speedGen() },
  { name: "Operating Time", unit: "min", amount: true, realism: [0.02, 0.1], range: [0, 60, 50], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 10], gen: IDLE_GEN },
  { name: "Setup Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 0.8], gen: setupGen() },
  { name: "Changeover Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 1], gen: CHANGEOVER_GEN },
  { name: "Conveyor Speed", unit: "m/min", realism: [0.1, 0.5], range: [0, 100, 40], gen: beltGen() },
  { name: "Pressure", unit: "bar", realism: [0.02, 0.1], range: [0, 8, 2.5], gen: pressureGen() },
  { name: "Water Consumption", unit: "m³", amount: true, realism: [0, 0], range: [0, 30, 9], gen: waterGen() },
  { name: "Chemical Concentration", unit: "%", realism: [0.01, 0.05], range: [0, 6, 2], gen: concGen() },
  { name: "Solution pH", unit: "", realism: [0.01, 0.05], range: [0, 14, 2.2], gen: phGen },
  { name: "Rinse Water Conductivity", unit: "µS/cm", realism: [0.2, 1], range: [0, 300, 14], gen: condGen() },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 100, 65], gen: processTempGen() },
  { name: "Vibration Velocity", unit: "mm/s", realism: [0.03, 0.1], range: [0, 20, 1.8], gen: vibGen() },
  { name: "Current", unit: "A", realism: [0.1, 0.4], range: [0, 165, 70.7], gen: currentGen() },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 397], gen: VOLTAGE_GEN },
  { name: "Power Factor", unit: "", realism: [0.005, 0.02], range: [0, 1, 0.8], gen: PF_GEN },
  { name: "Active Power", unit: "kW", realism: [0, 0], range: [0, 72, 38.4], gen: POWER_GEN },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 72, 38.4], gen: ENERGY_GEN },
  { name: "Total Production", unit: "can", amount: true, integer: true, realism: [0, 0], range: [0, 60000, 34700], gen: PRODUCTION_GEN },
  { name: "Noise Level", unit: "dB", realism: [0.2, 0.8], range: [40, 115, 76], gen: noiseGen() },
  { name: "Lubrication Level", unit: "%", realism: [0.1, 0.4], range: [0, 100, 88], gen: lubeGen(82, 94) },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createCanWasherSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    canWasherDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-19 / OPM-20) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer).
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      canWasherDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        Voltage: { range: [0, 500, V_NOMINAL], gen: { random: [V_NOMINAL * 0.985, V_NOMINAL * 1.012] } },
        Temperature: { range: [10, 150, AMBIENT], gen: { random: [AMBIENT - 4, AMBIENT + 1] } },
        "Noise Level": { range: [40, 115, 58], gen: { random: [56, 60] } },
        "Lubrication Level": { range: [0, 100, 88], gen: lubeGen(82, 94) },
        "Chemical Concentration": { range: [0, 6, 2], gen: { random: [CONC_SET * 0.97, CONC_SET * 1.03] } },
        "Solution pH": { range: [0, 14, 2.2], gen: { random: [PH_SET - 0.05, PH_SET + 0.05] } },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(CanWasher_OperatingModeIdentity.ON, ScenarioCategory.Normal, canWasherDefs),
    S(CanWasher_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-048 .. F-050) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-048 Spray Nozzle Clogging
    // clogged spray nozzles: less water comes out, the pressure rises, cans are rinsed badly (rinse conductivity up)
    S(CanWasher_FailureIdentity.SprayNozzleClogging, ScenarioCategory.Failure, derive(canWasherDefs, {
      "Operating Time": { gen: opGen([0.95, 0.99]) },
      "Pressure": { gen: pressureGen([-0.18, -0.08], 0.06) },
      "Water Consumption": { gen: waterGen(0.25) },
      "Current": { gen: currentGen(1.08) },
    })),

    // F-049 Reduced Heating Efficiency
    // reduced heating efficiency: scale on the heating element, the wash zone cannot reach its temperature
    S(CanWasher_FailureIdentity.ReducedHeatingEfficiency, ScenarioCategory.Failure, derive(canWasherDefs, {
      "Operating Time": { gen: opGen([0.96, 0.99]) },
      "Temperature": { gen: processTempGen(12) },
      "Rinse Water Conductivity": { gen: condGen(4) },
    })),

    // F-050 Incorrect Chemical Concentration
    // incorrect chemical concentration: the dosing system over-doses (concentration high, pH low, more carry-over into the rinse)
    S(CanWasher_FailureIdentity.IncorrectChemicalConcentration, ScenarioCategory.Failure, derive(canWasherDefs, {
      "Operating Time": { gen: opGen([0.96, 0.99]) },
      "Chemical Concentration": { gen: concGen(1.5) },
    })),
  ];

  /* ---------------- Breakdowns (F-051 .. F-052) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-051 Washing Pump Seal Leakage
    // washing pump seal leakage: pressure cannot be held, a lot of water is lost, the washer trips often, hot noisy pump
    S(CanWasher_BreakdownIdentity.WashingPumpSealLeakage, ScenarioCategory.Breakdown, derive(canWasherDefs, {
      "Operating Time": { gen: opGen([0.35, 0.55]) },
      "Pressure": { gen: pressureGen([0.3, 0.45], 0.1) },
      "Water Consumption": { gen: waterGen(0, 1.5) },
      "Current": { gen: currentGen(1.15) },
      "Vibration Velocity": { gen: vibGen(1.8) },
      "Noise Level": { gen: noiseGen(6) },
      "Temperature": { gen: processTempGen(6) },
      "Lubrication Level": { gen: lubeGen(40, 60) },
    })),

    // F-052 Mesh Belt Breakage
    // mesh belt breakage: the belt barely moves the cans, the drive runs without load, the washer is stopped most of the time
    S(CanWasher_BreakdownIdentity.MeshBeltBreakage, ScenarioCategory.Breakdown, derive(canWasherDefs, {
      "Conveyor Speed": { gen: beltGen([0.85, 0.95]) },
      "Operating Time": { gen: opGen([0.1, 0.3]) },
      "Current": { gen: currentGen(0.4) },
      "Vibration Velocity": { gen: vibGen(0.5) },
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
      Current: { range: [0, 165, 53.5], gen: currentGen(share) },
      Voltage: { range: [0, 500, 397], gen: VOLTAGE_GEN },
      "Power Factor": { range: [0, 1, 0.45], gen: PF_GEN },
      "Active Power": { range: [0, 72, 1], gen: POWER_GEN },
      "Active Energy": { range: [0, 72, 1], gen: ENERGY_GEN },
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
  const CM = CanWasher_CorrectiveMaintenanceIdentity;
  const PM = CanWasher_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-048 .. CM-052) ---------------- */
  const corrective: Scenario[] = [
    // CM-048 Spray nozzle cleaning and replacement - washer off
    S(CM.SprayNozzleCleaningAndReplacement, CORRECTIVE, stoppedDefs()),
    // CM-049 Heating element descaling and inspection - washer off
    S(CM.HeatingElementDescalingAndInspection, CORRECTIVE, stoppedDefs()),
    // CM-050 Dosing pump calibration and line cleaning - washer off
    S(CM.DosingPumpCalibrationAndLineCleaning, CORRECTIVE, stoppedDefs()),
    // CM-051 Pump mechanical seal replacement - washer off, pump oil changed
    S(CM.PumpMechanicalSealReplacement, CORRECTIVE, stoppedDefs(lubricated(90, 97))),
    // CM-052 Mesh belt section replacement - washer off, belt lubricated
    S(CM.MeshBeltSectionReplacement, CORRECTIVE, stoppedDefs(lubricated(88, 96))),
  ];

  /* ---------------- Preventive (PM-046 .. PM-050, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-046 Spray nozzle inspection - washer off
    S(PM.SprayNozzleInspection, PREVENTIVE, stoppedDefs()),
    // PM-047 Dosing pump inspection - washer off
    S(PM.DosingPumpInspection, PREVENTIVE, stoppedDefs()),
    // PM-048 Pump and seal inspection - washer off, pump oil topped up
    S(PM.PumpAndSealInspection, PREVENTIVE, stoppedDefs(lubricated(88, 96))),
    // PM-049 Mesh belt tension and lubrication - washer off, belt lubricated
    S(PM.MeshBeltTensionAndLubrication, PREVENTIVE, stoppedDefs(lubricated(88, 96))),
    // PM-050 Heating element descaling and sensor calibration - washer off
    S(PM.HeatingElementDescalingAndSensorCalibration, PREVENTIVE, stoppedDefs()),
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

const defaultSet = createCanWasherSet(60);

export const CanWasher_Measurements       : Measurement[] = defaultSet.measurements;
export const CanWasher_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const CanWasher_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const CanWasher_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const CanWasher_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const CanWasher_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const CanWasher_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_CanWasher_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_CanWasher_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_CanWasher_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_CanWasherCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_CanWasherPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: CanWasher_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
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
  "Setup Time",
  "Changeover Time",
  "Water Consumption",
  "Pressure",
  "Conveyor Speed",
  "Chemical Concentration",
  "Solution pH",
  "Rinse Water Conductivity",
];
