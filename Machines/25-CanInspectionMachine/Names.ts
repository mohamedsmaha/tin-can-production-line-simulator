import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Can Inspection Machine (M-25) - measurements                       */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-406", name: "Operating Time" },
  IdleTime:                  { id: "MO-407", name: "Idle Time" },
  Temperature:               { id: "MO-408", name: "Temperature" },
  VibrationVelocity:         { id: "MO-409", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-410", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-411", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-412", name: "Active Energy" },
  ActivePower:               { id: "MO-413", name: "Active Power" },
  Voltage:                   { id: "MO-414", name: "Voltage" },
  Current:                   { id: "MO-415", name: "Current" },
  PowerFactor:               { id: "MO-416", name: "Power Factor" },
  TotalProduction:           { id: "MO-417", name: "Total Production" },
  RejectedProduction:        { id: "MO-418", name: "Rejected Production" },
  ActualProductionSpeed:     { id: "MO-419", name: "Actual Production Speed" },
  DefectQuantity:            { id: "MO-420", name: "Defect Quantity" },
  DimensionalDeviation:      { id: "MO-421", name: "Dimensional Deviation" },
  Thickness:                 { id: "MO-422", name: "Thickness" },
  ReworkQuantity:            { id: "MO-423", name: "Rework Quantity" },
  CompressedAirConsumption:  { id: "MO-424", name: "Compressed Air Consumption" },
  FalseRejectQuantity:       { id: "MO-425", name: "False Reject Quantity" },
  GrossProduction:           { id: "MO-567", name: "Gross Production" },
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

export const CanInspection_OperatingModeIdentity = {
  Stop: { id: "OPM-49", name: "Stop" },
  ON:   { id: "OPM-50", name: "ON" },
} as const;

export type CanInspectionOperatingModeType =
  IdentityOf<typeof CanInspection_OperatingModeIdentity>;

export type OperatingModeID = CanInspectionOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const CanInspection_FailureIdentity = {
  LensContamination: {
    id: "F-123",
    name: "Lens Contamination",
  },
  LEDLightDegradation: {
    id: "F-124",
    name: "LED Light Degradation",
  },
  EncoderSignalError: {
    id: "F-125",
    name: "Encoder Signal Error",
  },
} as const;

export type FailureType = IdentityOf<typeof CanInspection_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const CanInspection_BreakdownIdentity = {
  RejectValveFailure: {
    id: "F-126",
    name: "Reject Valve Failure",
  },
  VisionControllerFault: {
    id: "F-127",
    name: "Vision Controller Fault",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof CanInspection_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const CanInspection_CorrectiveMaintenanceIdentity = {
  CameraLensCleaning: {
    id: "CM-123",
    name: "Camera Lens Cleaning",
  },
  LEDLightingUnitReplacement: {
    id: "CM-124",
    name: "LED Lighting Unit Replacement",
  },
  EncoderCleaningAndCalibration: {
    id: "CM-125",
    name: "Encoder Cleaning and Calibration",
  },
  RejectValveReplacementAndTest: {
    id: "CM-126",
    name: "Reject Valve Replacement and Test",
  },
  ControllerPowerSupplyReplacement: {
    id: "CM-127",
    name: "Controller Power Supply Replacement",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof CanInspection_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-123": "CM-123",
  "F-124": "CM-124",
  "F-125": "CM-125",
  "F-126": "CM-126",
  "F-127": "CM-127",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-123": "F-123",
  "CM-124": "F-124",
  "CM-125": "F-125",
  "CM-126": "F-126",
  "CM-127": "F-127",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const CanInspection_PreventiveMaintenanceIdentity = {
  CameraLensCleaning: {
    id: "PM-121",
    name: "Camera Lens Cleaning",
  },
  LEDLightingInspection: {
    id: "PM-122",
    name: "LED Lighting Inspection",
  },
  EncoderInspection: {
    id: "PM-123",
    name: "Encoder Inspection",
  },
  RejectValveTest: {
    id: "PM-124",
    name: "Reject Valve Test",
  },
  SafetyGuardInspection: {
    id: "PM-125",
    name: "Safety Guard Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof CanInspection_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const CanInspection_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-121": 1, // Every day
  "PM-122": 30, // Every 30 days
  "PM-123": 30, // Every 30 days
  "PM-124": 7, // Every 7 days
  "PM-125": 7, // Every 7 days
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
  machine: {"id": "M-25", "name": "Can Inspection Machine", "category": "Quality Control", "type": "Inspection Equipment", "task": "فحص العلب آليًا واكتشاف العيوب ورفض العلب المعيبة."},
  components: [
    {"id": "CD-177", "categoryId": "CC-6", "name": "Camera Lens", "description": "التقاط صور العلب لفحصها"},
    {"id": "CD-178", "categoryId": "CC-2", "name": "LED Lighting Unit", "description": "إضاءة العلبة بشكل منتظم أثناء الفحص"},
    {"id": "CD-179", "categoryId": "CC-6", "name": "Encoder", "description": "تتبع حركة العلب وتزامن الفحص"},
    {"id": "CD-180", "categoryId": "CC-3", "name": "Reject Valve", "description": "دفع العلب المرفوضة إلى مسار الرفض"},
    {"id": "CD-181", "categoryId": "CC-5", "name": "Vision Controller", "description": "معالجة الصور واتخاذ قرار القبول أو الرفض"},
    {"id": "CD-182", "categoryId": "CC-9", "name": "Safety Guard", "description": "حماية العاملين من الأجزاء المتحركة"},
    {"id": "CD-183", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل ناقل الفحص"},
  ],
  failureModes: [
    {"id": "F-123", "componentId": "CD-177", "rootCause": "تراكم الغبار والزيوت على عدسة الكاميرا", "kind": "Degradation", "failureMode": "Lens Contamination", "effect": "صور غير واضحة وارتفاع نسبة الرفض الخاطئ", "corrective": {"id": "CM-123", "activity": "تنظيف عدسة الكاميرا"}},
    {"id": "F-124", "componentId": "CD-178", "rootCause": "التقادم الطبيعي لوحدة الإضاءة", "kind": "Degradation", "failureMode": "LED Light Degradation", "effect": "إضاءة ضعيفة وعدم دقة الفحص", "corrective": {"id": "CM-124", "activity": "استبدال وحدة الإضاءة"}},
    {"id": "F-125", "componentId": "CD-179", "rootCause": "اتساخ القرص أو ارتخاء التوصيلات", "kind": "Degradation", "failureMode": "Encoder Signal Error", "effect": "فقدان التزامن بين العلبة والكاميرا", "corrective": {"id": "CM-125", "activity": "تنظيف المشفر ومعايرته"}},
    {"id": "F-126", "componentId": "CD-180", "rootCause": "تلف الملف أو انسداد صمام الهواء", "kind": "Breakdown", "failureMode": "Reject Valve Failure", "effect": "عدم إخراج العلب المرفوضة ومرور علب معيبة", "corrective": {"id": "CM-126", "activity": "استبدال صمام الرفض واختباره"}},
    {"id": "F-127", "componentId": "CD-181", "rootCause": "عطل في مصدر التغذية أو ارتفاع الحرارة", "kind": "Breakdown", "failureMode": "Vision Controller Fault", "effect": "توقف نظام الفحص وتوقف الخط", "corrective": {"id": "CM-127", "activity": "استبدال مصدر تغذية المتحكم"}},
  ],
  preventive: [
    {"id": "PM-121", "frequency": 15, "unit": "Day", "activity": "تنظيف عدسة الكاميرا", "componentId": "CD-177"},
    {"id": "PM-122", "frequency": 30, "unit": "Day", "activity": "فحص وحدة الإضاءة وشدتها", "componentId": "CD-178"},
    {"id": "PM-123", "frequency": 30, "unit": "Day", "activity": "فحص المشفر وتنظيفه", "componentId": "CD-179"},
    {"id": "PM-124", "frequency": 15, "unit": "Day", "activity": "اختبار صمام الرفض", "componentId": "CD-180"},
    {"id": "PM-125", "frequency": 15, "unit": "Day", "activity": "فحص أغطية الأمان", "componentId": "CD-182"},
  ],
  io: [
    {"id": "MO-406", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-407", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-408", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-409", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-410", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-411", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-412", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-413", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-414", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-415", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-416", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-417", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-418", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-419", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-420", "specId": "MS-33", "notes": "لقياس عدد الوحدات المعيبة."},
    {"id": "MO-421", "specId": "MS-37", "notes": "لقياس الانحراف في الأبعاد عن القيمة المطلوبة."},
    {"id": "MO-422", "specId": "MS-38", "notes": "لقياس سمك المعدن."},
    {"id": "MO-423", "specId": "MS-40", "notes": "لقياس عدد الوحدات المعاد تشغيلها."},
    {"id": "MO-424", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-425", "specId": "MS-79", "notes": "لقياس عدد العلب السليمة التي رُفضت بالخطأ."},
    {"id": "MO-567", "specId": "MS-69", "notes": "لقياس إجمالي الإنتاج بما فيه المرفوض."},
  ],
};
