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
  ElectricalDistribution_OperatingModeIdentity,
  ElectricalDistribution_FailureIdentity,
  ElectricalDistribution_BreakdownIdentity,
  ElectricalDistribution_CorrectiveMaintenanceIdentity,
  ElectricalDistribution_PreventiveMaintenanceIdentity,
  FAULT_TO_CORRECTIVE,
  CORRECTIVE_TO_FAULT,
  ElectricalDistribution_PM_FREQUENCY,
} from "./Names.ts";

/* The generic types, fixed to THIS machine's measurement names */
type Def = GDef<MeasurementsName>;
type Gen = GGen<MeasurementsName>;
type Patches = GPatches<MeasurementsName>;
type Measurement = GMeasurement<MeasurementsName>;
type Scenario = GScenario<MeasurementsName>;
type ScenarioSet = GScenarioSet<MeasurementsName>;
/* ================================================================== */
/* Previous machines - what the main distribution board depends on     */
/*                                                                     */
/* It feeds EVERY machine of the line, so it must be simulated AFTER    */
/* all of them (it is the last entry of the machines list that reads    */
/* electrical values). Every name has to be EXACTLY the `name` of that  */
/* Machine object:                                                      */
/*   Active Power and Power Factor of M-1 .. M-32:                      */
/*   SheetFeedingData, SheetTransferConveyorData, CuppingPressData and  */
/*   the 29 machines before it in the line (see main.ts)                */
/* ================================================================== */

export const PREVIOUS_MACHINE = "CoolingWaterData"; // the last machine that draws power on the line (all the others are read through `pw` / `pf`)

const pw = (machine: string) => ({ machine, measurement: "Active Power" });
const pf = (machine: string) => ({ machine, measurement: "Power Factor" });
/* ================================================================== */
/* Physical model (per-hour numbers; see `amount` in Transformar.ts)   */
/*                                                                     */
/* Main low-voltage distribution board / incomer of the line (400 V, 3-phase) with a power factor correction bank. */
/*   active power = (sum of the active power of all machines) x (1 + distribution losses) + own consumption         */
/*   reactive power of every machine = P x tan(acos(PF));  the capacitor bank takes CAPACITOR_KVAR away             */
/*   power factor = P / sqrt(P^2 + Q_net^2)                                                                         */
/*   current = P / (sqrt(3) x V x PF);  voltage falls with the current (transformer + busbar impedance)            */
/*   busbar temperature = ambient + rise x (I / I_BUS)^2                                                           */
/* ================================================================== */

const AMBIENT = 28; // deg C, switchroom

const V_NOMINAL = 400; // V, secondary voltage of the transformer at no load
const I_BUS = 1800; // A, rated current of the main busbar (assumption: ~1250 kVA transformer)
const VOLTAGE_SAG = 0.02; // share of the voltage lost at the rated bus current (transformer + busbar impedance)
const LOSS_SHARE = 0.025; // cable, busbar and transformer-side losses as a share of the load (assumption)
const OWN_KW = 3; // kW, panel fans, lighting, PLC, meters of the board itself
const CAPACITOR_KVAR = 250; // kvar, power factor correction bank (assumption - confirm the real size)
const RISE_RATED = 35; // K, busbar temperature rise at the rated current
/* ================================================================== */
/* Small helpers                                                       */
/* ================================================================== */

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
// +/- pct around a value. 0 stays 0 (an OFF machine must not show a reading)
const jitter = (x: number, pct: number) => x * (1 + (Math.random() * 2 - 1) * pct);

/* ================================================================== */
/* Equations (shared by normal / failure / maintenance)                */
/* ================================================================== */

const reactive = (kw: number, powerFactor: number) =>
  kw > 0 && powerFactor > 0.05 ? kw * Math.tan(Math.acos(Math.min(1, powerFactor))) : 0;

// Running time: the board is energised the whole period. `availability` = main breaker / contactor trips.
const opGen = (availability: [number, number] = [0.998, 1]): Gen => ({
  formula: { sources: [], fn: (_v, m) => m * between(availability[0], availability[1]) },
});

// Active power (kW, period average) = the sum of what all machines draw + distribution losses + the board itself,
// over the time the board is energised. `extraLoss` = extra losses (loose busbar joints), `meterBias` = meter error.
const powerGen = (extraLoss = 0, meterBias = 0): Gen => ({
  formula: {
    sources: ["Operating Time"],
    externals: { p1: pw("SheetFeedingData"), p2: pw("SheetTransferConveyorData"), p3: pw("CuppingPressData"), p4: pw("CupTransferConveyorData"), p5: pw("BodyMakerData"), p6: pw("BodyTransferConveyorData"), p7: pw("TrimmingData"), p8: pw("TrimmedCanConveyorData"), p9: pw("ScrapConveyorData"), p10: pw("CanWasherData"), p11: pw("WasherDischargeConveyorData"), p12: pw("PrintingData"), p13: pw("PrintingTransferConveyorData"), p14: pw("ExternalCoatingData"), p15: pw("CoatingTransferConveyorData"), p16: pw("PinOvenData"), p17: pw("PinOvenDischargeConveyorData"), p18: pw("InternalSprayConveyorData"), p19: pw("InternalLacqueringData"), p20: pw("InsideBakeOvenData"), p21: pw("IBODischargeConveyorData"), p22: pw("OvenInternalConveyorData"), p23: pw("NeckerFlangerData"), p24: pw("NeckerDischargeConveyorData"), p25: pw("CanInspectionData"), p26: pw("InspectionTransferConveyorData"), p27: pw("RejectConveyorData"), p28: pw("AccumulationConveyorData"), p29: pw("PalletizerData"), p30: pw("AirCompressorData"), p31: pw("AirDryerFiltersData"), p32: pw("CoolingWaterData") },
    fn: (v, m, e) => {
      const load = e.p1 + e.p2 + e.p3 + e.p4 + e.p5 + e.p6 + e.p7 + e.p8 + e.p9 + e.p10 + e.p11 + e.p12 + e.p13 + e.p14 + e.p15 + e.p16 + e.p17 + e.p18 + e.p19 + e.p20 + e.p21 + e.p22 + e.p23 + e.p24 + e.p25 + e.p26 + e.p27 + e.p28 + e.p29 + e.p30 + e.p31 + e.p32;
      return jitter(((load * (1 + LOSS_SHARE + extraLoss) + OWN_KW) * (v["Operating Time"] / m)) * (1 + meterBias), 0.002);
    },
  },
});

// Power factor = P / sqrt(P^2 + (Q of the machines - Q of the capacitor bank)^2).
// `bankShare` < 1 = ageing capacitors have lost part of their kvar.
const pfGen = (bankShare = 1): Gen => ({
  formula: {
    sources: ["Active Power", "Operating Time"],
    externals: { p1: pw("SheetFeedingData"), p2: pw("SheetTransferConveyorData"), f2: pf("SheetTransferConveyorData"), p3: pw("CuppingPressData"), f3: pf("CuppingPressData"), p4: pw("CupTransferConveyorData"), f4: pf("CupTransferConveyorData"), p5: pw("BodyMakerData"), f5: pf("BodyMakerData"), p6: pw("BodyTransferConveyorData"), f6: pf("BodyTransferConveyorData"), p7: pw("TrimmingData"), f7: pf("TrimmingData"), p8: pw("TrimmedCanConveyorData"), f8: pf("TrimmedCanConveyorData"), p9: pw("ScrapConveyorData"), f9: pf("ScrapConveyorData"), p10: pw("CanWasherData"), f10: pf("CanWasherData"), p11: pw("WasherDischargeConveyorData"), f11: pf("WasherDischargeConveyorData"), p12: pw("PrintingData"), f12: pf("PrintingData"), p13: pw("PrintingTransferConveyorData"), f13: pf("PrintingTransferConveyorData"), p14: pw("ExternalCoatingData"), f14: pf("ExternalCoatingData"), p15: pw("CoatingTransferConveyorData"), f15: pf("CoatingTransferConveyorData"), p16: pw("PinOvenData"), f16: pf("PinOvenData"), p17: pw("PinOvenDischargeConveyorData"), f17: pf("PinOvenDischargeConveyorData"), p18: pw("InternalSprayConveyorData"), f18: pf("InternalSprayConveyorData"), p19: pw("InternalLacqueringData"), f19: pf("InternalLacqueringData"), p20: pw("InsideBakeOvenData"), f20: pf("InsideBakeOvenData"), p21: pw("IBODischargeConveyorData"), f21: pf("IBODischargeConveyorData"), p22: pw("OvenInternalConveyorData"), f22: pf("OvenInternalConveyorData"), p23: pw("NeckerFlangerData"), f23: pf("NeckerFlangerData"), p24: pw("NeckerDischargeConveyorData"), f24: pf("NeckerDischargeConveyorData"), p25: pw("CanInspectionData"), f25: pf("CanInspectionData"), p26: pw("InspectionTransferConveyorData"), f26: pf("InspectionTransferConveyorData"), p27: pw("RejectConveyorData"), f27: pf("RejectConveyorData"), p28: pw("AccumulationConveyorData"), f28: pf("AccumulationConveyorData"), p29: pw("PalletizerData"), f29: pf("PalletizerData"), p30: pw("AirCompressorData"), f30: pf("AirCompressorData"), p31: pw("AirDryerFiltersData"), f31: pf("AirDryerFiltersData"), p32: pw("CoolingWaterData"), f32: pf("CoolingWaterData") },
    fn: (v, _m, e) => {
      if (v["Active Power"] <= 0 || v["Operating Time"] <= 0.01) return 0;
      let q = 0;
      q += reactive(e.p2, e.f2);
      q += reactive(e.p3, e.f3);
      q += reactive(e.p4, e.f4);
      q += reactive(e.p5, e.f5);
      q += reactive(e.p6, e.f6);
      q += reactive(e.p7, e.f7);
      q += reactive(e.p8, e.f8);
      q += reactive(e.p9, e.f9);
      q += reactive(e.p10, e.f10);
      q += reactive(e.p11, e.f11);
      q += reactive(e.p12, e.f12);
      q += reactive(e.p13, e.f13);
      q += reactive(e.p14, e.f14);
      q += reactive(e.p15, e.f15);
      q += reactive(e.p16, e.f16);
      q += reactive(e.p17, e.f17);
      q += reactive(e.p18, e.f18);
      q += reactive(e.p19, e.f19);
      q += reactive(e.p20, e.f20);
      q += reactive(e.p21, e.f21);
      q += reactive(e.p22, e.f22);
      q += reactive(e.p23, e.f23);
      q += reactive(e.p24, e.f24);
      q += reactive(e.p25, e.f25);
      q += reactive(e.p26, e.f26);
      q += reactive(e.p27, e.f27);
      q += reactive(e.p28, e.f28);
      q += reactive(e.p29, e.f29);
      q += reactive(e.p30, e.f30);
      q += reactive(e.p31, e.f31);
      q += reactive(e.p32, e.f32);
      const qNet = q - CAPACITOR_KVAR * bankShare;
      return jitter(v["Active Power"] / Math.hypot(v["Active Power"], qNet), 0.002);
    },
  },
});

// Current (A) = P / (sqrt(3) x V x PF)
const currentGen: Gen = {
  formula: {
    sources: ["Active Power", "Power Factor"],
    fn: (v) => (v["Power Factor"] <= 0 ? 0 : (v["Active Power"] * 1000) / (Math.sqrt(3) * V_NOMINAL * v["Power Factor"])),
  },
};

// Voltage (V): nominal, falling with the bus current. `extraSag` = bad contact / failing breaker
const voltageGen = (extraSag = 0): Gen => ({
  formula: {
    sources: ["Current"],
    fn: (v) => jitter(V_NOMINAL * (1 - (VOLTAGE_SAG + extraSag) * (v["Current"] / I_BUS)), 0.004),
  },
});

// Energy over the period = average power x hours in the period
const ENERGY_GEN: Gen = {
  formula: { sources: ["Active Power"], fn: (v, m) => (v["Active Power"] * m) / 60 }, // kWh
};

// Busbar temperature = ambient + rise ~ I^2. `extraC` = heat of a loose / oxidised joint or a worn contactor
const tempGen = (extraC = 0): Gen => ({
  formula: {
    sources: ["Current"],
    fn: (v) => AMBIENT + RISE_RATED * (v["Current"] / I_BUS) ** 2 + (v["Current"] > 1 ? extraC : 0),
    noise: true,
  },
});

// Time balance: Operating + Idle = the whole period (always exact)
const IDLE_GEN: Gen = {
  formula: { sources: ["Operating Time"], fn: (v, m) => m - v["Operating Time"] },
};

// Lubricant level (%) - a level, it does not depend on the other measurements
const lubeGen = (lo: number, hi: number): Gen => ({ random: [lo, hi] });

/* ================================================================== */
/* The measurements. ORDER MATTERS: a measurement is calculated after   */
/* the ones it uses (same order as the report is evaluated)             */
/* ================================================================== */

export const electricalDistributionDefs: Def[] = [
  { name: "Operating Time", unit: "min", amount: true, realism: [0.0, 0.05], range: [0, 60, 60], gen: opGen() },
  { name: "Idle Time", unit: "min", amount: true, realism: [0, 0], range: [0, 60, 0], gen: IDLE_GEN },
  { name: "Active Power", unit: "kW", realism: [0.5, 2], range: [0, 2000, 650], gen: powerGen() },
  { name: "Power Factor", unit: "", realism: [0.002, 0.01], range: [0, 1, 0.95], gen: pfGen() },
  { name: "Current", unit: "A", realism: [0.5, 2], range: [0, 2500, 1000], gen: currentGen },
  { name: "Voltage", unit: "V", realism: [0.5, 2], range: [0, 500, 395], gen: voltageGen() },
  { name: "Active Energy", unit: "kWh", amount: true, realism: [0, 0], range: [0, 2000, 650], gen: ENERGY_GEN },
  { name: "Temperature", unit: "°C", realism: [0.1, 0.5], range: [10, 120, 45], gen: tempGen() },
];

/* ================================================================== */
/* Everything is built for a chosen period (minutes)                   */
/* ================================================================== */

export function createElectricalDistributionSet(durationMinutes = 60): ScenarioSet {
  const S = (Identity: Identity, mode: ScenarioCategory, defs: Def[]): Scenario =>
    buildScenario(Identity, mode, defs, durationMinutes);

  const measurements: Measurement[] = buildMeasurements(
    electricalDistributionDefs, MEASUREMENT_ID_BY_NAME, durationMinutes
  );

  /* ---------------- Operating (OPM-65 / OPM-66) ---------------- */
  // Stopped: everything is 0, except the things that are a LEVEL or the room itself:
  // temperature = workshop, noise = workshop background, lubricant level stays where it was,
  // and the mains voltage (measured at the incomer). While the board is isolated for the work there is no
  // reading from the machines, only the mains voltage of the incoming supply and the room temperature.
  const stoppedDefs = (patches: Patches = {}): Def[] =>
    derive(
      electricalDistributionDefs.map((d): Def => ({ ...d, range: [0, d.range[1], 0], gen: { fixed: 0 } })),
      {
        "Idle Time": { gen: { fixed: 60 } },
        Voltage: { range: [0, 500, V_NOMINAL], gen: { random: [V_NOMINAL * 0.985, V_NOMINAL * 1.01] } },
        Temperature: { range: [10, 120, AMBIENT], gen: { random: [AMBIENT - 3, AMBIENT + 2] } },
        ...patches,
      }
    );

  const operating: Scenario[] = [
    S(ElectricalDistribution_OperatingModeIdentity.ON, ScenarioCategory.Normal, electricalDistributionDefs),
    S(ElectricalDistribution_OperatingModeIdentity.Stop, ScenarioCategory.Stopped, stoppedDefs()),
  ];

  /* ---------------- Failures (F-163 .. F-165) ----------------
     Degraded operation: only the real cause is changed (running ability, speed, friction, heat,
     noise, defect rates, lubricant ...). Power, energy, idle time, production, scrap ... follow
     from the equations, and the output can never exceed what the previous machine delivered. */
  const failures: Scenario[] = [
    // F-163 Busbar Connection Loosening
    // loosening busbar connection: contact resistance, a hot joint, extra losses, a little more voltage drop
    S(ElectricalDistribution_FailureIdentity.BusbarConnectionLoosening, ScenarioCategory.Failure, derive(electricalDistributionDefs, {
      "Active Power": { gen: powerGen(0.01) },
      "Voltage": { gen: voltageGen(0.01) },
      "Temperature": { gen: tempGen(22) },
    })),

    // F-164 Capacitor Degradation
    // capacitor degradation: the bank has lost about 60 % of its kvar, the power factor falls, so the current for the same power rises
    S(ElectricalDistribution_FailureIdentity.CapacitorDegradation, ScenarioCategory.Failure, derive(electricalDistributionDefs, {
      "Power Factor": { gen: pfGen(0.4) },
    })),

    // F-165 Energy Meter Drift
    // energy meter drift: the meter reads 4 % high (the real load is unchanged)
    S(ElectricalDistribution_FailureIdentity.EnergyMeterDrift, ScenarioCategory.Failure, derive(electricalDistributionDefs, {
      "Active Power": { gen: powerGen(0, 0.04) },
    })),
  ];

  /* ---------------- Breakdowns (F-166 .. F-167) ----------------
     Still "running" but clearly on its way to a complete stop: it can only work for a small part
     of the time, so the output collapses (and the machine in front of it backs up). */
  const breakdowns: Scenario[] = [
    // F-166 Circuit Breaker Failure
    // circuit breaker failure: the main breaker trips repeatedly, the board is dead for a large part of the period, contacts overheat
    S(ElectricalDistribution_BreakdownIdentity.CircuitBreakerFailure, ScenarioCategory.Breakdown, derive(electricalDistributionDefs, {
      "Operating Time": { gen: opGen([0.3, 0.5]) },
      "Voltage": { gen: voltageGen(0.02) },
      "Temperature": { gen: tempGen(25) },
    })),

    // F-167 Contactor Failure
    // contactor failure: contacts weld / chatter, interruptions, hot contactor, voltage dips
    S(ElectricalDistribution_BreakdownIdentity.ContactorFailure, ScenarioCategory.Breakdown, derive(electricalDistributionDefs, {
      "Operating Time": { gen: opGen([0.5, 0.7]) },
      "Voltage": { gen: voltageGen(0.015) },
      "Temperature": { gen: tempGen(18) },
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

    };
  };

  const CORRECTIVE = ScenarioCategory.Corrective;
  const PREVENTIVE = ScenarioCategory.Preventive;
  const CM = ElectricalDistribution_CorrectiveMaintenanceIdentity;
  const PM = ElectricalDistribution_PreventiveMaintenanceIdentity;

  /* ---------------- Corrective (CM-163 .. CM-167) ---------------- */
  const corrective: Scenario[] = [
    // CM-163 Busbar connection cleaning and tightening - board isolated (energy off for the work)
    S(CM.BusbarConnectionCleaningAndTightening, CORRECTIVE, stoppedDefs()),
    // CM-164 Power capacitor replacement - board isolated
    S(CM.PowerCapacitorReplacement, CORRECTIVE, stoppedDefs()),
    // CM-165 Energy meter calibration or replacement - board isolated
    S(CM.EnergyMeterCalibrationOrReplacement, CORRECTIVE, stoppedDefs()),
    // CM-166 Circuit breaker replacement - board isolated
    S(CM.CircuitBreakerReplacement, CORRECTIVE, stoppedDefs()),
    // CM-167 Contactor replacement - board isolated
    S(CM.ContactorReplacement, CORRECTIVE, stoppedDefs()),
  ];

  /* ---------------- Preventive (PM-161 .. PM-165, frequencies as in the database) ---------------- */
  const preventive: Scenario[] = [
    // PM-161 Busbar thermal inspection - board isolated
    S(PM.BusbarThermalInspection, PREVENTIVE, stoppedDefs()),
    // PM-162 Power capacitor inspection - board isolated
    S(PM.PowerCapacitorInspection, PREVENTIVE, stoppedDefs()),
    // PM-163 Energy meter inspection - board isolated
    S(PM.EnergyMeterInspection, PREVENTIVE, stoppedDefs()),
    // PM-164 Main circuit breaker test - board isolated
    S(PM.MainCircuitBreakerTest, PREVENTIVE, stoppedDefs()),
    // PM-165 Panel cooling fan inspection - board isolated
    S(PM.PanelCoolingFanInspection, PREVENTIVE, stoppedDefs()),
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

const defaultSet = createElectricalDistributionSet(60);

export const ElectricalDistribution_Measurements       : Measurement[] = defaultSet.measurements;
export const ElectricalDistribution_OperatingScenarios : Scenario[]    = defaultSet.operating;
export const ElectricalDistribution_FailureScenarios   : Scenario[]    = defaultSet.failures;
export const ElectricalDistribution_BreakdownScenarios : Scenario[]    = defaultSet.breakdowns;
export const ElectricalDistribution_CorrectiveScenarios: Scenario[]    = defaultSet.corrective;
export const ElectricalDistribution_PreventiveScenarios: Scenario[]    = defaultSet.preventive;
export const ElectricalDistribution_AllScenarios: Scenario[]           = defaultSet.all;

/* ---------------- Lists (id + name, linked to the scenarios by ID) ---------------- */

export function Create_ElectricalDistribution_OperatingModes(scenarios: Scenario[]): OperatingMode[] {
  return scenarios.map((s) => ({ Identity: s.Identity }));
}

// Fault <-> corrective maintenance are linked by ID (see FAULT_TO_CORRECTIVE in Names.ts)
export function Create_ElectricalDistribution_Failures(scenarios: Scenario[]): Failure[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as FailureID],
  }));
}

export function Create_ElectricalDistribution_Breakdowns(scenarios: Scenario[]): Breakdown[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    maintenance: FAULT_TO_CORRECTIVE[s.Identity.id as BreakdownID],
  }));
}

export function Create_ElectricalDistributionCorrective_Maintenances(scenarios: Scenario[]): CorrectiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    failureID: CORRECTIVE_TO_FAULT[s.Identity.id as keyof typeof CORRECTIVE_TO_FAULT],
  }));
}

export function Create_ElectricalDistributionPreventive_Maintenances(scenarios: Scenario[]): PreventiveMaintenance[] {
  return scenarios.map((s) => ({
    Identity: s.Identity,
    frequency: ElectricalDistribution_PM_FREQUENCY[s.Identity.id as PreventiveMaintenanceID],
  }));
}

/* ================================================================== */
/* Report column order                                                 */
/* ================================================================== */

export const REPORT_ORDER: MeasurementsName[] = [
  "Operating Time",
  "Idle Time",
  "Temperature",
  "Active Energy",
  "Active Power",
  "Voltage",
  "Current",
  "Power Factor",
];
