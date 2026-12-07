import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Inspection Transfer Conveyor (M-26) - measurements                 */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-426", name: "Operating Time" },
  IdleTime:                  { id: "MO-427", name: "Idle Time" },
  Temperature:               { id: "MO-428", name: "Temperature" },
  VibrationVelocity:         { id: "MO-429", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-430", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-431", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-432", name: "Active Energy" },
  ActivePower:               { id: "MO-433", name: "Active Power" },
  Voltage:                   { id: "MO-434", name: "Voltage" },
  Current:                   { id: "MO-435", name: "Current" },
  PowerFactor:               { id: "MO-436", name: "Power Factor" },
  TotalProduction:           { id: "MO-437", name: "Total Production" },
  ConveyorSpeed:             { id: "MO-438", name: "Conveyor Speed" },
  RollerRotationSpeed:       { id: "MO-439", name: "Roller Rotation Speed" },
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

export const InspectionTransferConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-51", name: "Stop" },
  ON:   { id: "OPM-52", name: "ON" },
} as const;

export type InspectionTransferConveyorOperatingModeType =
  IdentityOf<typeof InspectionTransferConveyor_OperatingModeIdentity>;

export type OperatingModeID = InspectionTransferConveyorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const InspectionTransferConveyor_FailureIdentity = {
  BeltSurfaceWear: {
    id: "F-128",
    name: "Belt Surface Wear",
  },
  BeltElongation: {
    id: "F-129",
    name: "Belt Elongation",
  },
  SensorDetectionError: {
    id: "F-130",
    name: "Sensor Detection Error",
  },
} as const;

export type FailureType = IdentityOf<typeof InspectionTransferConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const InspectionTransferConveyor_BreakdownIdentity = {
  MotorFailure: {
    id: "F-131",
    name: "Motor Failure",
  },
  BeltBreakage: {
    id: "F-132",
    name: "Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof InspectionTransferConveyor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const InspectionTransferConveyor_CorrectiveMaintenanceIdentity = {
  BeltSurfaceInspectionAndReplacement: {
    id: "CM-128",
    name: "Belt Surface Inspection and Replacement",
  },
  BeltTensionAdjustment: {
    id: "CM-129",
    name: "Belt Tension Adjustment",
  },
  SensorCleaningAndRealignment: {
    id: "CM-130",
    name: "Sensor Cleaning and Realignment",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-131",
    name: "Drive Motor Inspection and Repair",
  },
  BeltSectionReplacement: {
    id: "CM-132",
    name: "Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof InspectionTransferConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-128": "CM-128",
  "F-129": "CM-129",
  "F-130": "CM-130",
  "F-131": "CM-131",
  "F-132": "CM-132",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-128": "F-128",
  "CM-129": "F-129",
  "CM-130": "F-130",
  "CM-131": "F-131",
  "CM-132": "F-132",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const InspectionTransferConveyor_PreventiveMaintenanceIdentity = {
  BeltConditionInspection: {
    id: "PM-126",
    name: "Belt Condition Inspection",
  },
  BeltTensionInspection: {
    id: "PM-127",
    name: "Belt Tension Inspection",
  },
  PhotoelectricSensorCleaning: {
    id: "PM-128",
    name: "Photoelectric Sensor Cleaning",
  },
  GearboxOilLevelInspection: {
    id: "PM-129",
    name: "Gearbox Oil Level Inspection",
  },
  DriveMotorInspection: {
    id: "PM-130",
    name: "Drive Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof InspectionTransferConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const InspectionTransferConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-126": 1, // Every day
  "PM-127": 7, // Every 7 days
  "PM-128": 7, // Every 7 days
  "PM-129": 30, // Every 30 days
  "PM-130": 30, // Every 30 days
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
  machine: {"id": "M-26", "name": "Inspection Transfer Conveyor", "category": "Quality Control", "type": "Conveyor", "task": "نقل العلب السليمة بعد الفحص إلى ناقل التجميع."},
  components: [
    {"id": "CD-184", "categoryId": "CC-7", "name": "Conveyor Belt / Chain", "description": "نقل العلب السليمة بين مراحل الإنتاج"},
    {"id": "CD-185", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل نظام النقل"},
    {"id": "CD-186", "categoryId": "CC-7", "name": "Gearbox", "description": "نقل الحركة والتحكم في سرعة السير"},
    {"id": "CD-187", "categoryId": "CC-7", "name": "Drive Sprocket / Pulley", "description": "نقل الحركة إلى السير"},
    {"id": "CD-188", "categoryId": "CC-7", "name": "Tensioning System", "description": "ضبط شد السير والمحافظة على كفاءة النقل"},
    {"id": "CD-189", "categoryId": "CC-6", "name": "Photoelectric Sensor", "description": "اكتشاف العلب السليمة ومراقبة تدفقها"},
    {"id": "CD-190", "categoryId": "CC-1", "name": "Guide Rails", "description": "توجيه العلب السليمة ومنع سقوطها"},
  ],
  failureModes: [
    {"id": "F-128", "componentId": "CD-184", "rootCause": "الاحتكاك المستمر بين العلب السليمة وسطح السير مع طول مدة التشغيل", "kind": "Degradation", "failureMode": "Belt Surface Wear", "effect": "خشونة سطح السير وزيادة احتمال خدش العلب السليمة أو تغيّر وضعها أثناء النقل", "corrective": {"id": "CM-128", "activity": "فحص سطح السير واستبدال الجزء المتآكل أو السير بالكامل عند الحاجة"}},
    {"id": "F-129", "componentId": "CD-188", "rootCause": "الأحمال المستمرة وارتخاء نظام الشد مع الوقت", "kind": "Degradation", "failureMode": "Belt Elongation", "effect": "انزلاق السير على البكرة وعدم انتظام سرعة النقل وتراكم العلب السليمة", "corrective": {"id": "CM-129", "activity": "ضبط شد السير وفحص نظام الشد واستبدال أي جزء ضعيف"}},
    {"id": "F-130", "componentId": "CD-189", "rootCause": "تراكم الأتربة أو الزيوت على عدسة الحساس أو انحراف زاويته", "kind": "Degradation", "failureMode": "Sensor Detection Error", "effect": "فقدان اكتشاف العلب السليمة وتوقف الناقل أو تشغيله بشكل غير صحيح", "corrective": {"id": "CM-130", "activity": "تنظيف الحساس وإعادة ضبط زاويته وفحص التوصيلات"}},
    {"id": "F-131", "componentId": "CD-185", "rootCause": "ارتفاع درجة حرارة المحرك أو تلف الملفات أو البلى في كراسي التحميل", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل وانقطاع تدفق العلب السليمة إلى الماكينة التالية", "corrective": {"id": "CM-131", "activity": "فحص المحرك وإصلاحه أو استبداله وقياس العزل والتيار"}},
    {"id": "F-132", "componentId": "CD-184", "rootCause": "الشد الزائد أو الحواف الحادة أو تعرض السير لحمل أكبر من طاقته", "kind": "Breakdown", "failureMode": "Belt Breakage", "effect": "انقطاع السير وتوقف النقل وتراكم العلب السليمة في الماكينة السابقة", "corrective": {"id": "CM-132", "activity": "استبدال الجزء المقطوع من السير وفحص أسباب القطع قبل التشغيل"}},
  ],
  preventive: [
    {"id": "PM-126", "frequency": 15, "unit": "Day", "activity": "فحص حالة سطح السير والتأكد من خلوه من التآكل أو التشققات", "componentId": "CD-184"},
    {"id": "PM-127", "frequency": 15, "unit": "Day", "activity": "فحص شد السير وضبطه عند الحاجة", "componentId": "CD-188"},
    {"id": "PM-128", "frequency": 15, "unit": "Day", "activity": "تنظيف الحساس الضوئي والتأكد من سلامة قراءاته", "componentId": "CD-189"},
    {"id": "PM-129", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس وتعويضه أو تغييره عند الحاجة", "componentId": "CD-186"},
    {"id": "PM-130", "frequency": 30, "unit": "Day", "activity": "فحص المحرك والتأكد من درجة حرارته والاهتزاز والتيار", "componentId": "CD-185"},
  ],
  io: [
    {"id": "MO-426", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-427", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-428", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-429", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-430", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-431", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-432", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-433", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-434", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-435", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-436", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-437", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-438", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-439", "specId": "MS-67", "notes": "لقياس سرعة دوران البكرات."},
  ],
};
