import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Scrap Conveyor (M-9) - measurements                                */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-143", name: "Operating Time" },
  IdleTime:                  { id: "MO-144", name: "Idle Time" },
  Temperature:               { id: "MO-145", name: "Temperature" },
  VibrationVelocity:         { id: "MO-146", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-147", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-148", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-149", name: "Active Energy" },
  ActivePower:               { id: "MO-150", name: "Active Power" },
  Voltage:                   { id: "MO-151", name: "Voltage" },
  Current:                   { id: "MO-152", name: "Current" },
  PowerFactor:               { id: "MO-153", name: "Power Factor" },
  ScrapQuantity:             { id: "MO-154", name: "Scrap Quantity" },
  ConveyorSpeed:             { id: "MO-155", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-156", name: "Roller Rotation Speed" },
  TotalProduction:           { id: "MO-553", name: "Total Production" },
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

export const ScrapConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-17", name: "Stop" },
  ON:   { id: "OPM-18", name: "ON" },
} as const;

export type ScrapConveyorOperatingModeType =
  IdentityOf<typeof ScrapConveyor_OperatingModeIdentity>;

export type OperatingModeID = ScrapConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const ScrapConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-043",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-044",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-045",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof ScrapConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const ScrapConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-046",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-047",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof ScrapConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const ScrapConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-043",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-044",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-045",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-046",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-047",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof ScrapConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-043": "CM-043",
  "F-044": "CM-044",
  "F-045": "CM-045",
  "F-046": "CM-046",
  "F-047": "CM-047",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-043": "F-043",
  "CM-044": "F-044",
  "CM-045": "F-045",
  "CM-046": "F-046",
  "CM-047": "F-047",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const ScrapConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-041",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-042",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-043",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-044",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-045",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof ScrapConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const ScrapConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-041": 1, // Every day
  "PM-042": 7, // Every 7 days
  "PM-043": 7, // Every 7 days
  "PM-044": 30, // Every 30 days
  "PM-045": 30, // Every 30 days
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
  machine: {"id": "M-9", "name": "Scrap Conveyor", "category": "Forming", "type": "Scrap Handling Equipment", "task": "نقل قصاصات الخردة الناتجة عن التقليم بعيدًا عن خط الإنتاج."},
  components: [
    {"id": "CD-65", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل قصاصات الخردة بين مراحل الإنتاج"},
    {"id": "CD-66", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-67", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-68", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-69", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-70", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف قصاصات الخردة ومراقبة تدفقها"},
    {"id": "CD-71", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه قصاصات الخردة ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-043", "componentId": "CD-65", "rootCause": "الاحتكاك المستمر بين قصاصات الخردة وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش قصاصات الخردة أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-043", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-044", "componentId": "CD-69", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم قصاصات الخردة", "corrective": {"id": "CM-044", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-045", "componentId": "CD-70", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف قصاصات الخردة وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-045", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-046", "componentId": "CD-66", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق قصاصات الخردة إلى الماكينة التالية", "corrective": {"id": "CM-046", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-047", "componentId": "CD-65", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم قصاصات الخردة في الماكينة السابقة", "corrective": {"id": "CM-047", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-041", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-65"},
    {"id": "PM-042", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-69"},
    {"id": "PM-043", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-70"},
    {"id": "PM-044", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-67"},
    {"id": "PM-045", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-66"},
  ],
  io: [
    {"id": "MO-143", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-144", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-145", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-146", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-147", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-148", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-149", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-150", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-151", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-152", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-153", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-154", "specId": "MS-10", "notes": "لقياس كمية الخردة الناتجة."},
    {"id": "MO-155", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-156", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
    {"id": "MO-553", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
  ],
};
