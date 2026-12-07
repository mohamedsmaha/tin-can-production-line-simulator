import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Printing Transfer Conveyor (M-13) - measurements                   */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-215", name: "Operating Time" },
  IdleTime:                  { id: "MO-216", name: "Idle Time" },
  Temperature:               { id: "MO-217", name: "Temperature" },
  VibrationVelocity:         { id: "MO-218", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-219", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-220", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-221", name: "Active Energy" },
  ActivePower:               { id: "MO-222", name: "Active Power" },
  Voltage:                   { id: "MO-223", name: "Voltage" },
  Current:                   { id: "MO-224", name: "Current" },
  PowerFactor:               { id: "MO-225", name: "Power Factor" },
  TotalProduction:           { id: "MO-226", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-227", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-228", name: "Roller Rotation Speed" },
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

export const PrintingTransferConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-25", name: "Stop" },
  ON:   { id: "OPM-26", name: "ON" },
} as const;

export type PrintingTransferConveyorOperatingModeType =
  IdentityOf<typeof PrintingTransferConveyor_OperatingModeIdentity>;

export type OperatingModeID = PrintingTransferConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const PrintingTransferConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-063",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-064",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-065",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof PrintingTransferConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const PrintingTransferConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-066",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-067",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof PrintingTransferConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const PrintingTransferConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-063",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-064",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-065",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-066",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-067",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof PrintingTransferConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-063": "CM-063",
  "F-064": "CM-064",
  "F-065": "CM-065",
  "F-066": "CM-066",
  "F-067": "CM-067",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-063": "F-063",
  "CM-064": "F-064",
  "CM-065": "F-065",
  "CM-066": "F-066",
  "CM-067": "F-067",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const PrintingTransferConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-061",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-062",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-063",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-064",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-065",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof PrintingTransferConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const PrintingTransferConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-061": 1, // Every day
  "PM-062": 7, // Every 7 days
  "PM-063": 7, // Every 7 days
  "PM-064": 30, // Every 30 days
  "PM-065": 30, // Every 30 days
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
  machine: {"id": "M-13", "name": "Printing Transfer Conveyor", "category": "Printing & Coating", "type": "Conveyor", "task": "نقل العلب المطبوعة إلى ماكينة الطلاء الخارجي."},
  components: [
    {"id": "CD-93", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب المطبوعة بين مراحل الإنتاج"},
    {"id": "CD-94", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-95", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-96", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-97", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-98", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب المطبوعة ومراقبة تدفقها"},
    {"id": "CD-99", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب المطبوعة ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-063", "componentId": "CD-93", "rootCause": "الاحتكاك المستمر بين العلب المطبوعة وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب المطبوعة أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-063", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-064", "componentId": "CD-97", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب المطبوعة", "corrective": {"id": "CM-064", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-065", "componentId": "CD-98", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب المطبوعة وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-065", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-066", "componentId": "CD-94", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب المطبوعة إلى الماكينة التالية", "corrective": {"id": "CM-066", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-067", "componentId": "CD-93", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب المطبوعة في الماكينة السابقة", "corrective": {"id": "CM-067", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-061", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-93"},
    {"id": "PM-062", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-97"},
    {"id": "PM-063", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-98"},
    {"id": "PM-064", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-95"},
    {"id": "PM-065", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-94"},
  ],
  io: [
    {"id": "MO-215", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-216", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-217", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-218", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-219", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-220", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-221", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-222", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-223", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-224", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-225", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-226", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-227", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-228", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
