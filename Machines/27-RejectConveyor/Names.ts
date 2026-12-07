import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Reject Conveyor (M-27) - measurements                              */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-440", name: "Operating Time" },
  IdleTime:                  { id: "MO-441", name: "Idle Time" },
  Temperature:               { id: "MO-442", name: "Temperature" },
  VibrationVelocity:         { id: "MO-443", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-444", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-445", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-446", name: "Active Energy" },
  ActivePower:               { id: "MO-447", name: "Active Power" },
  Voltage:                   { id: "MO-448", name: "Voltage" },
  Current:                   { id: "MO-449", name: "Current" },
  PowerFactor:               { id: "MO-450", name: "Power Factor" },
  RejectedProduction:        { id: "MO-451", name: "Rejected Production" },
  ConveyorSpeed:             { id: "MO-452", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-453", name: "Roller Rotation Speed" },
  TotalProduction:           { id: "MO-554", name: "Total Production" },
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

export const RejectConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-53", name: "Stop" },
  ON:   { id: "OPM-54", name: "ON" },
} as const;

export type RejectConveyorOperatingModeType =
  IdentityOf<typeof RejectConveyor_OperatingModeIdentity>;

export type OperatingModeID = RejectConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const RejectConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-133",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-134",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-135",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof RejectConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const RejectConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-136",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-137",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof RejectConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const RejectConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-133",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-134",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-135",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-136",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-137",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof RejectConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-133": "CM-133",
  "F-134": "CM-134",
  "F-135": "CM-135",
  "F-136": "CM-136",
  "F-137": "CM-137",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-133": "F-133",
  "CM-134": "F-134",
  "CM-135": "F-135",
  "CM-136": "F-136",
  "CM-137": "F-137",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const RejectConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-131",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-132",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-133",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-134",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-135",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof RejectConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const RejectConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-131": 1, // Every day
  "PM-132": 7, // Every 7 days
  "PM-133": 7, // Every 7 days
  "PM-134": 30, // Every 30 days
  "PM-135": 30, // Every 30 days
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
  machine: {"id": "M-27", "name": "Reject Conveyor", "category": "Quality Control", "type": "Conveyor", "task": "تجميع ونقل العلب المرفوضة بعيدًا عن خط الإنتاج."},
  components: [
    {"id": "CD-191", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب المرفوضة بين مراحل الإنتاج"},
    {"id": "CD-192", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-193", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-194", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-195", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-196", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب المرفوضة ومراقبة تدفقها"},
    {"id": "CD-197", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب المرفوضة ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-133", "componentId": "CD-191", "rootCause": "الاحتكاك المستمر بين العلب المرفوضة وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب المرفوضة أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-133", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-134", "componentId": "CD-195", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب المرفوضة", "corrective": {"id": "CM-134", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-135", "componentId": "CD-196", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب المرفوضة وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-135", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-136", "componentId": "CD-192", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب المرفوضة إلى الماكينة التالية", "corrective": {"id": "CM-136", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-137", "componentId": "CD-191", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب المرفوضة في الماكينة السابقة", "corrective": {"id": "CM-137", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-131", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-191"},
    {"id": "PM-132", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-195"},
    {"id": "PM-133", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-196"},
    {"id": "PM-134", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-193"},
    {"id": "PM-135", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-192"},
  ],
  io: [
    {"id": "MO-440", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-441", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-442", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-443", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-444", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-445", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-446", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-447", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-448", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-449", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-450", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-451", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-452", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-453", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
    {"id": "MO-554", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
  ],
};
