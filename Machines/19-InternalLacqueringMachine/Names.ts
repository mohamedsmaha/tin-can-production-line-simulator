import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Internal Lacquering Machine (M-19) - measurements                  */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-307", name: "Operating Time" },
  IdleTime:                  { id: "MO-308", name: "Idle Time" },
  Temperature:               { id: "MO-309", name: "Temperature" },
  VibrationVelocity:         { id: "MO-310", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-311", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-312", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-313", name: "Active Energy" },
  ActivePower:               { id: "MO-314", name: "Active Power" },
  Voltage:                   { id: "MO-315", name: "Voltage" },
  Current:                   { id: "MO-316", name: "Current" },
  PowerFactor:               { id: "MO-317", name: "Power Factor" },
  TotalProduction:           { id: "MO-318", name: "Total Production" },
  RejectedProduction:        { id: "MO-319", name: "Rejected Production" },
  ActualProductionSpeed:     { id: "MO-320", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-321", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-322", name: "Changeover Time" },
  Pressure:                  { id: "MO-323", name: "Pressure" },
  CompressedAirConsumption:  { id: "MO-324", name: "Compressed Air Consumption" },
  LacquerConsumption:        { id: "MO-325", name: "Lacquer Consumption" },
  CoatingWeight:             { id: "MO-326", name: "Coating Weight" },
  GrossProduction:           { id: "MO-565", name: "Gross Production" },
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

export const InternalLacquering_OperatingModeIdentity = {
  Stop: { id: "OPM-37", name: "Stop" },
  ON:   { id: "OPM-38", name: "ON" },
} as const;

export type InternalLacqueringOperatingModeType =
  IdentityOf<typeof InternalLacquering_OperatingModeIdentity>;

export type OperatingModeID = InternalLacqueringOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const InternalLacquering_FailureIdentity = {
  SprayGunClogging: {
    id: "F-093",
    name: "Spray Gun Clogging",
  },
  FilterClogging: {
    id: "F-094",
    name: "Filter Clogging",
  },
  PressureSensorDrift: {
    id: "F-095",
    name: "Pressure Sensor Drift",
  },
} as const;

export type FailureType = IdentityOf<typeof InternalLacquering_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const InternalLacquering_BreakdownIdentity = {
  LacquerPumpFailure: {
    id: "F-096",
    name: "Lacquer Pump Failure",
  },
  ExtractionFanMotorFailure: {
    id: "F-097",
    name: "Extraction Fan Motor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof InternalLacquering_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const InternalLacquering_CorrectiveMaintenanceIdentity = {
  SprayGunCleaningAndReplacement: {
    id: "CM-093",
    name: "Spray Gun Cleaning and Replacement",
  },
  LacquerFilterReplacement: {
    id: "CM-094",
    name: "Lacquer Filter Replacement",
  },
  PressureSensorCleaningAndCalibration: {
    id: "CM-095",
    name: "Pressure Sensor Cleaning and Calibration",
  },
  LacquerPumpOverhaul: {
    id: "CM-096",
    name: "Lacquer Pump Overhaul",
  },
  ExtractionFanMotorReplacement: {
    id: "CM-097",
    name: "Extraction Fan Motor Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof InternalLacquering_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-093": "CM-093",
  "F-094": "CM-094",
  "F-095": "CM-095",
  "F-096": "CM-096",
  "F-097": "CM-097",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-093": "F-093",
  "CM-094": "F-094",
  "CM-095": "F-095",
  "CM-096": "F-096",
  "CM-097": "F-097",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const InternalLacquering_PreventiveMaintenanceIdentity = {
  SprayGunInspection: {
    id: "PM-091",
    name: "Spray Gun Inspection",
  },
  LacquerFilterInspection: {
    id: "PM-092",
    name: "Lacquer Filter Inspection",
  },
  PressureSensorInspection: {
    id: "PM-093",
    name: "Pressure Sensor Inspection",
  },
  LacquerPumpInspection: {
    id: "PM-094",
    name: "Lacquer Pump Inspection",
  },
  ExtractionFanInspection: {
    id: "PM-095",
    name: "Extraction Fan Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof InternalLacquering_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const InternalLacquering_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-091": 1, // Every day
  "PM-092": 7, // Every 7 days
  "PM-093": 30, // Every 30 days
  "PM-094": 30, // Every 30 days
  "PM-095": 30, // Every 30 days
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
  machine: {"id": "M-19", "name": "Internal Lacquering Machine", "category": "Thermal Processing", "type": "Coating Machine", "task": "رش طبقة الورنيش الداخلية على العلب لحماية المحتوى."},
  components: [
    {"id": "CD-135", "categoryId": "CC-1", "name": "Spray Gun", "description": "رش الورنيش على العلبة"},
    {"id": "CD-136", "categoryId": "CC-1", "name": "Lacquer Filter", "description": "تنقية الورنيش من الشوائب"},
    {"id": "CD-137", "categoryId": "CC-6", "name": "Pressure Sensor", "description": "قياس ضغط الورنيش"},
    {"id": "CD-138", "categoryId": "CC-1", "name": "Lacquer Pump", "description": "ضخ الورنيش إلى الرشاشات"},
    {"id": "CD-139", "categoryId": "CC-2", "name": "Extraction Fan Motor", "description": "شفط أبخرة الورنيش من الغرفة"},
    {"id": "CD-140", "categoryId": "CC-2", "name": "Main Drive Motor", "description": "تشغيل الماكينة"},
    {"id": "CD-141", "categoryId": "CC-5", "name": "Control Panel", "description": "التحكم في برنامج الطلاء"},
  ],
  failureModes: [
    {"id": "F-093", "componentId": "CD-135", "rootCause": "جفاف الورنيش داخل فتحة الرشاش", "kind": "Degradation", "failureMode": "Spray Gun Clogging", "effect": "طلاء غير منتظم وظهور فراغات على سطح العلبة", "corrective": {"id": "CM-093", "activity": "تنظيف الرشاش أو استبداله"}},
    {"id": "F-094", "componentId": "CD-136", "rootCause": "تراكم الشوائب والورنيش المتصلب داخل المرشح", "kind": "Degradation", "failureMode": "Filter Clogging", "effect": "انخفاض ضغط وتدفق الورنيش وضعف الطلاء", "corrective": {"id": "CM-094", "activity": "استبدال مرشح الورنيش"}},
    {"id": "F-095", "componentId": "CD-137", "rootCause": "تراكم الورنيش على الحساس أو انحراف المعايرة", "kind": "Degradation", "failureMode": "Pressure Sensor Drift", "effect": "قراءات ضغط غير دقيقة وتحكم غير صحيح في الطلاء", "corrective": {"id": "CM-095", "activity": "تنظيف حساس الضغط ومعايرته"}},
    {"id": "F-096", "componentId": "CD-138", "rootCause": "تآكل أجزاء المضخة الداخلية", "kind": "Breakdown", "failureMode": "Lacquer Pump Failure", "effect": "توقف ضخ الورنيش وتوقف الماكينة", "corrective": {"id": "CM-096", "activity": "إصلاح مضخة الورنيش بالكامل"}},
    {"id": "F-097", "componentId": "CD-139", "rootCause": "ارتفاع الحرارة أو البلى في المحرك", "kind": "Breakdown", "failureMode": "Extraction Fan Motor Failure", "effect": "ضعف الشفط وتراكم الأبخرة", "corrective": {"id": "CM-097", "activity": "استبدال محرك مروحة الشفط"}},
  ],
  preventive: [
    {"id": "PM-091", "frequency": 15, "unit": "Day", "activity": "فحص الرشاش والتأكد من انتظام الرش", "componentId": "CD-135"},
    {"id": "PM-092", "frequency": 15, "unit": "Day", "activity": "فحص مرشح الورنيش وضغطه", "componentId": "CD-136"},
    {"id": "PM-093", "frequency": 30, "unit": "Day", "activity": "فحص حساس الضغط ودقته", "componentId": "CD-137"},
    {"id": "PM-094", "frequency": 30, "unit": "Day", "activity": "فحص مضخة الورنيش والتسريب", "componentId": "CD-138"},
    {"id": "PM-095", "frequency": 30, "unit": "Day", "activity": "فحص مروحة الشفط والمحرك", "componentId": "CD-139"},
  ],
  io: [
    {"id": "MO-307", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-308", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-309", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-310", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-311", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-312", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-313", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-314", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-315", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-316", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-317", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-318", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-319", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-320", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-321", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-322", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-323", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-324", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-325", "specId": "MS-75", "notes": "لقياس كمية الورنيش المستهلكة."},
    {"id": "MO-326", "specId": "MS-76", "notes": "لقياس وزن طبقة الطلاء على العلبة."},
    {"id": "MO-565", "specId": "MS-69", "notes": "لقياس إجمالي الإنتاج بما فيه المرفوض."},
  ],
};
