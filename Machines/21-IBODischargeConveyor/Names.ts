import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* IBO Discharge Conveyor (M-21) - measurements                       */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-343", name: "Operating Time" },
  IdleTime:                  { id: "MO-344", name: "Idle Time" },
  Temperature:               { id: "MO-345", name: "Temperature" },
  VibrationVelocity:         { id: "MO-346", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-347", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-348", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-349", name: "Active Energy" },
  ActivePower:               { id: "MO-350", name: "Active Power" },
  Voltage:                   { id: "MO-351", name: "Voltage" },
  Current:                   { id: "MO-352", name: "Current" },
  PowerFactor:               { id: "MO-353", name: "Power Factor" },
  TotalProduction:           { id: "MO-354", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-355", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-356", name: "Roller Rotation Speed" },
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

export const IBODischargeConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-41", name: "Stop" },
  ON:   { id: "OPM-42", name: "ON" },
} as const;

export type IBODischargeConveyorOperatingModeType =
  IdentityOf<typeof IBODischargeConveyor_OperatingModeIdentity>;

export type OperatingModeID = IBODischargeConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const IBODischargeConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-103",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-104",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-105",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof IBODischargeConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const IBODischargeConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-106",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-107",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof IBODischargeConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const IBODischargeConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-103",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-104",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-105",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-106",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-107",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof IBODischargeConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-103": "CM-103",
  "F-104": "CM-104",
  "F-105": "CM-105",
  "F-106": "CM-106",
  "F-107": "CM-107",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-103": "F-103",
  "CM-104": "F-104",
  "CM-105": "F-105",
  "CM-106": "F-106",
  "CM-107": "F-107",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const IBODischargeConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-101",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-102",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-103",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-104",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-105",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof IBODischargeConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const IBODischargeConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-101": 1, // Every day
  "PM-102": 7, // Every 7 days
  "PM-103": 7, // Every 7 days
  "PM-104": 30, // Every 30 days
  "PM-105": 30, // Every 30 days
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
  machine: {"id": "M-21", "name": "IBO Discharge Conveyor", "category": "Thermal Processing", "type": "Conveyor", "task": "نقل العلب بعد الفرن الداخلي إلى ناقل الفرن الداخلي."},
  components: [
    {"id": "CD-149", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب بين مراحل الإنتاج"},
    {"id": "CD-150", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-151", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-152", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-153", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-154", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب ومراقبة تدفقها"},
    {"id": "CD-155", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-103", "componentId": "CD-149", "rootCause": "الاحتكاك المستمر بين العلب وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-103", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-104", "componentId": "CD-153", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب", "corrective": {"id": "CM-104", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-105", "componentId": "CD-154", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-105", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-106", "componentId": "CD-150", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب إلى الماكينة التالية", "corrective": {"id": "CM-106", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-107", "componentId": "CD-149", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب في الماكينة السابقة", "corrective": {"id": "CM-107", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-101", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-149"},
    {"id": "PM-102", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-153"},
    {"id": "PM-103", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-154"},
    {"id": "PM-104", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-151"},
    {"id": "PM-105", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-150"},
  ],
  io: [
    {"id": "MO-343", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-344", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-345", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-346", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-347", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-348", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-349", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-350", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-351", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-352", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-353", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-354", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-355", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-356", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
