import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Electrical Distribution System (M-33) - measurements               */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-526", name: "Operating Time" },
  IdleTime:                  { id: "MO-527", name: "Idle Time" },
  Temperature:               { id: "MO-528", name: "Temperature" },
  ActiveEnergy:              { id: "MO-529", name: "Active Energy" },
  ActivePower:               { id: "MO-530", name: "Active Power" },
  Voltage:                   { id: "MO-531", name: "Voltage" },
  Current:                   { id: "MO-532", name: "Current" },
  PowerFactor:               { id: "MO-533", name: "Power Factor" },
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

export const ElectricalDistribution_OperatingModeIdentity = {
  Stop: { id: "OPM-65", name: "Stop" },
  ON:   { id: "OPM-66", name: "ON" },
} as const;

export type ElectricalDistributionOperatingModeType =
  IdentityOf<typeof ElectricalDistribution_OperatingModeIdentity>;

export type OperatingModeID = ElectricalDistributionOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const ElectricalDistribution_FailureIdentity = {
  BusbarConnectionLoosening: {
    id: "F-163",
    name: "Busbar Connection Loosening",
  },
  CapacitorDegradation: {
    id: "F-164",
    name: "Capacitor Degradation",
  },
  EnergyMeterDrift: {
    id: "F-165",
    name: "Energy Meter Drift",
  },
} as const;

export type FailureType = IdentityOf<typeof ElectricalDistribution_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const ElectricalDistribution_BreakdownIdentity = {
  CircuitBreakerFailure: {
    id: "F-166",
    name: "Circuit Breaker Failure",
  },
  ContactorFailure: {
    id: "F-167",
    name: "Contactor Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof ElectricalDistribution_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const ElectricalDistribution_CorrectiveMaintenanceIdentity = {
  BusbarConnectionCleaningAndTightening: {
    id: "CM-163",
    name: "Busbar Connection Cleaning and Tightening",
  },
  PowerCapacitorReplacement: {
    id: "CM-164",
    name: "Power Capacitor Replacement",
  },
  EnergyMeterCalibrationOrReplacement: {
    id: "CM-165",
    name: "Energy Meter Calibration or Replacement",
  },
  CircuitBreakerReplacement: {
    id: "CM-166",
    name: "Circuit Breaker Replacement",
  },
  ContactorReplacement: {
    id: "CM-167",
    name: "Contactor Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof ElectricalDistribution_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-163": "CM-163",
  "F-164": "CM-164",
  "F-165": "CM-165",
  "F-166": "CM-166",
  "F-167": "CM-167",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-163": "F-163",
  "CM-164": "F-164",
  "CM-165": "F-165",
  "CM-166": "F-166",
  "CM-167": "F-167",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const ElectricalDistribution_PreventiveMaintenanceIdentity = {
  BusbarThermalInspection: {
    id: "PM-161",
    name: "Busbar Thermal Inspection",
  },
  PowerCapacitorInspection: {
    id: "PM-162",
    name: "Power Capacitor Inspection",
  },
  EnergyMeterInspection: {
    id: "PM-163",
    name: "Energy Meter Inspection",
  },
  MainCircuitBreakerTest: {
    id: "PM-164",
    name: "Main Circuit Breaker Test",
  },
  PanelCoolingFanInspection: {
    id: "PM-165",
    name: "Panel Cooling Fan Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof ElectricalDistribution_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const ElectricalDistribution_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-161": 30, // Every 30 days
  "PM-162": 90, // Every 90 days
  "PM-163": 90, // Every 90 days
  "PM-164": 90, // Every 90 days
  "PM-165": 30, // Every 30 days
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
  machine: {"id": "M-33", "name": "Electrical Distribution System", "category": "Utilities", "type": "Electrical Equipment", "task": "توزيع الطاقة الكهربائية وحمايتها لجميع ماكينات الخط."},
  components: [
    {"id": "CD-233", "categoryId": "CC-2", "name": "Busbars", "description": "توزيع التيار الكهربائي"},
    {"id": "CD-234", "categoryId": "CC-2", "name": "Power Capacitors", "description": "تحسين معامل القدرة"},
    {"id": "CD-235", "categoryId": "CC-6", "name": "Energy Meter", "description": "قياس الطاقة المستهلكة"},
    {"id": "CD-236", "categoryId": "CC-9", "name": "Main Circuit Breaker", "description": "حماية الدائرة من زيادة التيار"},
    {"id": "CD-237", "categoryId": "CC-2", "name": "Contactors", "description": "تشغيل وإيقاف الأحمال"},
    {"id": "CD-238", "categoryId": "CC-2", "name": "Panel Cooling Fan", "description": "تبريد اللوحة"},
    {"id": "CD-239", "categoryId": "CC-5", "name": "Protection Relay", "description": "حماية الدوائر"},
  ],
  failureModes: [
    {"id": "F-163", "componentId": "CD-233", "rootCause": "الاهتزاز والتمدد الحراري", "kind": "Degradation", "failureMode": "Busbar Connection Loosening", "effect": "ارتفاع حرارة التوصيلة وفقدان الطاقة", "corrective": {"id": "CM-163", "activity": "تنظيف وربط توصيلات البارات"}},
    {"id": "F-164", "componentId": "CD-234", "rootCause": "التقادم والحرارة", "kind": "Degradation", "failureMode": "Capacitor Degradation", "effect": "انخفاض معامل القدرة", "corrective": {"id": "CM-164", "activity": "استبدال المكثف"}},
    {"id": "F-165", "componentId": "CD-235", "rootCause": "الانحراف في القياس", "kind": "Degradation", "failureMode": "Energy Meter Drift", "effect": "قراءات طاقة غير دقيقة", "corrective": {"id": "CM-165", "activity": "معايرة عداد الطاقة أو استبداله"}},
    {"id": "F-166", "componentId": "CD-236", "rootCause": "التقادم أو حمل زائد", "kind": "Breakdown", "failureMode": "Circuit Breaker Failure", "effect": "عدم فصل الدائرة وقت الحاجة", "corrective": {"id": "CM-166", "activity": "استبدال القاطع"}},
    {"id": "F-167", "componentId": "CD-237", "rootCause": "احتراق الملامسات", "kind": "Breakdown", "failureMode": "Contactor Failure", "effect": "توقف الحمل المتصل", "corrective": {"id": "CM-167", "activity": "استبدال الكونتاكتور"}},
  ],
  preventive: [
    {"id": "PM-161", "frequency": 30, "unit": "Day", "activity": "فحص حراري للبارات", "componentId": "CD-233"},
    {"id": "PM-162", "frequency": 90, "unit": "Day", "activity": "فحص المكثفات", "componentId": "CD-234"},
    {"id": "PM-163", "frequency": 90, "unit": "Day", "activity": "فحص عداد الطاقة", "componentId": "CD-235"},
    {"id": "PM-164", "frequency": 90, "unit": "Day", "activity": "اختبار القاطع الرئيسي", "componentId": "CD-236"},
    {"id": "PM-165", "frequency": 30, "unit": "Day", "activity": "فحص مروحة تبريد اللوحة", "componentId": "CD-238"},
  ],
  io: [
    {"id": "MO-526", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-527", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-528", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-529", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-530", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-531", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-532", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-533", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
  ],
};
