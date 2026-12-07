import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Printing Machine (Decorator) (M-12) - measurements                 */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-192", name: "Operating Time" },
  IdleTime:                  { id: "MO-193", name: "Idle Time" },
  Temperature:               { id: "MO-194", name: "Temperature" },
  VibrationVelocity:         { id: "MO-195", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-196", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-197", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-198", name: "Active Energy" },
  ActivePower:               { id: "MO-199", name: "Active Power" },
  Voltage:                   { id: "MO-200", name: "Voltage" },
  Current:                   { id: "MO-201", name: "Current" },
  PowerFactor:               { id: "MO-202", name: "Power Factor" },
  TotalProduction:           { id: "MO-203", name: "Total Production" },
  RejectedProduction:        { id: "MO-204", name: "Rejected Production" },
  ActualProductionSpeed:     { id: "MO-205", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-206", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-207", name: "Changeover Time" },
  DefectQuantity:            { id: "MO-208", name: "Defect Quantity" },
  LubricantConsumption:      { id: "MO-209", name: "Lubricant Consumption" },
  CompressedAirConsumption:  { id: "MO-210", name: "Compressed Air Consumption" },
  Pressure:                  { id: "MO-211", name: "Pressure" },
  ReworkQuantity:            { id: "MO-212", name: "Rework Quantity" },
  InkConsumption:            { id: "MO-213", name: "Ink Consumption" },
  PrintRegistrationDeviation: { id: "MO-214", name: "Print Registration Deviation" },
  GrossProduction:           { id: "MO-563", name: "Gross Production" },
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

export const Printing_OperatingModeIdentity = {
  Stop: { id: "OPM-23", name: "Stop" },
  ON:   { id: "OPM-24", name: "ON" },
} as const;

export type PrintingOperatingModeType =
  IdentityOf<typeof Printing_OperatingModeIdentity>;

export type OperatingModeID = PrintingOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const Printing_FailureIdentity = {
  BlanketWear: {
    id: "F-058",
    name: "Blanket Wear",
  },
  InkRollerGlazing: {
    id: "F-059",
    name: "Ink Roller Glazing",
  },
  RegistrationDrift: {
    id: "F-060",
    name: "Registration Drift",
  },
} as const;

export type FailureType = IdentityOf<typeof Printing_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const Printing_BreakdownIdentity = {
  MandrelBearingFailure: {
    id: "F-061",
    name: "Mandrel Bearing Failure",
  },
  ServoDriveFault: {
    id: "F-062",
    name: "Servo Drive Fault",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof Printing_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const Printing_CorrectiveMaintenanceIdentity = {
  PrintingBlanketReplacement: {
    id: "CM-058",
    name: "Printing Blanket Replacement",
  },
  InkRollerInspectionAndReplacement: {
    id: "CM-059",
    name: "Ink Roller Inspection and Replacement",
  },
  RegistrationSensorCleaningAndCalibration: {
    id: "CM-060",
    name: "Registration Sensor Cleaning and Calibration",
  },
  MandrelBearingReplacement: {
    id: "CM-061",
    name: "Mandrel Bearing Replacement",
  },
  ServoDriveInspectionAndReplacement: {
    id: "CM-062",
    name: "Servo Drive Inspection and Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof Printing_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-058": "CM-058",
  "F-059": "CM-059",
  "F-060": "CM-060",
  "F-061": "CM-061",
  "F-062": "CM-062",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-058": "F-058",
  "CM-059": "F-059",
  "CM-060": "F-060",
  "CM-061": "F-061",
  "CM-062": "F-062",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const Printing_PreventiveMaintenanceIdentity = {
  PrintingBlanketInspection: {
    id: "PM-056",
    name: "Printing Blanket Inspection",
  },
  InkRollerInspection: {
    id: "PM-057",
    name: "Ink Roller Inspection",
  },
  RegistrationSensorCleaning: {
    id: "PM-058",
    name: "Registration Sensor Cleaning",
  },
  MandrelBearingInspection: {
    id: "PM-059",
    name: "Mandrel Bearing Inspection",
  },
  ServoDriveInspection: {
    id: "PM-060",
    name: "Servo Drive Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof Printing_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const Printing_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-056": 1, // Every day
  "PM-057": 7, // Every 7 days
  "PM-058": 7, // Every 7 days
  "PM-059": 30, // Every 30 days
  "PM-060": 90, // Every 90 days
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
  machine: {"id": "M-12", "name": "Printing Machine (Decorator)", "category": "Printing & Coating", "type": "Printing Machine", "task": "طباعة التصميم المطلوب على السطح الخارجي للعلب بعدة ألوان."},
  components: [
    {"id": "CD-86", "categoryId": "CC-1", "name": "Printing Blanket", "description": "نقل الحبر من لوحة الطباعة إلى العلبة"},
    {"id": "CD-87", "categoryId": "CC-1", "name": "Ink Rollers", "description": "توزيع الحبر على اللوحة بشكل منتظم"},
    {"id": "CD-88", "categoryId": "CC-6", "name": "Registration Sensor", "description": "ضبط تطابق الألوان على العلبة"},
    {"id": "CD-89", "categoryId": "CC-7", "name": "Mandrel Bearing", "description": "دعم الماندريل الذي يحمل العلبة"},
    {"id": "CD-90", "categoryId": "CC-2", "name": "Servo Drive", "description": "التحكم في حركة وسرعة الماكينة"},
    {"id": "CD-91", "categoryId": "CC-2", "name": "Main Drive Motor", "description": "تشغيل الماكينة"},
    {"id": "CD-92", "categoryId": "CC-5", "name": "Control Panel", "description": "التحكم في برنامج الطباعة"},
  ],
  failureModes: [
    {"id": "F-058", "componentId": "CD-86", "rootCause": "الاحتكاك والاستخدام الطويل للبلانكت", "kind": "Degradation", "failureMode": "Blanket Wear", "effect": "طباعة غير نظيفة أو باهتة وظهور بقع على العلبة", "corrective": {"id": "CM-058", "activity": "استبدال بلانكت الطباعة"}},
    {"id": "F-059", "componentId": "CD-87", "rootCause": "تصلب سطح رول الحبر وتراكم الحبر الجاف", "kind": "Degradation", "failureMode": "Ink Roller Glazing", "effect": "توزيع غير منتظم للحبر وتفاوت درجة اللون", "corrective": {"id": "CM-059", "activity": "فحص رول الحبر وتنظيفه أو استبداله"}},
    {"id": "F-060", "componentId": "CD-88", "rootCause": "اتساخ حساس التسجيل أو انحراف ضبطه", "kind": "Degradation", "failureMode": "Registration Drift", "effect": "عدم تطابق الألوان وانحراف الطباعة", "corrective": {"id": "CM-060", "activity": "تنظيف حساس التسجيل ومعايرته"}},
    {"id": "F-061", "componentId": "CD-89", "rootCause": "نقص التشحيم أو البلى الطبيعي في كرسي التحميل", "kind": "Breakdown", "failureMode": "Mandrel Bearing Failure", "effect": "اهتزاز العلبة أثناء الطباعة وتوقف الماكينة", "corrective": {"id": "CM-061", "activity": "استبدال كرسي تحميل الماندريل"}},
    {"id": "F-062", "componentId": "CD-90", "rootCause": "ارتفاع الحرارة أو عطل في وحدة التحكم في المحرك", "kind": "Breakdown", "failureMode": "Servo Drive Fault", "effect": "توقف الماكينة وفقدان التزامن", "corrective": {"id": "CM-062", "activity": "فحص وحدة الدفع الخادمة واستبدالها"}},
  ],
  preventive: [
    {"id": "PM-056", "frequency": 15, "unit": "Day", "activity": "فحص حالة بلانكت الطباعة", "componentId": "CD-86"},
    {"id": "PM-057", "frequency": 15, "unit": "Day", "activity": "فحص رول الحبر والتأكد من نظافته", "componentId": "CD-87"},
    {"id": "PM-058", "frequency": 15, "unit": "Day", "activity": "تنظيف حساس التسجيل", "componentId": "CD-88"},
    {"id": "PM-059", "frequency": 30, "unit": "Day", "activity": "فحص كرسي تحميل الماندريل", "componentId": "CD-89"},
    {"id": "PM-060", "frequency": 90, "unit": "Day", "activity": "فحص وحدة الدفع الخادمة ودرجة حرارتها", "componentId": "CD-90"},
  ],
  io: [
    {"id": "MO-192", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-193", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-194", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-195", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-196", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-197", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-198", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-199", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-200", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-201", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-202", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-203", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-204", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-205", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-206", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-207", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-208", "specId": "MS-33", "notes": "لقياس عدد الوحدات المعيبة."},
    {"id": "MO-209", "specId": "MS-12", "notes": "لقياس كمية الزيوت المستهلكة."},
    {"id": "MO-210", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-211", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-212", "specId": "MS-40", "notes": "لقياس عدد الوحدات المعاد تشغيلها."},
    {"id": "MO-213", "specId": "MS-73", "notes": "لقياس كمية الحبر المستهلكة."},
    {"id": "MO-214", "specId": "MS-74", "notes": "لقياس انحراف تطابق الألوان في الطباعة."},
    {"id": "MO-563", "specId": "MS-69", "notes": "لقياس إجمالي الإنتاج بما فيه المرفوض."},
  ],
};
