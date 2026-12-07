import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Body Maker (Draw & Iron) (M-5) - measurements                      */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-74", name: "Operating Time" },
  IdleTime:                  { id: "MO-75", name: "Idle Time" },
  Temperature:               { id: "MO-76", name: "Temperature" },
  VibrationVelocity:         { id: "MO-77", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-78", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-79", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-80", name: "Active Energy" },
  ActivePower:               { id: "MO-81", name: "Active Power" },
  Voltage:                   { id: "MO-82", name: "Voltage" },
  Current:                   { id: "MO-83", name: "Current" },
  PowerFactor:               { id: "MO-84", name: "Power Factor" },
  TotalProduction:           { id: "MO-85", name: "Total Production" },
  RejectedProduction:        { id: "MO-86", name: "Rejected Production" },
  ActualProductionSpeed:     { id: "MO-87", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-88", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-89", name: "Changeover Time" },
  ScrapQuantity:             { id: "MO-90", name: "Scrap Quantity" },
  LubricantConsumption:      { id: "MO-91", name: "Lubricant Consumption" },
  CompressedAirConsumption:  { id: "MO-92", name: "Compressed Air Consumption" },
  Pressure:                  { id: "MO-93", name: "Pressure" },
  DimensionalDeviation:      { id: "MO-94", name: "Dimensional Deviation" },
  Thickness:                 { id: "MO-95", name: "Thickness" },
  GrossProduction:           { id: "MO-561", name: "Gross Production" },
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

export const BodyMaker_OperatingModeIdentity = {
  Stop: { id: "OPM-9", name: "Stop" },
  ON:   { id: "OPM-10", name: "ON" },
} as const;

export type BodyMakerOperatingModeType =
  IdentityOf<typeof BodyMaker_OperatingModeIdentity>;

export type OperatingModeID = BodyMakerOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const BodyMaker_FailureIdentity = {
  IroningRingWear: {
    id: "F-023",
    name: "Ironing Ring Wear",
  },
  PunchSurfaceWear: {
    id: "F-024",
    name: "Punch Surface Wear",
  },
  InsufficientLubrication: {
    id: "F-025",
    name: "Insufficient Lubrication",
  },
} as const;

export type FailureType = IdentityOf<typeof BodyMaker_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const BodyMaker_BreakdownIdentity = {
  GearboxFailure: {
    id: "F-026",
    name: "Gearbox Failure",
  },
  CrankshaftBearingFailure: {
    id: "F-027",
    name: "Crankshaft Bearing Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof BodyMaker_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const BodyMaker_CorrectiveMaintenanceIdentity = {
  IroningRingInspectionAndReplacement: {
    id: "CM-023",
    name: "Ironing Ring Inspection and Replacement",
  },
  PunchInspectionAndPolishing: {
    id: "CM-024",
    name: "Punch Inspection and Polishing",
  },
  OilFilterReplacementAndPressureAdjustment: {
    id: "CM-025",
    name: "Oil Filter Replacement and Pressure Adjustment",
  },
  GearboxOverhaul: {
    id: "CM-026",
    name: "Gearbox Overhaul",
  },
  CrankshaftBearingReplacement: {
    id: "CM-027",
    name: "Crankshaft Bearing Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof BodyMaker_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-023": "CM-023",
  "F-024": "CM-024",
  "F-025": "CM-025",
  "F-026": "CM-026",
  "F-027": "CM-027",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-023": "F-023",
  "CM-024": "F-024",
  "CM-025": "F-025",
  "CM-026": "F-026",
  "CM-027": "F-027",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const BodyMaker_PreventiveMaintenanceIdentity = {
  LubricationSystemInspection: {
    id: "PM-021",
    name: "Lubrication System Inspection",
  },
  PunchInspection: {
    id: "PM-022",
    name: "Punch Inspection",
  },
  IroningRingWearInspection: {
    id: "PM-023",
    name: "Ironing Ring Wear Inspection",
  },
  GearboxOilLevelInspection: {
    id: "PM-024",
    name: "Gearbox Oil Level Inspection",
  },
  CrankshaftBearingInspection: {
    id: "PM-025",
    name: "Crankshaft Bearing Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof BodyMaker_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const BodyMaker_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-021": 1, // Every day
  "PM-022": 7, // Every 7 days
  "PM-023": 7, // Every 7 days
  "PM-024": 30, // Every 30 days
  "PM-025": 90, // Every 90 days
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
  machine: {"id": "M-5", "name": "Body Maker (Draw & Iron)", "category": "Forming", "type": "Forming Machine", "task": "تحويل الأكواب إلى أجسام علب طويلة ورفيعة عن طريق السحب وتقليل السمك."},
  components: [
    {"id": "CD-37", "categoryId": "CC-2", "name": "Main Drive Motor", "description": "تشغيل نظام التشكيل الرئيسي"},
    {"id": "CD-38", "categoryId": "CC-7", "name": "Main Drive Gearbox", "description": "نقل الحركة إلى آلية التشكيل"},
    {"id": "CD-39", "categoryId": "CC-7", "name": "Crankshaft", "description": "تحويل الحركة الدورانية إلى حركة ترددية"},
    {"id": "CD-40", "categoryId": "CC-1", "name": "Punch", "description": "دفع الكوب خلال عملية السحب والتشكيل"},
    {"id": "CD-41", "categoryId": "CC-1", "name": "Die Assembly", "description": "تشكيل جسم العلبة وتحديد أبعاده"},
    {"id": "CD-42", "categoryId": "CC-1", "name": "Ironing Rings", "description": "تقليل سمك جدار العلبة وزيادة ارتفاعها"},
    {"id": "CD-43", "categoryId": "CC-10", "name": "Lubrication System", "description": "تقليل الاحتكاك والحرارة أثناء عملية التشكيل"},
  ],
  failureModes: [
    {"id": "F-023", "componentId": "CD-42", "rootCause": "تآكل حلقات الكي بسبب الاحتكاك المستمر بالمعدن", "kind": "Degradation", "failureMode": "Ironing Ring Wear", "effect": "زيادة سمك جدار العلبة بشكل غير منتظم وانخفاض جودة الجدار", "corrective": {"id": "CM-023", "activity": "فحص حلقات الكي واستبدالها عند الحاجة"}},
    {"id": "F-024", "componentId": "CD-40", "rootCause": "تآكل سطح البانش نتيجة التكرار الكبير لدورات السحب", "kind": "Degradation", "failureMode": "Punch Surface Wear", "effect": "خدوش داخل العلبة وتغير الأبعاد", "corrective": {"id": "CM-024", "activity": "فحص البانش وصقله أو استبداله"}},
    {"id": "F-025", "componentId": "CD-43", "rootCause": "انسداد مرشح الزيت أو انخفاض ضغط المضخة", "kind": "Degradation", "failureMode": "Insufficient Lubrication", "effect": "احتكاك زائد وارتفاع حرارة أدوات التشكيل", "corrective": {"id": "CM-025", "activity": "استبدال مرشح الزيت وضبط الضغط"}},
    {"id": "F-026", "componentId": "CD-38", "rootCause": "نقص الزيت أو التآكل في التروس", "kind": "Breakdown", "failureMode": "Gearbox Failure", "effect": "اهتزاز وضوضاء عالية وتوقف الماكينة", "corrective": {"id": "CM-026", "activity": "إصلاح شامل لعلبة التروس"}},
    {"id": "F-027", "componentId": "CD-39", "rootCause": "التآكل في كرسي تحميل عمود المرفق بسبب الأحمال العالية", "kind": "Breakdown", "failureMode": "Crankshaft Bearing Failure", "effect": "اهتزاز شديد وتوقف الماكينة", "corrective": {"id": "CM-027", "activity": "استبدال كراسي تحميل عمود المرفق"}},
  ],
  preventive: [
    {"id": "PM-021", "frequency": 15, "unit": "Day", "activity": "فحص نظام التشحيم ومستوى الضغط والزيت", "componentId": "CD-43"},
    {"id": "PM-022", "frequency": 15, "unit": "Day", "activity": "فحص البانش والتأكد من عدم وجود خدوش", "componentId": "CD-40"},
    {"id": "PM-023", "frequency": 15, "unit": "Day", "activity": "فحص تآكل حلقات الكي", "componentId": "CD-42"},
    {"id": "PM-024", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس", "componentId": "CD-38"},
    {"id": "PM-025", "frequency": 90, "unit": "Day", "activity": "فحص كراسي تحميل عمود المرفق", "componentId": "CD-39"},
  ],
  io: [
    {"id": "MO-74", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-75", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-76", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-77", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-78", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-79", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-80", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-81", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-82", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-83", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-84", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-85", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-86", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-87", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-88", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-89", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-90", "specId": "MS-10", "notes": "لقياس كمية الخردة الناتجة."},
    {"id": "MO-91", "specId": "MS-12", "notes": "لقياس كمية الزيوت المستهلكة."},
    {"id": "MO-92", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-93", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-94", "specId": "MS-37", "notes": "لقياس الانحراف في الأبعاد عن القيمة المطلوبة."},
    {"id": "MO-95", "specId": "MS-38", "notes": "لقياس سمك المعدن."},
    {"id": "MO-561", "specId": "MS-69", "notes": "لقياس إجمالي الإنتاج بما فيه المرفوض."},
  ],
};
