import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Body Transfer Conveyor (M-6) - measurements                        */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-96", name: "Operating Time" },
  IdleTime:                  { id: "MO-97", name: "Idle Time" },
  Temperature:               { id: "MO-98", name: "Temperature" },
  VibrationVelocity:         { id: "MO-99", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-100", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-101", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-102", name: "Active Energy" },
  ActivePower:               { id: "MO-103", name: "Active Power" },
  Voltage:                   { id: "MO-104", name: "Voltage" },
  Current:                   { id: "MO-105", name: "Current" },
  PowerFactor:               { id: "MO-106", name: "Power Factor" },
  TotalProduction:           { id: "MO-107", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-108", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-109", name: "Roller Rotation Speed" },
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

export const BodyTransferConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-11", name: "Stop" },
  ON:   { id: "OPM-12", name: "ON" },
} as const;

export type BodyTransferConveyorOperatingModeType =
  IdentityOf<typeof BodyTransferConveyor_OperatingModeIdentity>;

export type OperatingModeID = BodyTransferConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const BodyTransferConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-028",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-029",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-030",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof BodyTransferConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const BodyTransferConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-031",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-032",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof BodyTransferConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const BodyTransferConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-028",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-029",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-030",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-031",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-032",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof BodyTransferConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-028": "CM-028",
  "F-029": "CM-029",
  "F-030": "CM-030",
  "F-031": "CM-031",
  "F-032": "CM-032",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-028": "F-028",
  "CM-029": "F-029",
  "CM-030": "F-030",
  "CM-031": "F-031",
  "CM-032": "F-032",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const BodyTransferConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-026",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-027",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-028",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-029",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-030",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof BodyTransferConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const BodyTransferConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-026": 1, // Every day
  "PM-027": 7, // Every 7 days
  "PM-028": 7, // Every 7 days
  "PM-029": 30, // Every 30 days
  "PM-030": 30, // Every 30 days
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
  machine: {"id": "M-6", "name": "Body Transfer Conveyor", "category": "Forming", "type": "Conveyor", "task": "نقل أجسام العلب من ماكينة السحب والتشكيل إلى ماكينة التقليم بشكل منتظم."},
  components: [
    {"id": "CD-44", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل أجسام العلب بين مراحل الإنتاج"},
    {"id": "CD-45", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-46", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-47", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-48", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-49", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف أجسام العلب ومراقبة تدفقها"},
    {"id": "CD-50", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه أجسام العلب ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-028", "componentId": "CD-44", "rootCause": "الاحتكاك المستمر بين أجسام العلب وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش أجسام العلب أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-028", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-029", "componentId": "CD-48", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم أجسام العلب", "corrective": {"id": "CM-029", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-030", "componentId": "CD-49", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف أجسام العلب وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-030", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-031", "componentId": "CD-45", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق أجسام العلب إلى الماكينة التالية", "corrective": {"id": "CM-031", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-032", "componentId": "CD-44", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم أجسام العلب في الماكينة السابقة", "corrective": {"id": "CM-032", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-026", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-44"},
    {"id": "PM-027", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-48"},
    {"id": "PM-028", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-49"},
    {"id": "PM-029", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-46"},
    {"id": "PM-030", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-45"},
  ],
  io: [
    {"id": "MO-96", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-97", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-98", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-99", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-100", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-101", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-102", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-103", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-104", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-105", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-106", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-107", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-108", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-109", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
