import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Air Dryer & Filters (M-31) - measurements                          */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-499", name: "Operating Time" },
  IdleTime:                  { id: "MO-500", name: "Idle Time" },
  Temperature:               { id: "MO-501", name: "Temperature" },
  VibrationVelocity:         { id: "MO-502", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-503", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-504", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-505", name: "Active Energy" },
  ActivePower:               { id: "MO-506", name: "Active Power" },
  Voltage:                   { id: "MO-507", name: "Voltage" },
  Current:                   { id: "MO-508", name: "Current" },
  PowerFactor:               { id: "MO-509", name: "Power Factor" },
  Pressure:                  { id: "MO-510", name: "Pressure" },
  DewPoint:                  { id: "MO-511", name: "Dew Point" },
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

export const AirDryerFilters_OperatingModeIdentity = {
  Stop: { id: "OPM-61", name: "Stop" },
  ON:   { id: "OPM-62", name: "ON" },
} as const;

export type AirDryerFiltersOperatingModeType =
  IdentityOf<typeof AirDryerFilters_OperatingModeIdentity>;

export type OperatingModeID = AirDryerFiltersOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const AirDryerFilters_FailureIdentity = {
  FilterClogging: {
    id: "F-153",
    name: "Filter Clogging",
  },
  DewPointSensorDrift: {
    id: "F-154",
    name: "Dew Point Sensor Drift",
  },
  DrainValveClogging: {
    id: "F-155",
    name: "Drain Valve Clogging",
  },
} as const;

export type FailureType = IdentityOf<typeof AirDryerFilters_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const AirDryerFilters_BreakdownIdentity = {
  RefrigerantCompressorFailure: {
    id: "F-156",
    name: "Refrigerant Compressor Failure",
  },
  RefrigerantLeakage: {
    id: "F-157",
    name: "Refrigerant Leakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof AirDryerFilters_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const AirDryerFilters_CorrectiveMaintenanceIdentity = {
  FilterElementReplacement: {
    id: "CM-153",
    name: "Filter Element Replacement",
  },
  DewPointSensorCleaningAndCalibration: {
    id: "CM-154",
    name: "Dew Point Sensor Cleaning and Calibration",
  },
  DrainValveCleaningAndReplacement: {
    id: "CM-155",
    name: "Drain Valve Cleaning and Replacement",
  },
  RefrigerantCompressorInspectionAndReplacement: {
    id: "CM-156",
    name: "Refrigerant Compressor Inspection and Replacement",
  },
  RefrigerantLeakRepairAndRecharge: {
    id: "CM-157",
    name: "Refrigerant Leak Repair and Recharge",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof AirDryerFilters_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-153": "CM-153",
  "F-154": "CM-154",
  "F-155": "CM-155",
  "F-156": "CM-156",
  "F-157": "CM-157",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-153": "F-153",
  "CM-154": "F-154",
  "CM-155": "F-155",
  "CM-156": "F-156",
  "CM-157": "F-157",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const AirDryerFilters_PreventiveMaintenanceIdentity = {
  FilterDifferentialPressureInspection: {
    id: "PM-151",
    name: "Filter Differential Pressure Inspection",
  },
  DewPointSensorInspection: {
    id: "PM-152",
    name: "Dew Point Sensor Inspection",
  },
  DrainValveInspection: {
    id: "PM-153",
    name: "Drain Valve Inspection",
  },
  HeatExchangerCleaning: {
    id: "PM-154",
    name: "Heat Exchanger Cleaning",
  },
  RefrigerantCompressorInspection: {
    id: "PM-155",
    name: "Refrigerant Compressor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof AirDryerFilters_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const AirDryerFilters_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-151": 7, // Every 7 days
  "PM-152": 30, // Every 30 days
  "PM-153": 1, // Every day
  "PM-154": 30, // Every 30 days
  "PM-155": 90, // Every 90 days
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
  machine: {"id": "M-31", "name": "Air Dryer & Filters", "category": "Utilities", "type": "Utility Equipment", "task": "تجفيف الهواء المضغوط وتنقيته قبل توزيعه على الماكينات."},
  components: [
    {"id": "CD-219", "categoryId": "CC-1", "name": "Air Filters", "description": "تنقية الهواء المضغوط"},
    {"id": "CD-220", "categoryId": "CC-6", "name": "Dew Point Sensor", "description": "قياس نقطة الندى"},
    {"id": "CD-221", "categoryId": "CC-3", "name": "Drain Valve", "description": "تصريف المياه المتكثفة"},
    {"id": "CD-222", "categoryId": "CC-2", "name": "Refrigerant Compressor", "description": "ضغط وسيط التبريد"},
    {"id": "CD-223", "categoryId": "CC-1", "name": "Heat Exchanger", "description": "تبريد وتجفيف الهواء"},
    {"id": "CD-224", "categoryId": "CC-5", "name": "Dryer Controller", "description": "التحكم في عملية التجفيف"},
    {"id": "CD-225", "categoryId": "CC-2", "name": "Condenser Fan", "description": "تبريد المكثف"},
  ],
  failureModes: [
    {"id": "F-153", "componentId": "CD-219", "rootCause": "تراكم الزيوت والشوائب", "kind": "Degradation", "failureMode": "Filter Clogging", "effect": "انخفاض الضغط وانخفاض جودة الهواء", "corrective": {"id": "CM-153", "activity": "استبدال عنصر المرشح"}},
    {"id": "F-154", "componentId": "CD-220", "rootCause": "الانحراف في المعايرة", "kind": "Degradation", "failureMode": "Dew Point Sensor Drift", "effect": "قراءة خاطئة لجودة الهواء", "corrective": {"id": "CM-154", "activity": "تنظيف الحساس ومعايرته"}},
    {"id": "F-155", "componentId": "CD-221", "rootCause": "انسداد الصمام بالشوائب", "kind": "Degradation", "failureMode": "Drain Valve Clogging", "effect": "تراكم الماء وانخفاض جودة الهواء", "corrective": {"id": "CM-155", "activity": "تنظيف الصمام واستبداله"}},
    {"id": "F-156", "componentId": "CD-222", "rootCause": "ارتفاع الحرارة أو التآكل", "kind": "Breakdown", "failureMode": "Refrigerant Compressor Failure", "effect": "توقف التجفيف وارتفاع نقطة الندى", "corrective": {"id": "CM-156", "activity": "فحص ضاغط التبريد واستبداله"}},
    {"id": "F-157", "componentId": "CD-222", "rootCause": "تلف الوصلات أو التآكل", "kind": "Breakdown", "failureMode": "Refrigerant Leakage", "effect": "نقص وسيط التبريد وانخفاض كفاءة التجفيف", "corrective": {"id": "CM-157", "activity": "إصلاح التسريب وإعادة الشحن"}},
  ],
  preventive: [
    {"id": "PM-151", "frequency": 15, "unit": "Day", "activity": "فحص الضغط التفاضلي للمرشحات", "componentId": "CD-219"},
    {"id": "PM-152", "frequency": 30, "unit": "Day", "activity": "فحص حساس نقطة الندى", "componentId": "CD-220"},
    {"id": "PM-153", "frequency": 15, "unit": "Day", "activity": "فحص صمام التصريف", "componentId": "CD-221"},
    {"id": "PM-154", "frequency": 30, "unit": "Day", "activity": "تنظيف المبادل الحراري", "componentId": "CD-223"},
    {"id": "PM-155", "frequency": 90, "unit": "Day", "activity": "فحص ضاغط التبريد", "componentId": "CD-222"},
  ],
  io: [
    {"id": "MO-499", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-500", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-501", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-502", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-503", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-504", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-505", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-506", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-507", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-508", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-509", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-510", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-511", "specId": "MS-82", "notes": "لقياس نقطة الندى للهواء المضغوط."},
  ],
};
