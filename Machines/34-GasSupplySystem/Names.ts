import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Gas Supply System (M-34) - measurements                            */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-534", name: "Operating Time" },
  IdleTime:                  { id: "MO-535", name: "Idle Time" },
  Temperature:               { id: "MO-536", name: "Temperature" },
  Pressure:                  { id: "MO-537", name: "Pressure" },
  NaturalGasConsumption:     { id: "MO-538", name: "Natural Gas Consumption" },
  GasFlowRate:               { id: "MO-539", name: "Gas Flow Rate" },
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

export const GasSupply_OperatingModeIdentity = {
  Stop: { id: "OPM-67", name: "Stop" },
  ON:   { id: "OPM-68", name: "ON" },
} as const;

export type GasSupplyOperatingModeType =
  IdentityOf<typeof GasSupply_OperatingModeIdentity>;

export type OperatingModeID = GasSupplyOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const GasSupply_FailureIdentity = {
  GasFilterClogging: {
    id: "F-168",
    name: "Gas Filter Clogging",
  },
  PressureSensorDrift: {
    id: "F-169",
    name: "Pressure Sensor Drift",
  },
  RegulatorDiaphragmWear: {
    id: "F-170",
    name: "Regulator Diaphragm Wear",
  },
} as const;

export type FailureType = IdentityOf<typeof GasSupply_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const GasSupply_BreakdownIdentity = {
  SolenoidValveFailure: {
    id: "F-171",
    name: "Solenoid Valve Failure",
  },
  GasLeakAtFitting: {
    id: "F-172",
    name: "Gas Leak at Fitting",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof GasSupply_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const GasSupply_CorrectiveMaintenanceIdentity = {
  GasFilterReplacement: {
    id: "CM-168",
    name: "Gas Filter Replacement",
  },
  PressureSensorCleaningAndCalibration: {
    id: "CM-169",
    name: "Pressure Sensor Cleaning and Calibration",
  },
  RegulatorDiaphragmReplacement: {
    id: "CM-170",
    name: "Regulator Diaphragm Replacement",
  },
  SolenoidValveReplacement: {
    id: "CM-171",
    name: "Solenoid Valve Replacement",
  },
  FittingSealReplacementAndLeakTest: {
    id: "CM-172",
    name: "Fitting Seal Replacement and Leak Test",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof GasSupply_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-168": "CM-168",
  "F-169": "CM-169",
  "F-170": "CM-170",
  "F-171": "CM-171",
  "F-172": "CM-172",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-168": "F-168",
  "CM-169": "F-169",
  "CM-170": "F-170",
  "CM-171": "F-171",
  "CM-172": "F-172",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const GasSupply_PreventiveMaintenanceIdentity = {
  GasFilterDifferentialPressureInspection: {
    id: "PM-166",
    name: "Gas Filter Differential Pressure Inspection",
  },
  PressureSensorInspection: {
    id: "PM-167",
    name: "Pressure Sensor Inspection",
  },
  PressureRegulatorInspection: {
    id: "PM-168",
    name: "Pressure Regulator Inspection",
  },
  GasLeakDetectorTest: {
    id: "PM-169",
    name: "Gas Leak Detector Test",
  },
  IsolationValveAndFittingInspection: {
    id: "PM-170",
    name: "Isolation Valve and Fitting Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof GasSupply_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const GasSupply_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-166": 30, // Every 30 days
  "PM-167": 90, // Every 90 days
  "PM-168": 30, // Every 30 days
  "PM-169": 7, // Every 7 days
  "PM-170": 30, // Every 30 days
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
  machine: {"id": "M-34", "name": "Gas Supply System", "category": "Utilities", "type": "Utility Equipment", "task": "توفير الغاز الطبيعي لأفران الخط بضغط مستقر وبشكل آمن."},
  components: [
    {"id": "CD-240", "categoryId": "CC-1", "name": "Gas Filter", "description": "تنقية الغاز"},
    {"id": "CD-241", "categoryId": "CC-6", "name": "Pressure Sensor", "description": "قياس ضغط الغاز"},
    {"id": "CD-242", "categoryId": "CC-1", "name": "Pressure Regulator", "description": "تنظيم الضغط"},
    {"id": "CD-243", "categoryId": "CC-3", "name": "Solenoid Valve", "description": "التحكم في تدفق الغاز"},
    {"id": "CD-244", "categoryId": "CC-1", "name": "Fittings", "description": "توصيل أنابيب الغاز"},
    {"id": "CD-245", "categoryId": "CC-9", "name": "Gas Leak Detector", "description": "كشف التسريب"},
    {"id": "CD-246", "categoryId": "CC-9", "name": "Isolation Valve", "description": "عزل خط الغاز"},
  ],
  failureModes: [
    {"id": "F-168", "componentId": "CD-240", "rootCause": "تراكم الشوائب", "kind": "Degradation", "failureMode": "Gas Filter Clogging", "effect": "انخفاض ضغط الغاز", "corrective": {"id": "CM-168", "activity": "استبدال مرشح الغاز"}},
    {"id": "F-169", "componentId": "CD-241", "rootCause": "الانحراف في القياس", "kind": "Degradation", "failureMode": "Pressure Sensor Drift", "effect": "قراءة ضغط غير صحيحة", "corrective": {"id": "CM-169", "activity": "تنظيف الحساس ومعايرته"}},
    {"id": "F-170", "componentId": "CD-242", "rootCause": "تآكل الغشاء", "kind": "Degradation", "failureMode": "Regulator Diaphragm Wear", "effect": "عدم ثبات الضغط", "corrective": {"id": "CM-170", "activity": "استبدال غشاء المنظم"}},
    {"id": "F-171", "componentId": "CD-243", "rootCause": "احتراق الملف", "kind": "Breakdown", "failureMode": "Solenoid Valve Failure", "effect": "إغلاق أو فتح غير صحيح للغاز", "corrective": {"id": "CM-171", "activity": "استبدال الصمام الملف"}},
    {"id": "F-172", "componentId": "CD-244", "rootCause": "تلف الحشية", "kind": "Breakdown", "failureMode": "Gas Leak at Fitting", "effect": "تسريب غاز وخطر أمان", "corrective": {"id": "CM-172", "activity": "استبدال الحشية واختبار التسريب"}},
  ],
  preventive: [
    {"id": "PM-166", "frequency": 30, "unit": "Day", "activity": "فحص ضغط المرشح", "componentId": "CD-240"},
    {"id": "PM-167", "frequency": 90, "unit": "Day", "activity": "فحص حساس الضغط", "componentId": "CD-241"},
    {"id": "PM-168", "frequency": 30, "unit": "Day", "activity": "فحص منظم الضغط", "componentId": "CD-242"},
    {"id": "PM-169", "frequency": 15, "unit": "Day", "activity": "اختبار كاشف التسريب", "componentId": "CD-245"},
    {"id": "PM-170", "frequency": 30, "unit": "Day", "activity": "فحص الصمام والوصلات", "componentId": "CD-246"},
  ],
  io: [
    {"id": "MO-534", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-535", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-536", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-537", "specId": "MS-22", "notes": "لمراقبة الضغط والتأكد من ثباته ضمن الحدود المطلوبة."},
    {"id": "MO-538", "specId": "MS-77", "notes": "لقياس كمية الغاز الطبيعي المستهلكة."},
    {"id": "MO-539", "specId": "MS-84", "notes": "لقياس معدل تدفق الغاز."},
  ],
};
