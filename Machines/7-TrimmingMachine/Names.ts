import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Trimming Machine (M-7) - measurements                              */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-110", name: "Operating Time" },
  IdleTime:                  { id: "MO-111", name: "Idle Time" },
  Temperature:               { id: "MO-112", name: "Temperature" },
  VibrationVelocity:         { id: "MO-113", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-114", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-115", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-116", name: "Active Energy" },
  ActivePower:               { id: "MO-117", name: "Active Power" },
  Voltage:                   { id: "MO-118", name: "Voltage" },
  Current:                   { id: "MO-119", name: "Current" },
  PowerFactor:               { id: "MO-120", name: "Power Factor" },
  TotalProduction:           { id: "MO-121", name: "Total Production" },
  RejectedProduction:        { id: "MO-122", name: "Rejected Production" },
  ActualProductionSpeed:     { id: "MO-123", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-124", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-125", name: "Changeover Time" },
  ScrapQuantity:             { id: "MO-126", name: "Scrap Quantity" },
  CompressedAirConsumption:  { id: "MO-127", name: "Compressed Air Consumption" },
  DimensionalDeviation:      { id: "MO-128", name: "Dimensional Deviation" },
  GrossProduction:           { id: "MO-562", name: "Gross Production" },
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

export const Trimming_OperatingModeIdentity = {
  Stop: { id: "OPM-13", name: "Stop" },
  ON:   { id: "OPM-14", name: "ON" },
} as const;

export type TrimmingOperatingModeType =
  IdentityOf<typeof Trimming_OperatingModeIdentity>;

export type OperatingModeID = TrimmingOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const Trimming_FailureIdentity = {
  DullTrimmingKnife: {
    id: "F-033",
    name: "Dull Trimming Knife",
  },
  ChuckPadWear: {
    id: "F-034",
    name: "Chuck Pad Wear",
  },
  ScrapRemovalClogging: {
    id: "F-035",
    name: "Scrap Removal Clogging",
  },
} as const;

export type FailureType = IdentityOf<typeof Trimming_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const Trimming_BreakdownIdentity = {
  SpindleBearingFailure: {
    id: "F-036",
    name: "Spindle Bearing Failure",
  },
  PneumaticCylinderFailure: {
    id: "F-037",
    name: "Pneumatic Cylinder Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof Trimming_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const Trimming_CorrectiveMaintenanceIdentity = {
  TrimmingKnifeReplacementAndClearanceAdjustment: {
    id: "CM-033",
    name: "Trimming Knife Replacement and Clearance Adjustment",
  },
  ChuckPadInspectionAndReplacement: {
    id: "CM-034",
    name: "Chuck Pad Inspection and Replacement",
  },
  ScrapChannelCleaning: {
    id: "CM-035",
    name: "Scrap Channel Cleaning",
  },
  SpindleBearingReplacement: {
    id: "CM-036",
    name: "Spindle Bearing Replacement",
  },
  PneumaticCylinderReplacement: {
    id: "CM-037",
    name: "Pneumatic Cylinder Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof Trimming_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-033": "CM-033",
  "F-034": "CM-034",
  "F-035": "CM-035",
  "F-036": "CM-036",
  "F-037": "CM-037",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-033": "F-033",
  "CM-034": "F-034",
  "CM-035": "F-035",
  "CM-036": "F-036",
  "CM-037": "F-037",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const Trimming_PreventiveMaintenanceIdentity = {
  TrimmingKnifeInspection: {
    id: "PM-031",
    name: "Trimming Knife Inspection",
  },
  ChuckPadInspection: {
    id: "PM-032",
    name: "Chuck Pad Inspection",
  },
  ScrapChannelCleaning: {
    id: "PM-033",
    name: "Scrap Channel Cleaning",
  },
  SpindleBearingInspection: {
    id: "PM-034",
    name: "Spindle Bearing Inspection",
  },
  PneumaticCylinderInspection: {
    id: "PM-035",
    name: "Pneumatic Cylinder Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof Trimming_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const Trimming_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-031": 1, // Every day
  "PM-032": 7, // Every 7 days
  "PM-033": 1, // Every day
  "PM-034": 30, // Every 30 days
  "PM-035": 30, // Every 30 days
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
  machine: {"id": "M-7", "name": "Trimming Machine", "category": "Forming", "type": "Cutting Machine", "task": "قص الحافة العلوية غير المنتظمة لجسم العلبة للحصول على الارتفاع النهائي المطلوب."},
  components: [
    {"id": "CD-51", "categoryId": "CC-1", "name": "Trimming Knife", "description": "سكين قص الحافة العلوية للعلبة"},
    {"id": "CD-52", "categoryId": "CC-1", "name": "Chuck Pads", "description": "تثبيت العلبة أثناء التقليم"},
    {"id": "CD-53", "categoryId": "CC-1", "name": "Scrap Removal Channel", "description": "سحب قصاصات التقليم بعيدًا"},
    {"id": "CD-54", "categoryId": "CC-7", "name": "Spindle Bearing", "description": "دعم عمود الدوران وتقليل الاحتكاك"},
    {"id": "CD-55", "categoryId": "CC-3", "name": "Pneumatic Cylinder", "description": "تحريك وتثبيت أدوات التقليم بالهواء المضغوط"},
    {"id": "CD-56", "categoryId": "CC-2", "name": "Main Drive Motor", "description": "تشغيل عمود التقليم"},
    {"id": "CD-57", "categoryId": "CC-6", "name": "Can Presence Sensor", "description": "اكتشاف وجود العلبة قبل التقليم"},
  ],
  failureModes: [
    {"id": "F-033", "componentId": "CD-51", "rootCause": "الاحتكاك المستمر بالمعدن وطول فترة التشغيل دون سن أو استبدال", "kind": "Degradation", "failureMode": "Dull Trimming Knife", "effect": "قص غير نظيف للحافة وظهور نتوءات أو شوائب معدنية على العلبة", "corrective": {"id": "CM-033", "activity": "استبدال سكين التقليم وضبط الخلوص"}},
    {"id": "F-034", "componentId": "CD-52", "rootCause": "التآكل التدريجي لوسادة التثبيت بسبب الضغط المتكرر", "kind": "Degradation", "failureMode": "Chuck Pad Wear", "effect": "اهتزاز العلبة أثناء القص وعدم انتظام ارتفاعها", "corrective": {"id": "CM-034", "activity": "فحص وسادة التثبيت واستبدالها"}},
    {"id": "F-035", "componentId": "CD-53", "rootCause": "تراكم قصاصات المعدن داخل قناة السحب أو ضعف الشفط", "kind": "Degradation", "failureMode": "Scrap Removal Clogging", "effect": "انسداد القناة وتوقف الماكينة وظهور خدوش على العلب", "corrective": {"id": "CM-035", "activity": "تنظيف قناة القصاصات وإزالة الانسداد"}},
    {"id": "F-036", "componentId": "CD-54", "rootCause": "نقص التشحيم أو البلى الطبيعي لكرسي التحميل", "kind": "Breakdown", "failureMode": "Spindle Bearing Failure", "effect": "اهتزاز وضوضاء عالية وارتفاع الحرارة مع توقف الماكينة", "corrective": {"id": "CM-036", "activity": "استبدال كرسي تحميل عمود الدوران"}},
    {"id": "F-037", "componentId": "CD-55", "rootCause": "تلف مانع التسرب أو تسريب الهواء المضغوط", "kind": "Breakdown", "failureMode": "Pneumatic Cylinder Failure", "effect": "ضعف قوة التثبيت وعدم اكتمال حركة التقليم", "corrective": {"id": "CM-037", "activity": "استبدال الأسطوانة الهوائية أو موانع التسرب"}},
  ],
  preventive: [
    {"id": "PM-031", "frequency": 15, "unit": "Day", "activity": "فحص حالة سكين التقليم والتأكد من حدّته", "componentId": "CD-51"},
    {"id": "PM-032", "frequency": 15, "unit": "Day", "activity": "فحص وسادة التثبيت والتأكد من عدم تآكلها", "componentId": "CD-52"},
    {"id": "PM-033", "frequency": 15, "unit": "Day", "activity": "تنظيف قناة القصاصات وفحص الشفط", "componentId": "CD-53"},
    {"id": "PM-034", "frequency": 30, "unit": "Day", "activity": "فحص كرسي تحميل عمود الدوران والاهتزاز والحرارة", "componentId": "CD-54"},
    {"id": "PM-035", "frequency": 30, "unit": "Day", "activity": "فحص الأسطوانة الهوائية والتأكد من عدم وجود تسريب", "componentId": "CD-55"},
  ],
  io: [
    {"id": "MO-110", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-111", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-112", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-113", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-114", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-115", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-116", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-117", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-118", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-119", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-120", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-121", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-122", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-123", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-124", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-125", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-126", "specId": "MS-10", "notes": "لقياس كمية الخردة الناتجة."},
    {"id": "MO-127", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-128", "specId": "MS-37", "notes": "لقياس الانحراف في الأبعاد عن القيمة المطلوبة."},
    {"id": "MO-562", "specId": "MS-69", "notes": "لقياس إجمالي الإنتاج بما فيه المرفوض."},
  ],
};
