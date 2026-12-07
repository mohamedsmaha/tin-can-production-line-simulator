import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* External Coating Machine (M-14) - measurements                     */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-229", name: "Operating Time" },
  IdleTime:                  { id: "MO-230", name: "Idle Time" },
  Temperature:               { id: "MO-231", name: "Temperature" },
  VibrationVelocity:         { id: "MO-232", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-233", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-234", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-235", name: "Active Energy" },
  ActivePower:               { id: "MO-236", name: "Active Power" },
  Voltage:                   { id: "MO-237", name: "Voltage" },
  Current:                   { id: "MO-238", name: "Current" },
  PowerFactor:               { id: "MO-239", name: "Power Factor" },
  TotalProduction:           { id: "MO-240", name: "Total Production" },
  RejectedProduction:        { id: "MO-241", name: "Rejected Production" },
  ActualProductionSpeed:     { id: "MO-242", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-243", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-244", name: "Changeover Time" },
  Pressure:                  { id: "MO-245", name: "Pressure" },
  CompressedAirConsumption:  { id: "MO-246", name: "Compressed Air Consumption" },
  LacquerConsumption:        { id: "MO-247", name: "Lacquer Consumption" },
  CoatingWeight:             { id: "MO-248", name: "Coating Weight" },
  GrossProduction:           { id: "MO-564", name: "Gross Production" },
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

export const ExternalCoating_OperatingModeIdentity = {
  Stop: { id: "OPM-27", name: "Stop" },
  ON:   { id: "OPM-28", name: "ON" },
} as const;

export type ExternalCoatingOperatingModeType =
  IdentityOf<typeof ExternalCoating_OperatingModeIdentity>;

export type OperatingModeID = ExternalCoatingOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const ExternalCoating_FailureIdentity = {
  SprayGunClogging: {
    id: "F-068",
    name: "Spray Gun Clogging",
  },
  FilterClogging: {
    id: "F-069",
    name: "Filter Clogging",
  },
  PressureSensorDrift: {
    id: "F-070",
    name: "Pressure Sensor Drift",
  },
} as const;

export type FailureType = IdentityOf<typeof ExternalCoating_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const ExternalCoating_BreakdownIdentity = {
  LacquerPumpFailure: {
    id: "F-071",
    name: "Lacquer Pump Failure",
  },
  ExtractionFanMotorFailure: {
    id: "F-072",
    name: "Extraction Fan Motor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof ExternalCoating_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const ExternalCoating_CorrectiveMaintenanceIdentity = {
  SprayGunCleaningAndReplacement: {
    id: "CM-068",
    name: "Spray Gun Cleaning and Replacement",
  },
  LacquerFilterReplacement: {
    id: "CM-069",
    name: "Lacquer Filter Replacement",
  },
  PressureSensorCleaningAndCalibration: {
    id: "CM-070",
    name: "Pressure Sensor Cleaning and Calibration",
  },
  LacquerPumpOverhaul: {
    id: "CM-071",
    name: "Lacquer Pump Overhaul",
  },
  ExtractionFanMotorReplacement: {
    id: "CM-072",
    name: "Extraction Fan Motor Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof ExternalCoating_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-068": "CM-068",
  "F-069": "CM-069",
  "F-070": "CM-070",
  "F-071": "CM-071",
  "F-072": "CM-072",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-068": "F-068",
  "CM-069": "F-069",
  "CM-070": "F-070",
  "CM-071": "F-071",
  "CM-072": "F-072",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const ExternalCoating_PreventiveMaintenanceIdentity = {
  SprayGunInspection: {
    id: "PM-066",
    name: "Spray Gun Inspection",
  },
  LacquerFilterInspection: {
    id: "PM-067",
    name: "Lacquer Filter Inspection",
  },
  PressureSensorInspection: {
    id: "PM-068",
    name: "Pressure Sensor Inspection",
  },
  LacquerPumpInspection: {
    id: "PM-069",
    name: "Lacquer Pump Inspection",
  },
  ExtractionFanInspection: {
    id: "PM-070",
    name: "Extraction Fan Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof ExternalCoating_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const ExternalCoating_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-066": 1, // Every day
  "PM-067": 7, // Every 7 days
  "PM-068": 30, // Every 30 days
  "PM-069": 30, // Every 30 days
  "PM-070": 30, // Every 30 days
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
  machine: {"id": "M-14", "name": "External Coating Machine", "category": "Printing & Coating", "type": "Coating Machine", "task": "طلاء السطح الخارجي للعلب بطبقة ورنيش واقية."},
  components: [
    {"id": "CD-100", "categoryId": "CC-1", "name": "Spray Gun", "description": "رش الورنيش على العلبة"},
    {"id": "CD-101", "categoryId": "CC-1", "name": "Lacquer Filter", "description": "تنقية الورنيش من الشوائب"},
    {"id": "CD-102", "categoryId": "CC-6", "name": "Pressure Sensor", "description": "قياس ضغط الورنيش"},
    {"id": "CD-103", "categoryId": "CC-1", "name": "Lacquer Pump", "description": "ضخ الورنيش إلى الرشاشات"},
    {"id": "CD-104", "categoryId": "CC-2", "name": "Extraction Fan Motor", "description": "شفط أبخرة الورنيش من الغرفة"},
    {"id": "CD-105", "categoryId": "CC-2", "name": "Main Drive Motor", "description": "تشغيل الماكينة"},
    {"id": "CD-106", "categoryId": "CC-5", "name": "Control Panel", "description": "التحكم في برنامج الطلاء"},
  ],
  failureModes: [
    {"id": "F-068", "componentId": "CD-100", "rootCause": "جفاف الورنيش داخل فتحة الرشاش", "kind": "Degradation", "failureMode": "Spray Gun Clogging", "effect": "طلاء غير منتظم وظهور فراغات على سطح العلبة", "corrective": {"id": "CM-068", "activity": "تنظيف الرشاش أو استبداله"}},
    {"id": "F-069", "componentId": "CD-101", "rootCause": "تراكم الشوائب والورنيش المتصلب داخل المرشح", "kind": "Degradation", "failureMode": "Filter Clogging", "effect": "انخفاض ضغط وتدفق الورنيش وضعف الطلاء", "corrective": {"id": "CM-069", "activity": "استبدال مرشح الورنيش"}},
    {"id": "F-070", "componentId": "CD-102", "rootCause": "تراكم الورنيش على الحساس أو انحراف المعايرة", "kind": "Degradation", "failureMode": "Pressure Sensor Drift", "effect": "قراءات ضغط غير دقيقة وتحكم غير صحيح في الطلاء", "corrective": {"id": "CM-070", "activity": "تنظيف حساس الضغط ومعايرته"}},
    {"id": "F-071", "componentId": "CD-103", "rootCause": "تآكل أجزاء المضخة الداخلية", "kind": "Breakdown", "failureMode": "Lacquer Pump Failure", "effect": "توقف ضخ الورنيش وتوقف الماكينة", "corrective": {"id": "CM-071", "activity": "إصلاح مضخة الورنيش بالكامل"}},
    {"id": "F-072", "componentId": "CD-104", "rootCause": "ارتفاع الحرارة أو البلى في المحرك", "kind": "Breakdown", "failureMode": "Extraction Fan Motor Failure", "effect": "ضعف الشفط وتراكم الأبخرة", "corrective": {"id": "CM-072", "activity": "استبدال محرك مروحة الشفط"}},
  ],
  preventive: [
    {"id": "PM-066", "frequency": 15, "unit": "Day", "activity": "فحص الرشاش والتأكد من انتظام الرش", "componentId": "CD-100"},
    {"id": "PM-067", "frequency": 15, "unit": "Day", "activity": "فحص مرشح الورنيش وضغطه", "componentId": "CD-101"},
    {"id": "PM-068", "frequency": 30, "unit": "Day", "activity": "فحص حساس الضغط ودقته", "componentId": "CD-102"},
    {"id": "PM-069", "frequency": 30, "unit": "Day", "activity": "فحص مضخة الورنيش والتسريب", "componentId": "CD-103"},
    {"id": "PM-070", "frequency": 30, "unit": "Day", "activity": "فحص مروحة الشفط والمحرك", "componentId": "CD-104"},
  ],
  io: [
    {"id": "MO-229", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-230", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-231", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-232", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-233", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-234", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-235", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-236", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-237", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-238", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-239", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-240", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-241", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-242", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-243", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-244", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-245", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-246", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-247", "specId": "MS-75", "notes": "لقياس كمية الورنيش المستهلكة."},
    {"id": "MO-248", "specId": "MS-76", "notes": "لقياس وزن طبقة الطلاء على العلبة."},
    {"id": "MO-564", "specId": "MS-69", "notes": "لقياس إجمالي الإنتاج بما فيه المرفوض."},
  ],
};
