import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Oven Internal Conveyor (M-22) - measurements                       */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-357", name: "Operating Time" },
  IdleTime:                  { id: "MO-358", name: "Idle Time" },
  Temperature:               { id: "MO-359", name: "Temperature" },
  VibrationVelocity:         { id: "MO-360", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-361", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-362", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-363", name: "Active Energy" },
  ActivePower:               { id: "MO-364", name: "Active Power" },
  Voltage:                   { id: "MO-365", name: "Voltage" },
  Current:                   { id: "MO-366", name: "Current" },
  PowerFactor:               { id: "MO-367", name: "Power Factor" },
  TotalProduction:           { id: "MO-368", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-369", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-370", name: "Roller Rotation Speed" },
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

export const OvenInternalConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-43", name: "Stop" },
  ON:   { id: "OPM-44", name: "ON" },
} as const;

export type OvenInternalConveyorOperatingModeType =
  IdentityOf<typeof OvenInternalConveyor_OperatingModeIdentity>;

export type OperatingModeID = OvenInternalConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const OvenInternalConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-108",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-109",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-110",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof OvenInternalConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const OvenInternalConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-111",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-112",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof OvenInternalConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const OvenInternalConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-108",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-109",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-110",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-111",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-112",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof OvenInternalConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-108": "CM-108",
  "F-109": "CM-109",
  "F-110": "CM-110",
  "F-111": "CM-111",
  "F-112": "CM-112",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-108": "F-108",
  "CM-109": "F-109",
  "CM-110": "F-110",
  "CM-111": "F-111",
  "CM-112": "F-112",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const OvenInternalConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-106",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-107",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-108",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-109",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-110",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof OvenInternalConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const OvenInternalConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-106": 1, // Every day
  "PM-107": 7, // Every 7 days
  "PM-108": 7, // Every 7 days
  "PM-109": 30, // Every 30 days
  "PM-110": 30, // Every 30 days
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
  machine: {"id": "M-22", "name": "Oven Internal Conveyor", "category": "Thermal Processing", "type": "Conveyor", "task": "نقل العلب داخل منطقة الفرن وتغذية ماكينة التضييق والفلنجة."},
  components: [
    {"id": "CD-156", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب بين مراحل الإنتاج"},
    {"id": "CD-157", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-158", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-159", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-160", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-161", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب ومراقبة تدفقها"},
    {"id": "CD-162", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-108", "componentId": "CD-156", "rootCause": "الاحتكاك المستمر بين العلب وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-108", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-109", "componentId": "CD-160", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب", "corrective": {"id": "CM-109", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-110", "componentId": "CD-161", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-110", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-111", "componentId": "CD-157", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب إلى الماكينة التالية", "corrective": {"id": "CM-111", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-112", "componentId": "CD-156", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب في الماكينة السابقة", "corrective": {"id": "CM-112", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-106", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-156"},
    {"id": "PM-107", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-160"},
    {"id": "PM-108", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-161"},
    {"id": "PM-109", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-158"},
    {"id": "PM-110", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-157"},
  ],
  io: [
    {"id": "MO-357", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-358", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-359", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-360", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-361", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-362", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-363", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-364", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-365", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-366", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-367", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-368", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-369", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-370", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
