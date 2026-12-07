import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Exhaust & Ventilation System (M-35) - measurements                 */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-540", name: "Operating Time" },
  IdleTime:                  { id: "MO-541", name: "Idle Time" },
  Temperature:               { id: "MO-542", name: "Temperature" },
  VibrationVelocity:         { id: "MO-543", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-544", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-545", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-546", name: "Active Energy" },
  ActivePower:               { id: "MO-547", name: "Active Power" },
  Voltage:                   { id: "MO-548", name: "Voltage" },
  Current:                   { id: "MO-549", name: "Current" },
  PowerFactor:               { id: "MO-550", name: "Power Factor" },
  Pressure:                  { id: "MO-551", name: "Pressure" },
  AirFlowRate:               { id: "MO-552", name: "Air Flow Rate" },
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

export const ExhaustVentilation_OperatingModeIdentity = {
  Stop: { id: "OPM-69", name: "Stop" },
  ON:   { id: "OPM-70", name: "ON" },
} as const;

export type ExhaustVentilationOperatingModeType =
  IdentityOf<typeof ExhaustVentilation_OperatingModeIdentity>;

export type OperatingModeID = ExhaustVentilationOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const ExhaustVentilation_FailureIdentity = {
  FilterBankClogging: {
    id: "F-173",
    name: "Filter Bank Clogging",
  },
  DriveBeltWear: {
    id: "F-174",
    name: "Drive Belt Wear",
  },
  ImpellerImbalance: {
    id: "F-175",
    name: "Impeller Imbalance",
  },
} as const;

export type FailureType = IdentityOf<typeof ExhaustVentilation_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const ExhaustVentilation_BreakdownIdentity = {
  FanBearingFailure: {
    id: "F-176",
    name: "Fan Bearing Failure",
  },
  FanMotorFailure: {
    id: "F-177",
    name: "Fan Motor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof ExhaustVentilation_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const ExhaustVentilation_CorrectiveMaintenanceIdentity = {
  ExhaustFilterReplacement: {
    id: "CM-173",
    name: "Exhaust Filter Replacement",
  },
  DriveBeltReplacementAndAlignment: {
    id: "CM-174",
    name: "Drive Belt Replacement and Alignment",
  },
  FanImpellerCleaningAndBalancing: {
    id: "CM-175",
    name: "Fan Impeller Cleaning and Balancing",
  },
  FanBearingReplacement: {
    id: "CM-176",
    name: "Fan Bearing Replacement",
  },
  FanMotorInspectionAndRepair: {
    id: "CM-177",
    name: "Fan Motor Inspection and Repair",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof ExhaustVentilation_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-173": "CM-173",
  "F-174": "CM-174",
  "F-175": "CM-175",
  "F-176": "CM-176",
  "F-177": "CM-177",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-173": "F-173",
  "CM-174": "F-174",
  "CM-175": "F-175",
  "CM-176": "F-176",
  "CM-177": "F-177",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const ExhaustVentilation_PreventiveMaintenanceIdentity = {
  FilterBankInspection: {
    id: "PM-171",
    name: "Filter Bank Inspection",
  },
  DriveBeltInspection: {
    id: "PM-172",
    name: "Drive Belt Inspection",
  },
  FanVibrationInspection: {
    id: "PM-173",
    name: "Fan Vibration Inspection",
  },
  FanBearingLubrication: {
    id: "PM-174",
    name: "Fan Bearing Lubrication",
  },
  FanMotorInspection: {
    id: "PM-175",
    name: "Fan Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof ExhaustVentilation_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const ExhaustVentilation_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-171": 30, // Every 30 days
  "PM-172": 30, // Every 30 days
  "PM-173": 7, // Every 7 days
  "PM-174": 30, // Every 30 days
  "PM-175": 30, // Every 30 days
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
  machine: {"id": "M-35", "name": "Exhaust & Ventilation System", "category": "Utilities", "type": "Ventilation Equipment", "task": "سحب الأبخرة والهواء الساخن من منطقة الإنتاج وتجديد الهواء."},
  components: [
    {"id": "CD-247", "categoryId": "CC-1", "name": "Filter Bank", "description": "تنقية الهواء المسحوب"},
    {"id": "CD-248", "categoryId": "CC-7", "name": "Drive Belt", "description": "نقل الحركة للمروحة"},
    {"id": "CD-249", "categoryId": "CC-1", "name": "Fan Impeller", "description": "تحريك الهواء"},
    {"id": "CD-250", "categoryId": "CC-7", "name": "Fan Bearing", "description": "دعم عمود المروحة"},
    {"id": "CD-251", "categoryId": "CC-2", "name": "Fan Motor", "description": "تشغيل المروحة"},
    {"id": "CD-252", "categoryId": "CC-6", "name": "Vibration Sensor", "description": "مراقبة الاهتزاز"},
    {"id": "CD-253", "categoryId": "CC-5", "name": "Drive Controller", "description": "التحكم في السرعة"},
  ],
  failureModes: [
    {"id": "F-173", "componentId": "CD-247", "rootCause": "تراكم الأتربة", "kind": "Degradation", "failureMode": "Filter Bank Clogging", "effect": "انخفاض تدفق الهواء", "corrective": {"id": "CM-173", "activity": "استبدال المرشحات"}},
    {"id": "F-174", "componentId": "CD-248", "rootCause": "الاحتكاك والتقادم", "kind": "Degradation", "failureMode": "Drive Belt Wear", "effect": "انزلاق الحزام وانخفاض التدفق", "corrective": {"id": "CM-174", "activity": "استبدال الحزام وضبط المحاذاة"}},
    {"id": "F-175", "componentId": "CD-249", "rootCause": "تراكم الأتربة على الريش", "kind": "Degradation", "failureMode": "Impeller Imbalance", "effect": "اهتزاز ومشاكل في الاتزان", "corrective": {"id": "CM-175", "activity": "تنظيف الريش وموازنتها"}},
    {"id": "F-176", "componentId": "CD-250", "rootCause": "نقص التشحيم", "kind": "Breakdown", "failureMode": "Fan Bearing Failure", "effect": "اهتزاز وضوضاء", "corrective": {"id": "CM-176", "activity": "استبدال كرسي التحميل"}},
    {"id": "F-177", "componentId": "CD-251", "rootCause": "ارتفاع الحرارة", "kind": "Breakdown", "failureMode": "Fan Motor Failure", "effect": "توقف المروحة", "corrective": {"id": "CM-177", "activity": "فحص المحرك وإصلاحه"}},
  ],
  preventive: [
    {"id": "PM-171", "frequency": 30, "unit": "Day", "activity": "فحص بنك المرشحات", "componentId": "CD-247"},
    {"id": "PM-172", "frequency": 30, "unit": "Day", "activity": "فحص حزام الدفع", "componentId": "CD-248"},
    {"id": "PM-173", "frequency": 15, "unit": "Day", "activity": "فحص اهتزاز المروحة", "componentId": "CD-249"},
    {"id": "PM-174", "frequency": 30, "unit": "Day", "activity": "تشحيم كرسي تحميل المروحة", "componentId": "CD-250"},
    {"id": "PM-175", "frequency": 30, "unit": "Day", "activity": "فحص محرك المروحة", "componentId": "CD-251"},
  ],
  io: [
    {"id": "MO-540", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-541", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-542", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-543", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-544", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-545", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-546", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-547", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-548", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-549", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-550", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-551", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-552", "specId": "MS-81", "notes": "لقياس معدل تدفق الهواء."},
  ],
};
