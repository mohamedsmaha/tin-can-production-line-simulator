import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Inside Bake Oven (IBO) (M-20) - measurements                       */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-327", name: "Operating Time" },
  IdleTime:                  { id: "MO-328", name: "Idle Time" },
  Temperature:               { id: "MO-329", name: "Temperature" },
  VibrationVelocity:         { id: "MO-330", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-331", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-332", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-333", name: "Active Energy" },
  ActivePower:               { id: "MO-334", name: "Active Power" },
  Voltage:                   { id: "MO-335", name: "Voltage" },
  Current:                   { id: "MO-336", name: "Current" },
  PowerFactor:               { id: "MO-337", name: "Power Factor" },
  TotalProduction:           { id: "MO-338", name: "Total Production" },
  ActualProductionSpeed:     { id: "MO-339", name: "Actual Production Speed" },
  ConveyorSpeed:             { id: "MO-340", name: "Conveyor Speed" },
  NaturalGasConsumption:     { id: "MO-341", name: "Natural Gas Consumption" },
  ZoneTemperatureDeviation:  { id: "MO-342", name: "Zone Temperature Deviation" },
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

export const InsideBakeOven_OperatingModeIdentity = {
  Stop: { id: "OPM-39", name: "Stop" },
  ON:   { id: "OPM-40", name: "ON" },
} as const;

export type InsideBakeOvenOperatingModeType =
  IdentityOf<typeof InsideBakeOven_OperatingModeIdentity>;

export type OperatingModeID = InsideBakeOvenOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const InsideBakeOven_FailureIdentity = {
  ThermocoupleDrift: {
    id: "F-098",
    name: "Thermocouple Drift",
  },
  OvenChainElongation: {
    id: "F-099",
    name: "Oven Chain Elongation",
  },
  BurnerEfficiencyLoss: {
    id: "F-100",
    name: "Burner Efficiency Loss",
  },
} as const;

export type FailureType = IdentityOf<typeof InsideBakeOven_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const InsideBakeOven_BreakdownIdentity = {
  FlameSensorFailure: {
    id: "F-101",
    name: "Flame Sensor Failure",
  },
  CirculationFanMotorFailure: {
    id: "F-102",
    name: "Circulation Fan Motor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof InsideBakeOven_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const InsideBakeOven_CorrectiveMaintenanceIdentity = {
  ThermocoupleCalibrationOrReplacement: {
    id: "CM-098",
    name: "Thermocouple Calibration or Replacement",
  },
  OvenChainTensionAdjustment: {
    id: "CM-099",
    name: "Oven Chain Tension Adjustment",
  },
  BurnerHeadCleaningAndAdjustment: {
    id: "CM-100",
    name: "Burner Head Cleaning and Adjustment",
  },
  FlameSensorReplacementAndSafetyTest: {
    id: "CM-101",
    name: "Flame Sensor Replacement and Safety Test",
  },
  CirculationFanMotorReplacement: {
    id: "CM-102",
    name: "Circulation Fan Motor Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof InsideBakeOven_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-098": "CM-098",
  "F-099": "CM-099",
  "F-100": "CM-100",
  "F-101": "CM-101",
  "F-102": "CM-102",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-098": "F-098",
  "CM-099": "F-099",
  "CM-100": "F-100",
  "CM-101": "F-101",
  "CM-102": "F-102",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const InsideBakeOven_PreventiveMaintenanceIdentity = {
  ThermocoupleInspection: {
    id: "PM-096",
    name: "Thermocouple Inspection",
  },
  OvenChainTensionAndLubrication: {
    id: "PM-097",
    name: "Oven Chain Tension and Lubrication",
  },
  BurnerInspection: {
    id: "PM-098",
    name: "Burner Inspection",
  },
  FlameSensorCleaning: {
    id: "PM-099",
    name: "Flame Sensor Cleaning",
  },
  CirculationFanInspection: {
    id: "PM-100",
    name: "Circulation Fan Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof InsideBakeOven_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const InsideBakeOven_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-096": 30, // Every 30 days
  "PM-097": 7, // Every 7 days
  "PM-098": 30, // Every 30 days
  "PM-099": 7, // Every 7 days
  "PM-100": 30, // Every 30 days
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
  machine: {"id": "M-20", "name": "Inside Bake Oven (IBO)", "category": "Thermal Processing", "type": "Industrial Oven", "task": "تجفيف طبقة الورنيش الداخلية وتثبيتها بالحرارة."},
  components: [
    {"id": "CD-142", "categoryId": "CC-6", "name": "Thermocouples", "description": "قياس درجة حرارة مناطق الفرن"},
    {"id": "CD-143", "categoryId": "CC-7", "name": "Oven Chain", "description": "نقل العلب داخل الفرن"},
    {"id": "CD-144", "categoryId": "CC-1", "name": "Gas Burner", "description": "توليد الحرارة داخل الفرن"},
    {"id": "CD-145", "categoryId": "CC-9", "name": "Flame Sensor", "description": "كشف وجود اللهب لضمان الأمان"},
    {"id": "CD-146", "categoryId": "CC-2", "name": "Circulation Fan Motor", "description": "توزيع الهواء الساخن داخل الفرن"},
    {"id": "CD-147", "categoryId": "CC-2", "name": "Chain Drive Motor", "description": "تشغيل سلسلة الفرن"},
    {"id": "CD-148", "categoryId": "CC-5", "name": "Temperature Controller", "description": "التحكم في درجة حرارة الفرن"},
  ],
  failureModes: [
    {"id": "F-098", "componentId": "CD-142", "rootCause": "التقادم الحراري للمزدوج الحراري", "kind": "Degradation", "failureMode": "Thermocouple Drift", "effect": "قراءات حرارة غير دقيقة وعدم انتظام التجفيف", "corrective": {"id": "CM-098", "activity": "معايرة المزدوج الحراري أو استبداله"}},
    {"id": "F-099", "componentId": "CD-143", "rootCause": "الاستطالة الناتجة عن الحرارة والأحمال", "kind": "Degradation", "failureMode": "Oven Chain Elongation", "effect": "اضطراب حركة العلب وارتفاع خطر التوقف", "corrective": {"id": "CM-099", "activity": "ضبط شد سلسلة الفرن"}},
    {"id": "F-100", "componentId": "CD-144", "rootCause": "تراكم الرواسب على رأس الشعلة", "kind": "Degradation", "failureMode": "Burner Efficiency Loss", "effect": "انخفاض الكفاءة الحرارية وزيادة استهلاك الغاز", "corrective": {"id": "CM-100", "activity": "تنظيف رأس الشعلة وضبطها"}},
    {"id": "F-101", "componentId": "CD-145", "rootCause": "تلف الحساس أو تراكم الكربون عليه", "kind": "Breakdown", "failureMode": "Flame Sensor Failure", "effect": "توقف الشعلة بسبب نظام الأمان وتوقف الفرن", "corrective": {"id": "CM-101", "activity": "استبدال حساس اللهب واختبار نظام الأمان"}},
    {"id": "F-102", "componentId": "CD-146", "rootCause": "الحرارة العالية وتلف كراسي التحميل", "kind": "Breakdown", "failureMode": "Circulation Fan Motor Failure", "effect": "ضعف توزيع الحرارة وعدم انتظام التجفيف", "corrective": {"id": "CM-102", "activity": "استبدال محرك مروحة التدوير"}},
  ],
  preventive: [
    {"id": "PM-096", "frequency": 30, "unit": "Day", "activity": "فحص المزدوجات الحرارية ومعايرتها", "componentId": "CD-142"},
    {"id": "PM-097", "frequency": 15, "unit": "Day", "activity": "فحص شد سلسلة الفرن وتشحيمها", "componentId": "CD-143"},
    {"id": "PM-098", "frequency": 30, "unit": "Day", "activity": "فحص الشعلة وتنظيفها", "componentId": "CD-144"},
    {"id": "PM-099", "frequency": 15, "unit": "Day", "activity": "تنظيف حساس اللهب", "componentId": "CD-145"},
    {"id": "PM-100", "frequency": 30, "unit": "Day", "activity": "فحص مروحة التدوير", "componentId": "CD-146"},
  ],
  io: [
    {"id": "MO-327", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-328", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-329", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-330", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-331", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-332", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-333", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-334", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-335", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-336", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-337", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-338", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-339", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-340", "specId": "MS-66", "notes": "لقياس سرعة السير الفعلية."},
    {"id": "MO-341", "specId": "MS-77", "notes": "لقياس كمية الغاز الطبيعي المستهلكة."},
    {"id": "MO-342", "specId": "MS-78", "notes": "لقياس انحراف حرارة مناطق الفرن عن القيمة المطلوبة."},
  ],
};
