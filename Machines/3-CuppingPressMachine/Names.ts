import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Hydraulic Press Machine - measurements                              */
/* ================================================================== */

export const MeasurementIdentity = {
  TotalProduction:          { id: "MO-37", name: "Total Production" },
  RejectedProduction:       { id: "MO-38", name: "Rejected Production" },
  RawMaterialConsumption:   { id: "MO-39", name: "Raw Material Consumption" },
  ScrapQuantity:            { id: "MO-40", name: "Scrap Quantity" },
  LubricantConsumption:     { id: "MO-41", name: "Lubricant Consumption" },
  ActualProductionSpeed:    { id: "MO-42", name: "Actual Production Speed" },
  OperatingTime:            { id: "MO-43", name: "Operating Time" },
  IdleTime:                 { id: "MO-44", name: "Idle Time" },
  Temperature:              { id: "MO-45", name: "Temperature" },
  VibrationVelocity:        { id: "MO-46", name: "Vibration Velocity" },
  Pressure:                 { id: "MO-47", name: "Pressure" },
  LubricationLevel:         { id: "MO-48", name: "Lubrication Level" },
  SetupTime:                { id: "MO-49", name: "Setup Time" },
  ChangeoverTime:           { id: "MO-50", name: "Changeover Time" },
  DefectQuantity:           { id: "MO-51", name: "Defect Quantity" },
  DimensionalDeviation:     { id: "MO-52", name: "Dimensional Deviation" },
  Thickness:                { id: "MO-53", name: "Thickness" },
  ReworkQuantity:           { id: "MO-54", name: "Rework Quantity" },
  ActiveEnergy:             { id: "MO-55", name: "Active Energy" },
  ActivePower:              { id: "MO-56", name: "Active Power" },
  Voltage:                  { id: "MO-57", name: "Voltage" },
  Current:                  { id: "MO-58", name: "Current" },
  PowerFactor:              { id: "MO-59", name: "Power Factor" },
} as const;

export type MeasurementType = IdentityOf<typeof MeasurementIdentity>;
export type MeasurementsName = MeasurementType["name"];
export type MeasurementID = MeasurementType["id"];

export const MEASUREMENT_ID_BY_NAME = Object.fromEntries(
  Object.values(MeasurementIdentity).map((m) => [m.name, m.id])
) as Record<MeasurementsName, MeasurementID>;

/* ================================================================== */
/* Operating modes                                                     */
/* ================================================================== */

export const CuppingPress_OperatingModeIdentity = {
  Stop: { id: "OPM-5", name: "Stop" },
  ON:   { id: "OPM-6", name: "ON" },
} as const;

export type CuppingPressOperatingModeType =
  IdentityOf<typeof CuppingPress_OperatingModeIdentity>;

export type OperatingModeID = CuppingPressOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                                */
/* ================================================================== */

export const CuppingPress_FailureIdentity = {
  PressureSensorInaccuracy: {
    id: "F-015",
    name: "Pressure Sensor Inaccuracy",
  },
  PLCControlFault: {
    id: "F-016",
    name: "PLC Control Fault",
  },
  SafetyLightCurtainFault: {
    id: "F-017",
    name: "Safety Light Curtain Fault",
  },
} as const;

export type FailureType = IdentityOf<typeof CuppingPress_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                          */
/* ================================================================== */

export const CuppingPress_BreakdownIdentity = {
  HydraulicCylinderSealFailure: {
    id: "F-013",
    name: "Hydraulic Cylinder Seal Failure",
  },
  HydraulicPumpWear: {
    id: "F-014",
    name: "Hydraulic Pump Internal Wear",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof CuppingPress_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                              */
/* ================================================================== */

export const CuppingPress_CorrectiveMaintenanceIdentity = {
  HydraulicCylinderSealReplacement: {
    id: "CM-013",
    name: "Hydraulic Cylinder Seal Replacement",
  },
  HydraulicPumpRepair: {
    id: "CM-014",
    name: "Hydraulic Pump Cleaning and Repair",
  },
  PressureSensorCalibration: {
    id: "CM-015",
    name: "Pressure Sensor Cleaning and Calibration",
  },
  PLCControllerRepair: {
    id: "CM-016",
    name: "PLC Controller Inspection and Repair",
  },
  SafetyLightCurtainRepair: {
    id: "CM-017",
    name: "Safety Light Curtain Cleaning and Repair",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof CuppingPress_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-013": "CM-013",
  "F-014": "CM-014",
  "F-015": "CM-015",
  "F-016": "CM-016",
  "F-017": "CM-017",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-013": "F-013",
  "CM-014": "F-014",
  "CM-015": "F-015",
  "CM-016": "F-016",
  "CM-017": "F-017",
};

/* ================================================================== */
/* Preventive maintenance                                              */
/* ================================================================== */

export const CuppingPress_PreventiveMaintenanceIdentity = {
  HydraulicCylinderInspection: {
    id: "PM-011",
    name: "Hydraulic Cylinder Seal Inspection",
  },
  HydraulicPumpInspection: {
    id: "PM-012",
    name: "Hydraulic Pump Inspection",
  },
  PressureSensorInspection: {
    id: "PM-013",
    name: "Pressure Sensor Calibration Inspection",
  },
  PLCControllerInspection: {
    id: "PM-014",
    name: "PLC Controller Inspection",
  },
  SafetyLightCurtainInspection: {
    id: "PM-015",
    name: "Safety Light Curtain Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof CuppingPress_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const CuppingPress_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-011": 30, // Every 30 days
  "PM-012": 30, // Every 30 days
  "PM-013": 90, // Every 90 days
  "PM-014": 90, // Every 90 days
  "PM-015": 7,  // Every 7 days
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
  machine: {"id": "M-3", "name": "Cupping Press Machine", "category": "Forming", "type": "Press Machine", "task": "تقوم الماكينة بتشكيل ألواح الصاج المسطحة وتحويلها إلى أجزاء مجوفة تشبه الأكواب، باستخدام الضغط والقوالب."},
  components: [
    {"id": "CD-20", "categoryId": "CC-1", "name": "Machine Frame", "description": "الهيكل الرئيسي الذي يحمل أجزاء الماكينة ويتحمل قوى الكبس."},
    {"id": "CD-21", "categoryId": "CC-1", "name": "Press Ram", "description": "الجزء المتحرك المسؤول عن تنفيذ حركة الكبس."},
    {"id": "CD-22", "categoryId": "CC-1", "name": "Punch", "description": "أداة ضغط الصاج وتشكيله إلى شكل مجوف."},
    {"id": "CD-23", "categoryId": "CC-1", "name": "Die", "description": "القالب الذي يحدد شكل وأبعاد المنتج."},
    {"id": "CD-24", "categoryId": "CC-4", "name": "Hydraulic Cylinder", "description": "أسطوانة تولد قوة الكبس باستخدام الضغط الهيدروليكي."},
    {"id": "CD-25", "categoryId": "CC-4", "name": "Hydraulic Pump", "description": "تضخ الزيت لتوفير الضغط اللازم للنظام الهيدروليكي."},
    {"id": "CD-26", "categoryId": "CC-2", "name": "Electric Motor", "description": "يشغل المضخة الهيدروليكية."},
    {"id": "CD-27", "categoryId": "CC-5", "name": "PLC Controller", "description": "يتحكم في تسلسل عمليات الماكينة."},
    {"id": "CD-28", "categoryId": "CC-6", "name": "Pressure Sensor", "description": "يقيس ضغط النظام الهيدروليكي."},
    {"id": "CD-29", "categoryId": "CC-9", "name": "Safety Light Curtain", "description": "يحمي المشغلين من خلال اكتشاف الدخول إلى منطقة الخطر."},
  ],
  failureModes: [
    {"id": "F-013", "componentId": "CD-24", "rootCause": "تلف مانع التسرب الداخلي للأسطوانة الهيدروليكية", "kind": "Breakdown", "failureMode": "تسريب الزيت من الأسطوانة الهيدروليكية وفقدان ضغط الكبس", "effect": "توقف الماكينة عن تنفيذ عملية الكبس", "corrective": {"id": "CM-013", "activity": "استبدال مانع التسرب التالف وفحص الأسطوانة الهيدروليكية والتأكد من عدم وجود تسريب"}},
    {"id": "F-014", "componentId": "CD-25", "rootCause": "تآكل الأجزاء الداخلية للمضخة بسبب تلوث الزيت", "kind": "Breakdown", "failureMode": "انخفاض كفاءة المضخة الهيدروليكية وعدم القدرة على توفير الضغط المطلوب", "effect": "انخفاض قوة الكبس وعدم اكتمال تشكيل المنتج", "corrective": {"id": "CM-014", "activity": "تنظيف النظام الهيدروليكي واستبدال الزيت الملوث وإصلاح أو استبدال المضخة"}},
    {"id": "F-015", "componentId": "CD-28", "rootCause": "تراكم الأوساخ أو انحراف معايرة حساس الضغط", "kind": "Degradation", "failureMode": "إعطاء قراءات ضغط غير دقيقة", "effect": "عدم دقة التحكم في قوة الكبس", "corrective": {"id": "CM-015", "activity": "تنظيف حساس الضغط وإعادة معايرته أو استبداله عند الحاجة"}},
    {"id": "F-016", "componentId": "CD-27", "rootCause": "خلل في برنامج التحكم أو تلف أحد مكونات وحدة التحكم", "kind": "Degradation", "failureMode": "حدوث خلل في تسلسل أوامر التشغيل", "effect": "تنفيذ عمليات الكبس بترتيب غير صحيح", "corrective": {"id": "CM-016", "activity": "فحص وحدة PLC ومراجعة برنامج التحكم وإصلاح أو استبدال المكونات التالفة"}},
    {"id": "F-017", "componentId": "CD-29", "rootCause": "تراكم الأتربة أو تلف وحدة الإرسال والاستقبال الضوئي", "kind": "Degradation", "failureMode": "عدم اكتشاف دخول جسم إلى منطقة الخطر", "effect": "ضعف كفاءة نظام الحماية من الحوادث", "corrective": {"id": "CM-017", "activity": "تنظيف وحدات الستارة الضوئية وفحص التوصيلات واختبار وظائف الحماية"}},
  ],
  preventive: [
    {"id": "PM-011", "frequency": 30, "unit": "Day", "activity": "فحص الأسطوانة الهيدروليكية والتأكد من عدم وجود تسريب زيت أو تلف في مانع التسرب", "componentId": "CD-24"},
    {"id": "PM-012", "frequency": 30, "unit": "Day", "activity": "فحص المضخة الهيدروليكية ومراقبة مستوى الضوضاء والاهتزاز والتأكد من نظافة الزيت", "componentId": "CD-25"},
    {"id": "PM-013", "frequency": 90, "unit": "Day", "activity": "تنظيف حساس الضغط والتحقق من دقة قراءاته ومقارنة النتائج بأداة قياس مرجعية", "componentId": "CD-28"},
    {"id": "PM-014", "frequency": 90, "unit": "Day", "activity": "فحص توصيلات وحدة التحكم PLC ومراجعة سجل الأخطاء واختبار تسلسل التشغيل", "componentId": "CD-27"},
    {"id": "PM-015", "frequency": 15, "unit": "Day", "activity": "تنظيف الستارة الضوئية واختبار استجابتها عند قطع الشعاع الضوئي", "componentId": "CD-29"},
  ],
  io: [
    {"id": "MO-37", "specId": "MS-1", "notes": "قياس إجمالي عدد القطع المنتجة خلال فترة التشغيل."},
    {"id": "MO-38", "specId": "MS-3", "notes": "قياس عدد القطع المرفوضة بسبب عيوب الجودة."},
    {"id": "MO-39", "specId": "MS-8", "notes": "قياس كمية المواد الخام المستهلكة."},
    {"id": "MO-40", "specId": "MS-10", "notes": "قياس وزن الخامات المهدرة أثناء عملية التشكيل."},
    {"id": "MO-41", "specId": "MS-12", "notes": "قياس كمية زيت التشحيم المستهلكة."},
    {"id": "MO-42", "specId": "MS-15", "notes": "قياس معدل الإنتاج الفعلي للماكينة في الساعة."},
    {"id": "MO-43", "specId": "MS-16", "notes": "قياس إجمالي وقت تشغيل الماكينة."},
    {"id": "MO-44", "specId": "MS-17", "notes": "قياس الوقت الذي تكون فيه الماكينة متاحة دون إنتاج."},
    {"id": "MO-45", "specId": "MS-20", "notes": "مراقبة درجة حرارة الماكينة ومكوناتها."},
    {"id": "MO-46", "specId": "MS-21", "notes": "مراقبة مستوى الاهتزاز الميكانيكي."},
    {"id": "MO-47", "specId": "MS-22", "notes": "مراقبة ضغط النظام الهيدروليكي."},
    {"id": "MO-48", "specId": "MS-23", "notes": "مراقبة مستوى زيت التشحيم المتبقي."},
    {"id": "MO-49", "specId": "MS-29", "notes": "قياس الوقت المستغرق لإعداد الماكينة قبل الإنتاج."},
    {"id": "MO-50", "specId": "MS-30", "notes": "قياس الوقت المستغرق لتغيير إعدادات الماكينة أو المنتج."},
    {"id": "MO-51", "specId": "MS-33", "notes": "قياس عدد العيوب المكتشفة في المنتجات."},
    {"id": "MO-52", "specId": "MS-37", "notes": "قياس الاختلاف بين أبعاد المنتج والأبعاد المطلوبة."},
    {"id": "MO-53", "specId": "MS-38", "notes": "قياس سُمك الصاج أو المنتج النهائي."},
    {"id": "MO-54", "specId": "MS-40", "notes": "قياس عدد القطع التي تحتاج إلى إعادة تشغيل أو إصلاح."},
    {"id": "MO-55", "specId": "MS-42", "notes": "قياس الطاقة الكهربائية الفعلية المستهلكة."},
    {"id": "MO-56", "specId": "MS-45", "notes": "مراقبة القدرة الكهربائية الفعلية المستهلكة."},
    {"id": "MO-57", "specId": "MS-47", "notes": "مراقبة جهد التغذية الكهربائية."},
    {"id": "MO-58", "specId": "MS-48", "notes": "مراقبة التيار الكهربائي المسحوب بواسطة الماكينة."},
    {"id": "MO-59", "specId": "MS-49", "notes": "مراقبة معامل القدرة الكهربائية."},
  ],
};
