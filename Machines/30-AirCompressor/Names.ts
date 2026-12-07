import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Air Compressor (M-30) - measurements                               */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-485", name: "Operating Time" },
  IdleTime:                  { id: "MO-486", name: "Idle Time" },
  Temperature:               { id: "MO-487", name: "Temperature" },
  VibrationVelocity:         { id: "MO-488", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-489", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-490", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-491", name: "Active Energy" },
  ActivePower:               { id: "MO-492", name: "Active Power" },
  Voltage:                   { id: "MO-493", name: "Voltage" },
  Current:                   { id: "MO-494", name: "Current" },
  PowerFactor:               { id: "MO-495", name: "Power Factor" },
  Pressure:                  { id: "MO-496", name: "Pressure" },
  AirFlowRate:               { id: "MO-497", name: "Air Flow Rate" },
  LubricantConsumption:      { id: "MO-498", name: "Lubricant Consumption" },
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

export const AirCompressor_OperatingModeIdentity = {
  Stop: { id: "OPM-59", name: "Stop" },
  ON:   { id: "OPM-60", name: "ON" },
} as const;

export type AirCompressorOperatingModeType =
  IdentityOf<typeof AirCompressor_OperatingModeIdentity>;

export type OperatingModeID = AirCompressorOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const AirCompressor_FailureIdentity = {
  IntakeFilterClogging: {
    id: "F-148",
    name: "Intake Filter Clogging",
  },
  OilSeparatorSaturation: {
    id: "F-149",
    name: "Oil Separator Saturation",
  },
  CoolerFouling: {
    id: "F-150",
    name: "Cooler Fouling",
  },
} as const;

export type FailureType = IdentityOf<typeof AirCompressor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const AirCompressor_BreakdownIdentity = {
  AirendBearingFailure: {
    id: "F-151",
    name: "Airend Bearing Failure",
  },
  MotorFailure: {
    id: "F-152",
    name: "Motor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof AirCompressor_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const AirCompressor_CorrectiveMaintenanceIdentity = {
  IntakeFilterReplacement: {
    id: "CM-148",
    name: "Intake Filter Replacement",
  },
  OilSeparatorReplacement: {
    id: "CM-149",
    name: "Oil Separator Replacement",
  },
  CoolerCleaning: {
    id: "CM-150",
    name: "Cooler Cleaning",
  },
  AirendBearingReplacement: {
    id: "CM-151",
    name: "Airend Bearing Replacement",
  },
  DriveMotorInspectionAndRepair: {
    id: "CM-152",
    name: "Drive Motor Inspection and Repair",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof AirCompressor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-148": "CM-148",
  "F-149": "CM-149",
  "F-150": "CM-150",
  "F-151": "CM-151",
  "F-152": "CM-152",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-148": "F-148",
  "CM-149": "F-149",
  "CM-150": "F-150",
  "CM-151": "F-151",
  "CM-152": "F-152",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const AirCompressor_PreventiveMaintenanceIdentity = {
  IntakeFilterInspection: {
    id: "PM-146",
    name: "Intake Filter Inspection",
  },
  OilSeparatorDifferentialPressureInspection: {
    id: "PM-147",
    name: "Oil Separator Differential Pressure Inspection",
  },
  CoolerCleaning: {
    id: "PM-148",
    name: "Cooler Cleaning",
  },
  DrainValveInspection: {
    id: "PM-149",
    name: "Drain Valve Inspection",
  },
  AirendInspectionAndOilAnalysis: {
    id: "PM-150",
    name: "Airend Inspection and Oil Analysis",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof AirCompressor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const AirCompressor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-146": 7, // Every 7 days
  "PM-147": 30, // Every 30 days
  "PM-148": 30, // Every 30 days
  "PM-149": 1, // Every day
  "PM-150": 90, // Every 90 days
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
  machine: {"id": "M-30", "name": "Air Compressor", "category": "Utilities", "type": "Utility Equipment", "task": "توفير الهواء المضغوط اللازم لتشغيل الماكينات."},
  components: [
    {"id": "CD-212", "categoryId": "CC-1", "name": "Intake Filter", "description": "تنقية الهواء الداخل"},
    {"id": "CD-213", "categoryId": "CC-1", "name": "Oil Separator", "description": "فصل الزيت عن الهواء المضغوط"},
    {"id": "CD-214", "categoryId": "CC-1", "name": "After Cooler", "description": "تبريد الهواء المضغوط"},
    {"id": "CD-215", "categoryId": "CC-1", "name": "Airend", "description": "ضغط الهواء"},
    {"id": "CD-216", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل الضاغط"},
    {"id": "CD-217", "categoryId": "CC-3", "name": "Drain Valve", "description": "تصريف المياه المتكثفة"},
    {"id": "CD-218", "categoryId": "CC-5", "name": "Compressor Controller", "description": "التحكم في الضاغط"},
  ],
  failureModes: [
    {"id": "F-148", "componentId": "CD-212", "rootCause": "تراكم الغبار والأتربة", "kind": "Degradation", "failureMode": "Intake Filter Clogging", "effect": "انخفاض كمية الهواء وارتفاع استهلاك الطاقة", "corrective": {"id": "CM-148", "activity": "استبدال مرشح السحب"}},
    {"id": "F-149", "componentId": "CD-213", "rootCause": "تشبع عنصر الفصل بالزيت", "kind": "Degradation", "failureMode": "Oil Separator Saturation", "effect": "ارتفاع الضغط التفاضلي ووصول زيت إلى الهواء", "corrective": {"id": "CM-149", "activity": "استبدال فاصل الزيت"}},
    {"id": "F-150", "componentId": "CD-214", "rootCause": "تراكم الأتربة على الزعانف", "kind": "Degradation", "failureMode": "Cooler Fouling", "effect": "ارتفاع حرارة الهواء المضغوط وتوقف الضاغط", "corrective": {"id": "CM-150", "activity": "تنظيف المبرد"}},
    {"id": "F-151", "componentId": "CD-215", "rootCause": "التآكل أو نقص الزيت", "kind": "Breakdown", "failureMode": "Airend Bearing Failure", "effect": "اهتزاز وضوضاء وتوقف الضاغط", "corrective": {"id": "CM-151", "activity": "استبدال كراسي تحميل رأس الضغط"}},
    {"id": "F-152", "componentId": "CD-216", "rootCause": "ارتفاع الحرارة أو تلف الملفات", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الضاغط وانخفاض ضغط الهواء بالخط", "corrective": {"id": "CM-152", "activity": "فحص المحرك وإصلاحه"}},
  ],
  preventive: [
    {"id": "PM-146", "frequency": 15, "unit": "Day", "activity": "فحص مرشح السحب", "componentId": "CD-212"},
    {"id": "PM-147", "frequency": 30, "unit": "Day", "activity": "قياس الضغط التفاضلي لفاصل الزيت", "componentId": "CD-213"},
    {"id": "PM-148", "frequency": 30, "unit": "Day", "activity": "تنظيف المبرد", "componentId": "CD-214"},
    {"id": "PM-149", "frequency": 15, "unit": "Day", "activity": "فحص صمام التصريف", "componentId": "CD-217"},
    {"id": "PM-150", "frequency": 90, "unit": "Day", "activity": "فحص رأس الضغط وتحليل الزيت", "componentId": "CD-215"},
  ],
  io: [
    {"id": "MO-485", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-486", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-487", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-488", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-489", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-490", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-491", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-492", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-493", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-494", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-495", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-496", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-497", "specId": "MS-81", "notes": "لقياس معدل تدفق الهواء."},
    {"id": "MO-498", "specId": "MS-12", "notes": "لقياس كمية الزيوت المستهلكة."},
  ],
};
