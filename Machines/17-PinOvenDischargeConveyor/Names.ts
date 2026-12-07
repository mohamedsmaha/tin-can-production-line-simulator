import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Pin Oven Discharge Conveyor (M-17) - measurements                  */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-279", name: "Operating Time" },
  IdleTime:                  { id: "MO-280", name: "Idle Time" },
  Temperature:               { id: "MO-281", name: "Temperature" },
  VibrationVelocity:         { id: "MO-282", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-283", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-284", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-285", name: "Active Energy" },
  ActivePower:               { id: "MO-286", name: "Active Power" },
  Voltage:                   { id: "MO-287", name: "Voltage" },
  Current:                   { id: "MO-288", name: "Current" },
  PowerFactor:               { id: "MO-289", name: "Power Factor" },
  TotalProduction:           { id: "MO-290", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-291", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-292", name: "Roller Rotation Speed" },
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

export const PinOvenDischargeConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-33", name: "Stop" },
  ON:   { id: "OPM-34", name: "ON" },
} as const;

export type PinOvenDischargeConveyorOperatingModeType =
  IdentityOf<typeof PinOvenDischargeConveyor_OperatingModeIdentity>;

export type OperatingModeID = PinOvenDischargeConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const PinOvenDischargeConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-083",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-084",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-085",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof PinOvenDischargeConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const PinOvenDischargeConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-086",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-087",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof PinOvenDischargeConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const PinOvenDischargeConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-083",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-084",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-085",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-086",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-087",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof PinOvenDischargeConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-083": "CM-083",
  "F-084": "CM-084",
  "F-085": "CM-085",
  "F-086": "CM-086",
  "F-087": "CM-087",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-083": "F-083",
  "CM-084": "F-084",
  "CM-085": "F-085",
  "CM-086": "F-086",
  "CM-087": "F-087",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const PinOvenDischargeConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-081",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-082",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-083",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-084",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-085",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof PinOvenDischargeConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const PinOvenDischargeConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-081": 1, // Every day
  "PM-082": 7, // Every 7 days
  "PM-083": 7, // Every 7 days
  "PM-084": 30, // Every 30 days
  "PM-085": 30, // Every 30 days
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
  machine: {"id": "M-17", "name": "Pin Oven Discharge Conveyor", "category": "Thermal Processing", "type": "Conveyor", "task": "نقل العلب بعد خروجها من فرن التجفيف إلى ناقل الطلاء الداخلي."},
  components: [
    {"id": "CD-121", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب بين مراحل الإنتاج"},
    {"id": "CD-122", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-123", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-124", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-125", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-126", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب ومراقبة تدفقها"},
    {"id": "CD-127", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-083", "componentId": "CD-121", "rootCause": "الاحتكاك المستمر بين العلب وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-083", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-084", "componentId": "CD-125", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب", "corrective": {"id": "CM-084", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-085", "componentId": "CD-126", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-085", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-086", "componentId": "CD-122", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب إلى الماكينة التالية", "corrective": {"id": "CM-086", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-087", "componentId": "CD-121", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب في الماكينة السابقة", "corrective": {"id": "CM-087", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-081", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-121"},
    {"id": "PM-082", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-125"},
    {"id": "PM-083", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-126"},
    {"id": "PM-084", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-123"},
    {"id": "PM-085", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-122"},
  ],
  io: [
    {"id": "MO-279", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-280", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-281", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-282", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-283", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-284", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-285", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-286", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-287", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-288", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-289", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-290", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-291", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-292", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
