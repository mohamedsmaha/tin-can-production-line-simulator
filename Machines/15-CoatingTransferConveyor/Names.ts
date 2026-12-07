import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Coating Transfer Conveyor (M-15) - measurements                    */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-249", name: "Operating Time" },
  IdleTime:                  { id: "MO-250", name: "Idle Time" },
  Temperature:               { id: "MO-251", name: "Temperature" },
  VibrationVelocity:         { id: "MO-252", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-253", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-254", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-255", name: "Active Energy" },
  ActivePower:               { id: "MO-256", name: "Active Power" },
  Voltage:                   { id: "MO-257", name: "Voltage" },
  Current:                   { id: "MO-258", name: "Current" },
  PowerFactor:               { id: "MO-259", name: "Power Factor" },
  TotalProduction:           { id: "MO-260", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-261", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-262", name: "Roller Rotation Speed" },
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

export const CoatingTransferConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-29", name: "Stop" },
  ON:   { id: "OPM-30", name: "ON" },
} as const;

export type CoatingTransferConveyorOperatingModeType =
  IdentityOf<typeof CoatingTransferConveyor_OperatingModeIdentity>;

export type OperatingModeID = CoatingTransferConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const CoatingTransferConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-073",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-074",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-075",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof CoatingTransferConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const CoatingTransferConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-076",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-077",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof CoatingTransferConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const CoatingTransferConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-073",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-074",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-075",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-076",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-077",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof CoatingTransferConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-073": "CM-073",
  "F-074": "CM-074",
  "F-075": "CM-075",
  "F-076": "CM-076",
  "F-077": "CM-077",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-073": "F-073",
  "CM-074": "F-074",
  "CM-075": "F-075",
  "CM-076": "F-076",
  "CM-077": "F-077",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const CoatingTransferConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-071",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-072",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-073",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-074",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-075",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof CoatingTransferConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const CoatingTransferConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-071": 1, // Every day
  "PM-072": 7, // Every 7 days
  "PM-073": 7, // Every 7 days
  "PM-074": 30, // Every 30 days
  "PM-075": 30, // Every 30 days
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
  machine: {"id": "M-15", "name": "Coating Transfer Conveyor", "category": "Printing & Coating", "type": "Conveyor", "task": "نقل العلب بعد الطلاء الخارجي إلى فرن التجفيف."},
  components: [
    {"id": "CD-107", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب المطلية بين مراحل الإنتاج"},
    {"id": "CD-108", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-109", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-110", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-111", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-112", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب المطلية ومراقبة تدفقها"},
    {"id": "CD-113", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب المطلية ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-073", "componentId": "CD-107", "rootCause": "الاحتكاك المستمر بين العلب المطلية وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب المطلية أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-073", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-074", "componentId": "CD-111", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب المطلية", "corrective": {"id": "CM-074", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-075", "componentId": "CD-112", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب المطلية وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-075", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-076", "componentId": "CD-108", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب المطلية إلى الماكينة التالية", "corrective": {"id": "CM-076", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-077", "componentId": "CD-107", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب المطلية في الماكينة السابقة", "corrective": {"id": "CM-077", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-071", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-107"},
    {"id": "PM-072", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-111"},
    {"id": "PM-073", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-112"},
    {"id": "PM-074", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-109"},
    {"id": "PM-075", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-108"},
  ],
  io: [
    {"id": "MO-249", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-250", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-251", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-252", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-253", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-254", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-255", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-256", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-257", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-258", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-259", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-260", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-261", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-262", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
