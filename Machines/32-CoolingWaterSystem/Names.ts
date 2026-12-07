import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Cooling Water System (M-32) - measurements                         */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-512", name: "Operating Time" },
  IdleTime:                  { id: "MO-513", name: "Idle Time" },
  Temperature:               { id: "MO-514", name: "Temperature" },
  VibrationVelocity:         { id: "MO-515", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-516", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-517", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-518", name: "Active Energy" },
  ActivePower:               { id: "MO-519", name: "Active Power" },
  Voltage:                   { id: "MO-520", name: "Voltage" },
  Current:                   { id: "MO-521", name: "Current" },
  PowerFactor:               { id: "MO-522", name: "Power Factor" },
  Pressure:                  { id: "MO-523", name: "Pressure" },
  WaterConsumption:          { id: "MO-524", name: "Water Consumption" },
  CoolingWaterFlow:          { id: "MO-525", name: "Cooling Water Flow" },
} as const;

export type MeasurementType = IdentityOf<typeof MeasurementIdentity>;
export type MeasurementsName = MeasurementType["name"];
export type MeasurementID = MeasurementType["id"];

export const MEASUREMENT_ID_BY_NAME = Object.fromEntries(
  Object.values(MeasurementIdentity).map((m) => [m.name, m.id])
) as Record<MeasurementsName, MeasurementID>;

/* ================================================================== */
/* Operating modes                                                    */
/* ================================================================== */

export const CoolingWater_OperatingModeIdentity = {
  Stop: { id: "OPM-63", name: "Stop" },
  ON:   { id: "OPM-64", name: "ON" },
} as const;

export type CoolingWaterOperatingModeType =
  IdentityOf<typeof CoolingWater_OperatingModeIdentity>;

export type OperatingModeID = CoolingWaterOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const CoolingWater_FailureIdentity = {
  WaterFilterClogging: {
    id: "F-158",
    name: "Water Filter Clogging",
  },
  HeatExchangerFouling: {
    id: "F-159",
    name: "Heat Exchanger Fouling",
  },
  TemperatureSensorDrift: {
    id: "F-160",
    name: "Temperature Sensor Drift",
  },
} as const;

export type FailureType = IdentityOf<typeof CoolingWater_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const CoolingWater_BreakdownIdentity = {
  PumpSealLeakage: {
    id: "F-161",
    name: "Pump Seal Leakage",
  },
  CoolingFanMotorFailure: {
    id: "F-162",
    name: "Cooling Fan Motor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof CoolingWater_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const CoolingWater_CorrectiveMaintenanceIdentity = {
  WaterFilterCartridgeReplacement: {
    id: "CM-158",
    name: "Water Filter Cartridge Replacement",
  },
  HeatExchangerChemicalCleaning: {
    id: "CM-159",
    name: "Heat Exchanger Chemical Cleaning",
  },
  TemperatureSensorReplacementAndCalibration: {
    id: "CM-160",
    name: "Temperature Sensor Replacement and Calibration",
  },
  PumpMechanicalSealReplacement: {
    id: "CM-161",
    name: "Pump Mechanical Seal Replacement",
  },
  CoolingFanMotorReplacement: {
    id: "CM-162",
    name: "Cooling Fan Motor Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof CoolingWater_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-158": "CM-158",
  "F-159": "CM-159",
  "F-160": "CM-160",
  "F-161": "CM-161",
  "F-162": "CM-162",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-158": "F-158",
  "CM-159": "F-159",
  "CM-160": "F-160",
  "CM-161": "F-161",
  "CM-162": "F-162",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const CoolingWater_PreventiveMaintenanceIdentity = {
  WaterFilterInspection: {
    id: "PM-156",
    name: "Water Filter Inspection",
  },
  HeatExchangerInspectionAndCleaning: {
    id: "PM-157",
    name: "Heat Exchanger Inspection and Cleaning",
  },
  TemperatureSensorInspection: {
    id: "PM-158",
    name: "Temperature Sensor Inspection",
  },
  CirculationPumpInspection: {
    id: "PM-159",
    name: "Circulation Pump Inspection",
  },
  CoolingFanInspection: {
    id: "PM-160",
    name: "Cooling Fan Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof CoolingWater_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const CoolingWater_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-156": 7, // Every 7 days
  "PM-157": 90, // Every 90 days
  "PM-158": 30, // Every 30 days
  "PM-159": 7, // Every 7 days
  "PM-160": 30, // Every 30 days
};


/* ================================================================== */
/* Database data (texts, components, failure modes with their root cause, effect and corrective action, preventive, IO notes) */
/* ================================================================== */
/* ================================================================== */
/* Database data of this machine: the ONE place for it.               */
/* Excel tables written from here (Core/DatabaseTables.ts): Machine,   */
/* Components, Failure_Modes, Corrective_Maintenance_Mode,             */
/* Preventive_Maintenance_Mode, Machine_Operational_IO.                */
/* A failure mode keeps its own details together: root cause, effect   */
/* and the corrective maintenance that fixes it. Operating modes and   */
/* operating-mode values come from this machine's Names.ts / Scenarios.ts. */
/* null = not written yet. Texts for M-1..M-3 and part of M-4/M-5 come from the user's Excel; everything else was GENERATED (see MODIFICATIONS.md). */
/* ================================================================== */

export const DATA: MachineData = {
  machine: {"id": "M-32", "name": "Cooling Water System", "category": "Utilities", "type": "Cooling Equipment", "task": "توفير مياه التبريد للماكينات والأفران."},
  components: [
    {"id": "CD-226", "categoryId": "CC-1", "name": "Water Filter", "description": "تنقية مياه التبريد"},
    {"id": "CD-227", "categoryId": "CC-1", "name": "Heat Exchanger", "description": "نقل الحرارة من المياه"},
    {"id": "CD-228", "categoryId": "CC-6", "name": "Temperature Sensor", "description": "قياس درجة حرارة المياه"},
    {"id": "CD-229", "categoryId": "CC-1", "name": "Circulation Pump", "description": "تدوير مياه التبريد"},
    {"id": "CD-230", "categoryId": "CC-2", "name": "Cooling Fan", "description": "تبريد المياه"},
    {"id": "CD-231", "categoryId": "CC-5", "name": "Control Panel", "description": "التحكم في النظام"},
    {"id": "CD-232", "categoryId": "CC-3", "name": "Control Valve", "description": "التحكم في تدفق المياه"},
  ],
  failureModes: [
    {"id": "F-158", "componentId": "CD-226", "rootCause": "تراكم الشوائب", "kind": "Degradation", "failureMode": "Water Filter Clogging", "effect": "انخفاض تدفق المياه وارتفاع الحرارة", "corrective": {"id": "CM-158", "activity": "استبدال خرطوشة المرشح"}},
    {"id": "F-159", "componentId": "CD-227", "rootCause": "تكوّن الترسبات على الأسطح", "kind": "Degradation", "failureMode": "Heat Exchanger Fouling", "effect": "انخفاض كفاءة التبريد", "corrective": {"id": "CM-159", "activity": "تنظيف المبادل الحراري كيميائيًا"}},
    {"id": "F-160", "componentId": "CD-228", "rootCause": "الانحراف في القراءة", "kind": "Degradation", "failureMode": "Temperature Sensor Drift", "effect": "تحكم غير صحيح في درجة الحرارة", "corrective": {"id": "CM-160", "activity": "استبدال الحساس ومعايرته"}},
    {"id": "F-161", "componentId": "CD-229", "rootCause": "تآكل الغطاء الميكانيكي", "kind": "Breakdown", "failureMode": "Pump Seal Leakage", "effect": "تسريب المياه وانخفاض الضغط", "corrective": {"id": "CM-161", "activity": "استبدال الغطاء الميكانيكي للمضخة"}},
    {"id": "F-162", "componentId": "CD-230", "rootCause": "ارتفاع الحرارة أو تلف كرسي التحميل", "kind": "Breakdown", "failureMode": "Cooling Fan Motor Failure", "effect": "ضعف التبريد وارتفاع حرارة المياه", "corrective": {"id": "CM-162", "activity": "استبدال محرك مروحة التبريد"}},
  ],
  preventive: [
    {"id": "PM-156", "frequency": 15, "unit": "Day", "activity": "فحص مرشح المياه", "componentId": "CD-226"},
    {"id": "PM-157", "frequency": 90, "unit": "Day", "activity": "فحص المبادل الحراري وتنظيفه", "componentId": "CD-227"},
    {"id": "PM-158", "frequency": 30, "unit": "Day", "activity": "فحص حساس الحرارة", "componentId": "CD-228"},
    {"id": "PM-159", "frequency": 15, "unit": "Day", "activity": "فحص مضخة التدوير", "componentId": "CD-229"},
    {"id": "PM-160", "frequency": 30, "unit": "Day", "activity": "فحص مروحة التبريد", "componentId": "CD-230"},
  ],
  io: [
    {"id": "MO-512", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-513", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-514", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-515", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-516", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-517", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-518", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-519", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-520", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-521", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-522", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-523", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-524", "specId": "MS-14", "notes": "لقياس كمية المياه المستهلكة."},
    {"id": "MO-525", "specId": "MS-83", "notes": "لقياس تدفق مياه التبريد."},
  ],
};
