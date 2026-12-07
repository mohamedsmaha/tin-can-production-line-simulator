import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Trimmed Can Conveyor (M-8) - measurements                          */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-129", name: "Operating Time" },
  IdleTime:                  { id: "MO-130", name: "Idle Time" },
  Temperature:               { id: "MO-131", name: "Temperature" },
  VibrationVelocity:         { id: "MO-132", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-133", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-134", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-135", name: "Active Energy" },
  ActivePower:               { id: "MO-136", name: "Active Power" },
  Voltage:                   { id: "MO-137", name: "Voltage" },
  Current:                   { id: "MO-138", name: "Current" },
  PowerFactor:               { id: "MO-139", name: "Power Factor" },
  TotalProduction:           { id: "MO-140", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-141", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-142", name: "Roller Rotation Speed" },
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

export const TrimmedCanConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-15", name: "Stop" },
  ON:   { id: "OPM-16", name: "ON" },
} as const;

export type TrimmedCanConveyorOperatingModeType =
  IdentityOf<typeof TrimmedCanConveyor_OperatingModeIdentity>;

export type OperatingModeID = TrimmedCanConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const TrimmedCanConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-038",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-039",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-040",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof TrimmedCanConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const TrimmedCanConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-041",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-042",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof TrimmedCanConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const TrimmedCanConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-038",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-039",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-040",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-041",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-042",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof TrimmedCanConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-038": "CM-038",
  "F-039": "CM-039",
  "F-040": "CM-040",
  "F-041": "CM-041",
  "F-042": "CM-042",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-038": "F-038",
  "CM-039": "F-039",
  "CM-040": "F-040",
  "CM-041": "F-041",
  "CM-042": "F-042",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const TrimmedCanConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-036",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-037",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-038",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-039",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-040",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof TrimmedCanConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const TrimmedCanConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-036": 1, // Every day
  "PM-037": 7, // Every 7 days
  "PM-038": 7, // Every 7 days
  "PM-039": 30, // Every 30 days
  "PM-040": 30, // Every 30 days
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
  machine: {"id": "M-8", "name": "Trimmed Can Conveyor", "category": "Forming", "type": "Conveyor", "task": "نقل العلب بعد التقليم وتغذية غسالة العلب بشكل منتظم."},
  components: [
    {"id": "CD-58", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب بين مراحل الإنتاج"},
    {"id": "CD-59", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-60", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-61", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-62", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-63", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب ومراقبة تدفقها"},
    {"id": "CD-64", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-038", "componentId": "CD-58", "rootCause": "الاحتكاك المستمر بين العلب وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-038", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-039", "componentId": "CD-62", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب", "corrective": {"id": "CM-039", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-040", "componentId": "CD-63", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-040", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-041", "componentId": "CD-59", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب إلى الماكينة التالية", "corrective": {"id": "CM-041", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-042", "componentId": "CD-58", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب في الماكينة السابقة", "corrective": {"id": "CM-042", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-036", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-58"},
    {"id": "PM-037", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-62"},
    {"id": "PM-038", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-63"},
    {"id": "PM-039", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-60"},
    {"id": "PM-040", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-59"},
  ],
  io: [
    {"id": "MO-129", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-130", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-131", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-132", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-133", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-134", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-135", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-136", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-137", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-138", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-139", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-140", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-141", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-142", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
