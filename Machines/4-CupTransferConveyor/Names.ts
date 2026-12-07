import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Cup Transfer Conveyor (M-4) - measurements                         */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-60", name: "Operating Time" },
  IdleTime:                  { id: "MO-61", name: "Idle Time" },
  Temperature:               { id: "MO-62", name: "Temperature" },
  VibrationVelocity:         { id: "MO-63", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-64", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-65", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-66", name: "Active Energy" },
  ActivePower:               { id: "MO-67", name: "Active Power" },
  Voltage:                   { id: "MO-68", name: "Voltage" },
  Current:                   { id: "MO-69", name: "Current" },
  PowerFactor:               { id: "MO-70", name: "Power Factor" },
  TotalProduction:           { id: "MO-71", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-72", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-73", name: "Roller Rotation Speed" },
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

export const CupTransferConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-7", name: "Stop" },
  ON:   { id: "OPM-8", name: "ON" },
} as const;

export type CupTransferConveyorOperatingModeType =
  IdentityOf<typeof CupTransferConveyor_OperatingModeIdentity>;

export type OperatingModeID = CupTransferConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const CupTransferConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-018",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-019",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-020",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof CupTransferConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const CupTransferConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-021",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-022",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof CupTransferConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const CupTransferConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-018",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-019",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-020",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-021",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-022",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof CupTransferConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-018": "CM-018",
  "F-019": "CM-019",
  "F-020": "CM-020",
  "F-021": "CM-021",
  "F-022": "CM-022",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-018": "F-018",
  "CM-019": "F-019",
  "CM-020": "F-020",
  "CM-021": "F-021",
  "CM-022": "F-022",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const CupTransferConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-016",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-017",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-018",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-019",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-020",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof CupTransferConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const CupTransferConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-016": 1, // Every day
  "PM-017": 7, // Every 7 days
  "PM-018": 7, // Every 7 days
  "PM-019": 30, // Every 30 days
  "PM-020": 30, // Every 30 days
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
  machine: {"id": "M-4", "name": "Cup Transfer Conveyor", "category": "Forming", "type": "Conveyor", "task": "نقل الأكواب بين مراحل الإنتاج وتغذية الماكينة التالية بشكل منتظم."},
  components: [
    {"id": "CD-30", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل الأكواب بين مراحل الإنتاج"},
    {"id": "CD-31", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-32", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-33", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-34", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-35", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف الأكواب ومراقبة تدفقها"},
    {"id": "CD-36", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه الأكواب ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-018", "componentId": "CD-30", "rootCause": "الاحتكاك المستمر بين الأكواب وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش الأكواب أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-018", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-019", "componentId": "CD-34", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم الأكواب", "corrective": {"id": "CM-019", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-020", "componentId": "CD-35", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف الأكواب وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-020", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-021", "componentId": "CD-31", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق الأكواب إلى الماكينة التالية", "corrective": {"id": "CM-021", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-022", "componentId": "CD-30", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم الأكواب في الماكينة السابقة", "corrective": {"id": "CM-022", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-016", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-30"},
    {"id": "PM-017", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-34"},
    {"id": "PM-018", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-35"},
    {"id": "PM-019", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-32"},
    {"id": "PM-020", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-31"},
  ],
  io: [
    {"id": "MO-60", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-61", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-62", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-63", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-64", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-65", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-66", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-67", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-68", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-69", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-70", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-71", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-72", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-73", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
