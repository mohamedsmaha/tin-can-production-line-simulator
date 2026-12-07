import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Internal Spray Conveyor (M-18) - measurements                      */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-293", name: "Operating Time" },
  IdleTime:                  { id: "MO-294", name: "Idle Time" },
  Temperature:               { id: "MO-295", name: "Temperature" },
  VibrationVelocity:         { id: "MO-296", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-297", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-298", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-299", name: "Active Energy" },
  ActivePower:               { id: "MO-300", name: "Active Power" },
  Voltage:                   { id: "MO-301", name: "Voltage" },
  Current:                   { id: "MO-302", name: "Current" },
  PowerFactor:               { id: "MO-303", name: "Power Factor" },
  TotalProduction:           { id: "MO-304", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-305", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-306", name: "Roller Rotation Speed" },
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

export const InternalSprayConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-35", name: "Stop" },
  ON:   { id: "OPM-36", name: "ON" },
} as const;

export type InternalSprayConveyorOperatingModeType =
  IdentityOf<typeof InternalSprayConveyor_OperatingModeIdentity>;

export type OperatingModeID = InternalSprayConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const InternalSprayConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-088",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-089",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-090",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof InternalSprayConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const InternalSprayConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-091",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-092",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof InternalSprayConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const InternalSprayConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-088",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-089",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-090",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-091",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-092",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof InternalSprayConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-088": "CM-088",
  "F-089": "CM-089",
  "F-090": "CM-090",
  "F-091": "CM-091",
  "F-092": "CM-092",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-088": "F-088",
  "CM-089": "F-089",
  "CM-090": "F-090",
  "CM-091": "F-091",
  "CM-092": "F-092",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const InternalSprayConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-086",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-087",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-088",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-089",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-090",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof InternalSprayConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const InternalSprayConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-086": 1, // Every day
  "PM-087": 7, // Every 7 days
  "PM-088": 7, // Every 7 days
  "PM-089": 30, // Every 30 days
  "PM-090": 30, // Every 30 days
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
  machine: {"id": "M-18", "name": "Internal Spray Conveyor", "category": "Thermal Processing", "type": "Conveyor", "task": "نقل العلب وتغذية ماكينة الطلاء الداخلي."},
  components: [
    {"id": "CD-128", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب بين مراحل الإنتاج"},
    {"id": "CD-129", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-130", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-131", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-132", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-133", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب ومراقبة تدفقها"},
    {"id": "CD-134", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-088", "componentId": "CD-128", "rootCause": "الاحتكاك المستمر بين العلب وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-088", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-089", "componentId": "CD-132", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب", "corrective": {"id": "CM-089", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-090", "componentId": "CD-133", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-090", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-091", "componentId": "CD-129", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب إلى الماكينة التالية", "corrective": {"id": "CM-091", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-092", "componentId": "CD-128", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب في الماكينة السابقة", "corrective": {"id": "CM-092", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-086", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-128"},
    {"id": "PM-087", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-132"},
    {"id": "PM-088", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-133"},
    {"id": "PM-089", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-130"},
    {"id": "PM-090", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-129"},
  ],
  io: [
    {"id": "MO-293", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-294", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-295", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-296", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-297", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-298", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-299", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-300", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-301", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-302", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-303", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-304", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-305", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-306", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
