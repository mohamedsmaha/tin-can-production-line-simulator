import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Palletizer (M-29) - measurements                                   */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-468", name: "Operating Time" },
  IdleTime:                  { id: "MO-469", name: "Idle Time" },
  Temperature:               { id: "MO-470", name: "Temperature" },
  VibrationVelocity:         { id: "MO-471", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-472", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-473", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-474", name: "Active Energy" },
  ActivePower:               { id: "MO-475", name: "Active Power" },
  Voltage:                   { id: "MO-476", name: "Voltage" },
  Current:                   { id: "MO-477", name: "Current" },
  PowerFactor:               { id: "MO-478", name: "Power Factor" },
  TotalProduction:           { id: "MO-479", name: "Total Production" },
  ActualProductionSpeed:     { id: "MO-480", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-481", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-482", name: "Changeover Time" },
  CompressedAirConsumption:  { id: "MO-483", name: "Compressed Air Consumption" },
  PalletsCompleted:          { id: "MO-484", name: "Pallets Completed" },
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

export const Palletizer_OperatingModeIdentity = {
  Stop: { id: "OPM-57", name: "Stop" },
  ON:   { id: "OPM-58", name: "ON" },
} as const;

export type PalletizerOperatingModeType =
  IdentityOf<typeof Palletizer_OperatingModeIdentity>;

export type OperatingModeID = PalletizerOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const Palletizer_FailureIdentity = {
  GripperPadWear: {
    id: "F-143",
    name: "Gripper Pad Wear",
  },
  LayerSensorContamination: {
    id: "F-144",
    name: "Layer Sensor Contamination",
  },
  LightCurtainDetectionLoss: {
    id: "F-145",
    name: "Light Curtain Detection Loss",
  },
} as const;

export type FailureType = IdentityOf<typeof Palletizer_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const Palletizer_BreakdownIdentity = {
  LiftGearboxFailure: {
    id: "F-146",
    name: "Lift Gearbox Failure",
  },
  ServoMotorFault: {
    id: "F-147",
    name: "Servo Motor Fault",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof Palletizer_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const Palletizer_CorrectiveMaintenanceIdentity = {
  GripperPadReplacement: {
    id: "CM-143",
    name: "Gripper Pad Replacement",
  },
  LayerSensorCleaningAndAdjustment: {
    id: "CM-144",
    name: "Layer Sensor Cleaning and Adjustment",
  },
  LightCurtainCleaningAndTest: {
    id: "CM-145",
    name: "Light Curtain Cleaning and Test",
  },
  LiftGearboxReplacement: {
    id: "CM-146",
    name: "Lift Gearbox Replacement",
  },
  ServoMotorInspectionAndReplacement: {
    id: "CM-147",
    name: "Servo Motor Inspection and Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof Palletizer_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-143": "CM-143",
  "F-144": "CM-144",
  "F-145": "CM-145",
  "F-146": "CM-146",
  "F-147": "CM-147",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-143": "F-143",
  "CM-144": "F-144",
  "CM-145": "F-145",
  "CM-146": "F-146",
  "CM-147": "F-147",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const Palletizer_PreventiveMaintenanceIdentity = {
  GripperPadInspection: {
    id: "PM-141",
    name: "Gripper Pad Inspection",
  },
  LayerSensorCleaning: {
    id: "PM-142",
    name: "Layer Sensor Cleaning",
  },
  LightCurtainCleaningAndTest: {
    id: "PM-143",
    name: "Light Curtain Cleaning and Test",
  },
  LiftGearboxOilInspection: {
    id: "PM-144",
    name: "Lift Gearbox Oil Inspection",
  },
  ServoMotorInspection: {
    id: "PM-145",
    name: "Servo Motor Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof Palletizer_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const Palletizer_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-141": 7, // Every 7 days
  "PM-142": 7, // Every 7 days
  "PM-143": 7, // Every 7 days
  "PM-144": 30, // Every 30 days
  "PM-145": 90, // Every 90 days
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
  machine: {"id": "M-29", "name": "Palletizer", "category": "Packaging", "type": "Material Handling Equipment", "task": "تجميع العلب في طبقات وتحميلها على الباليتات."},
  components: [
    {"id": "CD-205", "categoryId": "CC-1", "name": "Gripper Pads", "description": "مسك طبقة العلب أثناء النقل"},
    {"id": "CD-206", "categoryId": "CC-6", "name": "Layer Sensor", "description": "اكتشاف اكتمال طبقة العلب"},
    {"id": "CD-207", "categoryId": "CC-9", "name": "Light Curtain", "description": "حماية منطقة العمل وإيقاف الحركة عند الدخول"},
    {"id": "CD-208", "categoryId": "CC-7", "name": "Lift Gearbox", "description": "رفع وخفض رأس الباليتايزر"},
    {"id": "CD-209", "categoryId": "CC-2", "name": "Servo Motor", "description": "تحريك رأس الباليتايزر بدقة"},
    {"id": "CD-210", "categoryId": "CC-5", "name": "PLC Control", "description": "التحكم في نمط التحميل"},
    {"id": "CD-211", "categoryId": "CC-1", "name": "Pallet Feeder", "description": "تغذية الباليتات الفارغة"},
  ],
  failureModes: [
    {"id": "F-143", "componentId": "CD-205", "rootCause": "الاحتكاك والضغط المتكرر", "kind": "Degradation", "failureMode": "Gripper Pad Wear", "effect": "انزلاق العلب وسقوطها أثناء النقل", "corrective": {"id": "CM-143", "activity": "استبدال وسادة المسك"}},
    {"id": "F-144", "componentId": "CD-206", "rootCause": "تراكم الأتربة على الحساس", "kind": "Degradation", "failureMode": "Layer Sensor Contamination", "effect": "خطأ في عد الطبقات وتحميل غير صحيح", "corrective": {"id": "CM-144", "activity": "تنظيف حساس الطبقة وضبطه"}},
    {"id": "F-145", "componentId": "CD-207", "rootCause": "اتساخ العدسة أو انحراف المحاذاة", "kind": "Degradation", "failureMode": "Light Curtain Detection Loss", "effect": "توقف الباليتايزر بدون سبب وفقدان الإنتاج", "corrective": {"id": "CM-145", "activity": "تنظيف ستارة الضوء واختبارها"}},
    {"id": "F-146", "componentId": "CD-208", "rootCause": "التآكل الناتج عن الأحمال الثقيلة", "kind": "Breakdown", "failureMode": "Lift Gearbox Failure", "effect": "توقف الرفع واحتمال سقوط الحمل", "corrective": {"id": "CM-146", "activity": "استبدال علبة تروس الرفع"}},
    {"id": "F-147", "componentId": "CD-209", "rootCause": "ارتفاع الحرارة أو عطل في وحدة التحكم", "kind": "Breakdown", "failureMode": "Servo Motor Fault", "effect": "توقف رأس الباليتايزر", "corrective": {"id": "CM-147", "activity": "فحص محرك السيرفو واستبداله"}},
  ],
  preventive: [
    {"id": "PM-141", "frequency": 15, "unit": "Day", "activity": "فحص وسادة المسك", "componentId": "CD-205"},
    {"id": "PM-142", "frequency": 15, "unit": "Day", "activity": "تنظيف حساس الطبقة", "componentId": "CD-206"},
    {"id": "PM-143", "frequency": 15, "unit": "Day", "activity": "تنظيف ستارة الضوء واختبار عملها", "componentId": "CD-207"},
    {"id": "PM-144", "frequency": 30, "unit": "Day", "activity": "فحص زيت علبة تروس الرفع", "componentId": "CD-208"},
    {"id": "PM-145", "frequency": 90, "unit": "Day", "activity": "فحص محرك السيرفو", "componentId": "CD-209"},
  ],
  io: [
    {"id": "MO-468", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-469", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-470", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-471", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-472", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-473", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-474", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-475", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-476", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-477", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-478", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-479", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-480", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-481", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-482", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-483", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-484", "specId": "MS-80", "notes": "لقياس عدد الباليتات المكتملة."},
  ],
};
