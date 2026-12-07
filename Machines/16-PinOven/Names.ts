import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Pin Oven (M-16) - measurements                                     */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-263", name: "Operating Time" },
  IdleTime:                  { id: "MO-264", name: "Idle Time" },
  Temperature:               { id: "MO-265", name: "Temperature" },
  VibrationVelocity:         { id: "MO-266", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-267", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-268", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-269", name: "Active Energy" },
  ActivePower:               { id: "MO-270", name: "Active Power" },
  Voltage:                   { id: "MO-271", name: "Voltage" },
  Current:                   { id: "MO-272", name: "Current" },
  PowerFactor:               { id: "MO-273", name: "Power Factor" },
  TotalProduction:           { id: "MO-274", name: "Total Production" },
  ActualProductionSpeed:     { id: "MO-275", name: "Actual Production Speed" },
  ConveyorSpeed:             { id: "MO-276", name: "Conveyor Speed" },
  NaturalGasConsumption:     { id: "MO-277", name: "Natural Gas Consumption" },
  ZoneTemperatureDeviation:  { id: "MO-278", name: "Zone Temperature Deviation" },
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

export const PinOven_OperatingModeIdentity = {
  Stop: { id: "OPM-31", name: "Stop" },
  ON:   { id: "OPM-32", name: "ON" },
} as const;

export type PinOvenOperatingModeType =
  IdentityOf<typeof PinOven_OperatingModeIdentity>;

export type OperatingModeID = PinOvenOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const PinOven_FailureIdentity = {
  ThermocoupleDrift: {
    id: "F-078",
    name: "Thermocouple Drift",
  },
  OvenChainElongation: {
    id: "F-079",
    name: "Oven Chain Elongation",
  },
  BurnerEfficiencyLoss: {
    id: "F-080",
    name: "Burner Efficiency Loss",
  },
} as const;

export type FailureType = IdentityOf<typeof PinOven_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const PinOven_BreakdownIdentity = {
  FlameSensorFailure: {
    id: "F-081",
    name: "Flame Sensor Failure",
  },
  CirculationFanMotorFailure: {
    id: "F-082",
    name: "Circulation Fan Motor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof PinOven_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const PinOven_CorrectiveMaintenanceIdentity = {
  ThermocoupleCalibrationOrReplacement: {
    id: "CM-078",
    name: "Thermocouple Calibration or Replacement",
  },
  OvenChainTensionAdjustment: {
    id: "CM-079",
    name: "Oven Chain Tension Adjustment",
  },
  BurnerHeadCleaningAndAdjustment: {
    id: "CM-080",
    name: "Burner Head Cleaning and Adjustment",
  },
  FlameSensorReplacementAndSafetyTest: {
    id: "CM-081",
    name: "Flame Sensor Replacement and Safety Test",
  },
  CirculationFanMotorReplacement: {
    id: "CM-082",
    name: "Circulation Fan Motor Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof PinOven_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-078": "CM-078",
  "F-079": "CM-079",
  "F-080": "CM-080",
  "F-081": "CM-081",
  "F-082": "CM-082",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-078": "F-078",
  "CM-079": "F-079",
  "CM-080": "F-080",
  "CM-081": "F-081",
  "CM-082": "F-082",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const PinOven_PreventiveMaintenanceIdentity = {
  ThermocoupleInspection: {
    id: "PM-076",
    name: "Thermocouple Inspection",
  },
  OvenChainTensionAndLubrication: {
    id: "PM-077",
    name: "Oven Chain Tension and Lubrication",
  },
  BurnerInspection: {
    id: "PM-078",
    name: "Burner Inspection",
  },
  FlameSensorCleaning: {
    id: "PM-079",
    name: "Flame Sensor Cleaning",
  },
  CirculationFanInspection: {
    id: "PM-080",
    name: "Circulation Fan Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof PinOven_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const PinOven_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-076": 30, // Every 30 days
  "PM-077": 7, // Every 7 days
  "PM-078": 30, // Every 30 days
  "PM-079": 7, // Every 7 days
  "PM-080": 30, // Every 30 days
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
  machine: {"id": "M-16", "name": "Pin Oven", "category": "Thermal Processing", "type": "Industrial Oven", "task": "تجفيف وتثبيت الطباعة والطلاء الخارجي على العلب بالحرارة."},
  components: [
    {"id": "CD-114", "categoryId": "CC-6", "name": "Thermocouples", "description": "قياس درجة حرارة مناطق الفرن"},
    {"id": "CD-115", "categoryId": "CC-7", "name": "Oven Chain", "description": "نقل العلب داخل الفرن"},
    {"id": "CD-116", "categoryId": "CC-1", "name": "Gas Burner", "description": "توليد الحرارة داخل الفرن"},
    {"id": "CD-117", "categoryId": "CC-9", "name": "Flame Sensor", "description": "كشف وجود اللهب لضمان الأمان"},
    {"id": "CD-118", "categoryId": "CC-2", "name": "Circulation Fan Motor", "description": "توزيع الهواء الساخن داخل الفرن"},
    {"id": "CD-119", "categoryId": "CC-2", "name": "Chain Drive Motor", "description": "تشغيل سلسلة الفرن"},
    {"id": "CD-120", "categoryId": "CC-5", "name": "Temperature Controller", "description": "التحكم في درجة حرارة الفرن"},
  ],
  failureModes: [
    {"id": "F-078", "componentId": "CD-114", "rootCause": "التقادم الحراري للمزدوج الحراري", "kind": "Degradation", "failureMode": "Thermocouple Drift", "effect": "قراءات حرارة غير دقيقة وعدم انتظام التجفيف", "corrective": {"id": "CM-078", "activity": "معايرة المزدوج الحراري أو استبداله"}},
    {"id": "F-079", "componentId": "CD-115", "rootCause": "الاستطالة الناتجة عن الحرارة والأحمال", "kind": "Degradation", "failureMode": "Oven Chain Elongation", "effect": "اضطراب حركة العلب وارتفاع خطر التوقف", "corrective": {"id": "CM-079", "activity": "ضبط شد سلسلة الفرن"}},
    {"id": "F-080", "componentId": "CD-116", "rootCause": "تراكم الرواسب على رأس الشعلة", "kind": "Degradation", "failureMode": "Burner Efficiency Loss", "effect": "انخفاض الكفاءة الحرارية وزيادة استهلاك الغاز", "corrective": {"id": "CM-080", "activity": "تنظيف رأس الشعلة وضبطها"}},
    {"id": "F-081", "componentId": "CD-117", "rootCause": "تلف الحساس أو تراكم الكربون عليه", "kind": "Breakdown", "failureMode": "Flame Sensor Failure", "effect": "توقف الشعلة بسبب نظام الأمان وتوقف الفرن", "corrective": {"id": "CM-081", "activity": "استبدال حساس اللهب واختبار نظام الأمان"}},
    {"id": "F-082", "componentId": "CD-118", "rootCause": "الحرارة العالية وتلف كراسي التحميل", "kind": "Breakdown", "failureMode": "Circulation Fan Motor Failure", "effect": "ضعف توزيع الحرارة وعدم انتظام التجفيف", "corrective": {"id": "CM-082", "activity": "استبدال محرك مروحة التدوير"}},
  ],
  preventive: [
    {"id": "PM-076", "frequency": 30, "unit": "Day", "activity": "فحص المزدوجات الحرارية ومعايرتها", "componentId": "CD-114"},
    {"id": "PM-077", "frequency": 15, "unit": "Day", "activity": "فحص شد سلسلة الفرن وتشحيمها", "componentId": "CD-115"},
    {"id": "PM-078", "frequency": 30, "unit": "Day", "activity": "فحص الشعلة وتنظيفها", "componentId": "CD-116"},
    {"id": "PM-079", "frequency": 15, "unit": "Day", "activity": "تنظيف حساس اللهب", "componentId": "CD-117"},
    {"id": "PM-080", "frequency": 30, "unit": "Day", "activity": "فحص مروحة التدوير", "componentId": "CD-118"},
  ],
  io: [
    {"id": "MO-263", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-264", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-265", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-266", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-267", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-268", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-269", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-270", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-271", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-272", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-273", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-274", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-275", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-276", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-277", "specId": "MS-77", "notes": "لقياس كمية الغاز الطبيعي المستهلكة."},
    {"id": "MO-278", "specId": "MS-78", "notes": "لقياس انحراف حرارة مناطق الفرن عن القيمة المطلوبة."},
  ],
};
