import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Washer Discharge Conveyor (M-11) - measurements                    */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-178", name: "Operating Time" },
  IdleTime:                  { id: "MO-179", name: "Idle Time" },
  Temperature:               { id: "MO-180", name: "Temperature" },
  VibrationVelocity:         { id: "MO-181", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-182", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-183", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-184", name: "Active Energy" },
  ActivePower:               { id: "MO-185", name: "Active Power" },
  Voltage:                   { id: "MO-186", name: "Voltage" },
  Current:                   { id: "MO-187", name: "Current" },
  PowerFactor:               { id: "MO-188", name: "Power Factor" },
  TotalProduction:           { id: "MO-189", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-190", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-191", name: "Roller Rotation Speed" },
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

export const WasherDischargeConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-21", name: "Stop" },
  ON:   { id: "OPM-22", name: "ON" },
} as const;

export type WasherDischargeConveyorOperatingModeType =
  IdentityOf<typeof WasherDischargeConveyor_OperatingModeIdentity>;

export type OperatingModeID = WasherDischargeConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const WasherDischargeConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-053",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-054",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-055",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof WasherDischargeConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const WasherDischargeConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-056",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-057",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof WasherDischargeConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const WasherDischargeConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-053",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-054",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-055",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-056",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-057",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof WasherDischargeConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-053": "CM-053",
  "F-054": "CM-054",
  "F-055": "CM-055",
  "F-056": "CM-056",
  "F-057": "CM-057",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-053": "F-053",
  "CM-054": "F-054",
  "CM-055": "F-055",
  "CM-056": "F-056",
  "CM-057": "F-057",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const WasherDischargeConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-051",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-052",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-053",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-054",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-055",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof WasherDischargeConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const WasherDischargeConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-051": 1, // Every day
  "PM-052": 7, // Every 7 days
  "PM-053": 7, // Every 7 days
  "PM-054": 30, // Every 30 days
  "PM-055": 30, // Every 30 days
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
  machine: {"id": "M-11", "name": "Washer Discharge Conveyor", "category": "Washing", "type": "Conveyor", "task": "نقل العلب المغسولة من الغسالة إلى ماكينة الطباعة."},
  components: [
    {"id": "CD-79", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب المغسولة بين مراحل الإنتاج"},
    {"id": "CD-80", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-81", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-82", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-83", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-84", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب المغسولة ومراقبة تدفقها"},
    {"id": "CD-85", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب المغسولة ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-053", "componentId": "CD-79", "rootCause": "الاحتكاك المستمر بين العلب المغسولة وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب المغسولة أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-053", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-054", "componentId": "CD-83", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب المغسولة", "corrective": {"id": "CM-054", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-055", "componentId": "CD-84", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب المغسولة وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-055", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-056", "componentId": "CD-80", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب المغسولة إلى الماكينة التالية", "corrective": {"id": "CM-056", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-057", "componentId": "CD-79", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب المغسولة في الماكينة السابقة", "corrective": {"id": "CM-057", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-051", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-79"},
    {"id": "PM-052", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-83"},
    {"id": "PM-053", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-84"},
    {"id": "PM-054", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-81"},
    {"id": "PM-055", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-80"},
  ],
  io: [
    {"id": "MO-178", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-179", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-180", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-181", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-182", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-183", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-184", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-185", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-186", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-187", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-188", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-189", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-190", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-191", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
