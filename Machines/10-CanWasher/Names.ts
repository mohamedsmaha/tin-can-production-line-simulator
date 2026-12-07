import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Can Washer (M-10) - measurements                                   */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-157", name: "Operating Time" },
  IdleTime:                  { id: "MO-158", name: "Idle Time" },
  Temperature:               { id: "MO-159", name: "Temperature" },
  VibrationVelocity:         { id: "MO-160", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-161", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-162", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-163", name: "Active Energy" },
  ActivePower:               { id: "MO-164", name: "Active Power" },
  Voltage:                   { id: "MO-165", name: "Voltage" },
  Current:                   { id: "MO-166", name: "Current" },
  PowerFactor:               { id: "MO-167", name: "Power Factor" },
  TotalProduction:           { id: "MO-168", name: "Total Production" },
  ActualProductionSpeed:     { id: "MO-169", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-170", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-171", name: "Changeover Time" },
  WaterConsumption:          { id: "MO-172", name: "Water Consumption" },
  Pressure:                  { id: "MO-173", name: "Pressure" },
  ConveyorSpeed:             { id: "MO-174", name: "Conveyor Speed" },
  ChemicalConcentration:     { id: "MO-175", name: "Chemical Concentration" },
  SolutionPH:                { id: "MO-176", name: "Solution pH" },
  RinseWaterConductivity:    { id: "MO-177", name: "Rinse Water Conductivity" },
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

export const CanWasher_OperatingModeIdentity = {
  Stop: { id: "OPM-19", name: "Stop" },
  ON:   { id: "OPM-20", name: "ON" },
} as const;

export type CanWasherOperatingModeType =
  IdentityOf<typeof CanWasher_OperatingModeIdentity>;

export type OperatingModeID = CanWasherOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const CanWasher_FailureIdentity = {
  SprayNozzleClogging: {
    id: "F-048",
    name: "Spray Nozzle Clogging",
  },
  ReducedHeatingEfficiency: {
    id: "F-049",
    name: "Reduced Heating Efficiency",
  },
  IncorrectChemicalConcentration: {
    id: "F-050",
    name: "Incorrect Chemical Concentration",
  },
} as const;

export type FailureType = IdentityOf<typeof CanWasher_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const CanWasher_BreakdownIdentity = {
  WashingPumpSealLeakage: {
    id: "F-051",
    name: "Washing Pump Seal Leakage",
  },
  MeshBeltBreakage: {
    id: "F-052",
    name: "Mesh Belt Breakage",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof CanWasher_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const CanWasher_CorrectiveMaintenanceIdentity = {
  SprayNozzleCleaningAndReplacement: {
    id: "CM-048",
    name: "Spray Nozzle Cleaning and Replacement",
  },
  HeatingElementDescalingAndInspection: {
    id: "CM-049",
    name: "Heating Element Descaling and Inspection",
  },
  DosingPumpCalibrationAndLineCleaning: {
    id: "CM-050",
    name: "Dosing Pump Calibration and Line Cleaning",
  },
  PumpMechanicalSealReplacement: {
    id: "CM-051",
    name: "Pump Mechanical Seal Replacement",
  },
  MeshBeltSectionReplacement: {
    id: "CM-052",
    name: "Mesh Belt Section Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof CanWasher_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-048": "CM-048",
  "F-049": "CM-049",
  "F-050": "CM-050",
  "F-051": "CM-051",
  "F-052": "CM-052",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-048": "F-048",
  "CM-049": "F-049",
  "CM-050": "F-050",
  "CM-051": "F-051",
  "CM-052": "F-052",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const CanWasher_PreventiveMaintenanceIdentity = {
  SprayNozzleInspection: {
    id: "PM-046",
    name: "Spray Nozzle Inspection",
  },
  DosingPumpInspection: {
    id: "PM-047",
    name: "Dosing Pump Inspection",
  },
  PumpAndSealInspection: {
    id: "PM-048",
    name: "Pump and Seal Inspection",
  },
  MeshBeltTensionAndLubrication: {
    id: "PM-049",
    name: "Mesh Belt Tension and Lubrication",
  },
  HeatingElementDescalingAndSensorCalibration: {
    id: "PM-050",
    name: "Heating Element Descaling and Sensor Calibration",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof CanWasher_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const CanWasher_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-046": 1, // Every day
  "PM-047": 7, // Every 7 days
  "PM-048": 7, // Every 7 days
  "PM-049": 30, // Every 30 days
  "PM-050": 90, // Every 90 days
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
  machine: {"id": "M-10", "name": "Can Washer", "category": "Washing", "type": "Washing Machine", "task": "غسل العلب وإزالة الزيوت وبقايا التشكيل وتجهيز سطحها للطباعة والطلاء."},
  components: [
    {"id": "CD-72", "categoryId": "CC-1", "name": "Spray Nozzles", "description": "رش محلول الغسيل والشطف على العلب"},
    {"id": "CD-73", "categoryId": "CC-2", "name": "Heating Elements", "description": "تسخين محلول الغسيل لدرجة الحرارة المطلوبة"},
    {"id": "CD-74", "categoryId": "CC-1", "name": "Chemical Dosing Pump", "description": "ضبط تركيز المواد الكيميائية في المحلول"},
    {"id": "CD-75", "categoryId": "CC-1", "name": "Washing Pump", "description": "تدوير محلول الغسيل وضخه إلى الرشاشات"},
    {"id": "CD-76", "categoryId": "CC-7", "name": "Mesh Conveyor Belt", "description": "نقل العلب داخل الغسالة"},
    {"id": "CD-77", "categoryId": "CC-6", "name": "Temperature Sensor", "description": "قياس درجة حرارة محلول الغسيل"},
    {"id": "CD-78", "categoryId": "CC-2", "name": "Belt Drive Motor", "description": "تشغيل سير الغسالة"},
  ],
  failureModes: [
    {"id": "F-048", "componentId": "CD-72", "rootCause": "ترسب الأملاح والشوائب داخل فتحات الرشاشات", "kind": "Degradation", "failureMode": "Spray Nozzle Clogging", "effect": "ضعف الرش وغسيل غير كامل للعلب", "corrective": {"id": "CM-048", "activity": "تنظيف الرشاشات أو استبدالها"}},
    {"id": "F-049", "componentId": "CD-73", "rootCause": "تكوّن الترسبات على عناصر التسخين", "kind": "Degradation", "failureMode": "Reduced Heating Efficiency", "effect": "انخفاض درجة حرارة المحلول وانخفاض كفاءة الغسيل", "corrective": {"id": "CM-049", "activity": "إزالة الترسبات وفحص عنصر التسخين"}},
    {"id": "F-050", "componentId": "CD-74", "rootCause": "انسداد خط الحقن أو معايرة غير دقيقة للمضخة", "kind": "Degradation", "failureMode": "Incorrect Chemical Concentration", "effect": "تركيز غير صحيح للمواد الكيميائية وتأثر جودة غسيل العلب", "corrective": {"id": "CM-050", "activity": "معايرة مضخة الحقن وتنظيف الخطوط"}},
    {"id": "F-051", "componentId": "CD-75", "rootCause": "تآكل الغطاء الميكانيكي للمضخة", "kind": "Breakdown", "failureMode": "Washing Pump Seal Leakage", "effect": "تسريب محلول الغسيل وانخفاض الضغط", "corrective": {"id": "CM-051", "activity": "استبدال الغطاء الميكانيكي للمضخة"}},
    {"id": "F-052", "componentId": "CD-76", "rootCause": "التآكل والإجهاد المستمر في سلك السير", "kind": "Breakdown", "failureMode": "Mesh Belt Breakage", "effect": "انقطاع السير وتوقف الغسالة", "corrective": {"id": "CM-052", "activity": "استبدال جزء السير التالف"}},
  ],
  preventive: [
    {"id": "PM-046", "frequency": 15, "unit": "Day", "activity": "فحص الرشاشات والتأكد من عدم وجود انسداد", "componentId": "CD-72"},
    {"id": "PM-047", "frequency": 15, "unit": "Day", "activity": "فحص مضخة الحقن والتأكد من دقة الجرعة", "componentId": "CD-74"},
    {"id": "PM-048", "frequency": 15, "unit": "Day", "activity": "فحص المضخة والغطاء الميكانيكي وكشف أي تسريب", "componentId": "CD-75"},
    {"id": "PM-049", "frequency": 30, "unit": "Day", "activity": "فحص شد سير الغسالة وتشحيمه", "componentId": "CD-76"},
    {"id": "PM-050", "frequency": 90, "unit": "Day", "activity": "إزالة الترسبات من عناصر التسخين ومعايرة الحساسات", "componentId": "CD-73"},
  ],
  io: [
    {"id": "MO-157", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-158", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-159", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-160", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-161", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-162", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-163", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-164", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-165", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-166", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-167", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-168", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-169", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-170", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-171", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-172", "specId": "MS-14", "notes": "لقياس كمية المياه المستهلكة."},
    {"id": "MO-173", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-174", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-175", "specId": "MS-70", "notes": "لمراقبة تركيز المواد الكيميائية في محلول الغسيل."},
    {"id": "MO-176", "specId": "MS-71", "notes": "لمراقبة درجة حموضة المحلول."},
    {"id": "MO-177", "specId": "MS-72", "notes": "لقياس توصيلية مياه الشطف للتأكد من نظافتها."},
  ],
};
