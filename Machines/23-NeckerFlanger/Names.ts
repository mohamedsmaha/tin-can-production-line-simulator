import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Necker / Flanger (M-23) - measurements                             */
/* ================================================================== */

export const MeasurementIdentity = {
  OperatingTime:             { id: "MO-371", name: "Operating Time" },
  IdleTime:                  { id: "MO-372", name: "Idle Time" },
  Temperature:               { id: "MO-373", name: "Temperature" },
  VibrationVelocity:         { id: "MO-374", name: "Vibration Velocity" },
  LubricationLevel:          { id: "MO-375", name: "Lubrication Level" },
  NoiseLevel:                { id: "MO-376", name: "Noise Level" },
  ActiveEnergy:              { id: "MO-377", name: "Active Energy" },
  ActivePower:               { id: "MO-378", name: "Active Power" },
  Voltage:                   { id: "MO-379", name: "Voltage" },
  Current:                   { id: "MO-380", name: "Current" },
  PowerFactor:               { id: "MO-381", name: "Power Factor" },
  TotalProduction:           { id: "MO-382", name: "Total Production" },
  RejectedProduction:        { id: "MO-383", name: "Rejected Production" },
  ActualProductionSpeed:     { id: "MO-384", name: "Actual Production Speed" },
  SetupTime:                 { id: "MO-385", name: "Setup Time" },
  ChangeoverTime:            { id: "MO-386", name: "Changeover Time" },
  ScrapQuantity:             { id: "MO-387", name: "Scrap Quantity" },
  DimensionalDeviation:      { id: "MO-388", name: "Dimensional Deviation" },
  LubricantConsumption:      { id: "MO-389", name: "Lubricant Consumption" },
  CompressedAirConsumption:  { id: "MO-390", name: "Compressed Air Consumption" },
  DefectQuantity:            { id: "MO-391", name: "Defect Quantity" },
  GrossProduction:           { id: "MO-566", name: "Gross Production" },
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

export const NeckerFlanger_OperatingModeIdentity = {
  Stop: { id: "OPM-45", name: "Stop" },
  ON:   { id: "OPM-46", name: "ON" },
} as const;

export type NeckerFlangerOperatingModeType =
  IdentityOf<typeof NeckerFlanger_OperatingModeIdentity>;

export type OperatingModeID = NeckerFlangerOperatingModeType["id"];

/* ================================================================== */
/* Degradation failures                                               */
/* ================================================================== */

export const NeckerFlanger_FailureIdentity = {
  NeckingDieWear: {
    id: "F-113",
    name: "Necking Die Wear",
  },
  FlangingToolWear: {
    id: "F-114",
    name: "Flanging Tool Wear",
  },
  InsufficientLubrication: {
    id: "F-115",
    name: "Insufficient Lubrication",
  },
} as const;

export type FailureType = IdentityOf<typeof NeckerFlanger_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns                                                         */
/* ================================================================== */

export const NeckerFlanger_BreakdownIdentity = {
  CamFollowerSeizure: {
    id: "F-116",
    name: "Cam Follower Seizure",
  },
  PneumaticPusherFailure: {
    id: "F-117",
    name: "Pneumatic Pusher Failure",
  },
} as const;

export type BreakdownType =
  IdentityOf<typeof NeckerFlanger_BreakdownIdentity>;

export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                             */
/* ================================================================== */

export const NeckerFlanger_CorrectiveMaintenanceIdentity = {
  NeckingDieReplacementAndAlignment: {
    id: "CM-113",
    name: "Necking Die Replacement and Alignment",
  },
  FlangingToolReplacement: {
    id: "CM-114",
    name: "Flanging Tool Replacement",
  },
  OilFilterReplacementAndLubricationLineCleaning: {
    id: "CM-115",
    name: "Oil Filter Replacement and Lubrication Line Cleaning",
  },
  CamFollowerReplacement: {
    id: "CM-116",
    name: "Cam Follower Replacement",
  },
  PneumaticPusherRepair: {
    id: "CM-117",
    name: "Pneumatic Pusher Repair",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof NeckerFlanger_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */

export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-113": "CM-113",
  "F-114": "CM-114",
  "F-115": "CM-115",
  "F-116": "CM-116",
  "F-117": "CM-117",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-113": "F-113",
  "CM-114": "F-114",
  "CM-115": "F-115",
  "CM-116": "F-116",
  "CM-117": "F-117",
};

/* ================================================================== */
/* Preventive maintenance                                             */
/* ================================================================== */

export const NeckerFlanger_PreventiveMaintenanceIdentity = {
  NeckingDieInspection: {
    id: "PM-111",
    name: "Necking Die Inspection",
  },
  FlangingToolInspection: {
    id: "PM-112",
    name: "Flanging Tool Inspection",
  },
  LubricationSystemInspection: {
    id: "PM-113",
    name: "Lubrication System Inspection",
  },
  CamFollowerInspection: {
    id: "PM-114",
    name: "Cam Follower Inspection",
  },
  GearboxOilLevelInspection: {
    id: "PM-115",
    name: "Gearbox Oil Level Inspection",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof NeckerFlanger_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const NeckerFlanger_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-111": 7, // Every 7 days
  "PM-112": 7, // Every 7 days
  "PM-113": 1, // Every day
  "PM-114": 30, // Every 30 days
  "PM-115": 30, // Every 30 days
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
  machine: {"id": "M-23", "name": "Necker / Flanger", "category": "Finishing", "type": "Forming Machine", "task": "تضييق فوهة العلبة وتشكيل الحافة (الفلنجة) تمهيدًا للإغلاق."},
  components: [
    {"id": "CD-163", "categoryId": "CC-1", "name": "Necking Die", "description": "تضييق فتحة العلبة"},
    {"id": "CD-164", "categoryId": "CC-1", "name": "Flanging Tool", "description": "تشكيل حافة العلبة (الفلنجة)"},
    {"id": "CD-165", "categoryId": "CC-10", "name": "Lubrication System", "description": "تشحيم أجزاء الماكينة المتحركة"},
    {"id": "CD-166", "categoryId": "CC-7", "name": "Cam Follower", "description": "نقل الحركة من الكامة إلى الأدوات"},
    {"id": "CD-167", "categoryId": "CC-3", "name": "Pneumatic Pusher", "description": "دفع العلب داخل محطات التضييق"},
    {"id": "CD-168", "categoryId": "CC-2", "name": "Main Drive Motor", "description": "تشغيل الماكينة"},
    {"id": "CD-169", "categoryId": "CC-7", "name": "Main Drive Gearbox", "description": "نقل الحركة داخل الماكينة"},
  ],
  failureModes: [
    {"id": "F-113", "componentId": "CD-163", "rootCause": "الاحتكاك المستمر بالمعدن", "kind": "Degradation", "failureMode": "Necking Die Wear", "effect": "تشويه عنق العلبة وعدم انتظام قطر الفتحة", "corrective": {"id": "CM-113", "activity": "استبدال قالب التضييق وضبطه"}},
    {"id": "F-114", "componentId": "CD-164", "rootCause": "التآكل نتيجة الضغط المتكرر", "kind": "Degradation", "failureMode": "Flanging Tool Wear", "effect": "حافة غير منتظمة وصعوبة إغلاق العلبة لاحقًا", "corrective": {"id": "CM-114", "activity": "استبدال أداة الفلنجة"}},
    {"id": "F-115", "componentId": "CD-165", "rootCause": "انسداد مرشح الزيت أو نقص كمية الزيت", "kind": "Degradation", "failureMode": "Insufficient Lubrication", "effect": "احتكاك زائد وارتفاع الحرارة وتآكل مبكر", "corrective": {"id": "CM-115", "activity": "استبدال مرشح الزيت وتنظيف خطوط التشحيم"}},
    {"id": "F-116", "componentId": "CD-166", "rootCause": "نقص التشحيم أو التآكل", "kind": "Breakdown", "failureMode": "Cam Follower Seizure", "effect": "تعطل حركة المحطة وتوقف الماكينة", "corrective": {"id": "CM-116", "activity": "استبدال تابع الكامة"}},
    {"id": "F-117", "componentId": "CD-167", "rootCause": "تلف مانع التسرب أو انسداد صمام الهواء", "kind": "Breakdown", "failureMode": "Pneumatic Pusher Failure", "effect": "عدم دفع العلبة بشكل صحيح وحدوث انحشار", "corrective": {"id": "CM-117", "activity": "إصلاح الدافع الهوائي"}},
  ],
  preventive: [
    {"id": "PM-111", "frequency": 15, "unit": "Day", "activity": "فحص قالب التضييق وحالة سطحه", "componentId": "CD-163"},
    {"id": "PM-112", "frequency": 15, "unit": "Day", "activity": "فحص أداة الفلنجة والتأكد من عدم تآكلها", "componentId": "CD-164"},
    {"id": "PM-113", "frequency": 15, "unit": "Day", "activity": "فحص نظام التشحيم ومستوى الزيت", "componentId": "CD-165"},
    {"id": "PM-114", "frequency": 30, "unit": "Day", "activity": "فحص تابع الكامة", "componentId": "CD-166"},
    {"id": "PM-115", "frequency": 30, "unit": "Day", "activity": "فحص مستوى زيت علبة التروس", "componentId": "CD-169"},
  ],
  io: [
    {"id": "MO-371", "specId": "MS-16", "notes": "لتحديد زمن تشغيل الماكينة الفعلي."},
    {"id": "MO-372", "specId": "MS-17", "notes": "لتحديد زمن توقف الماكينة وهي جاهزة."},
    {"id": "MO-373", "specId": "MS-20", "notes": "لمراقبة درجة حرارة الماكينة والتأكد من بقائها ضمن الحدود المسموحة."},
    {"id": "MO-374", "specId": "MS-21", "notes": "لمراقبة اهتزاز الماكينة واكتشاف التآكل أو عدم الاتزان مبكرًا."},
    {"id": "MO-375", "specId": "MS-23", "notes": "لمراقبة مستوى الزيت في نظام التشحيم."},
    {"id": "MO-376", "specId": "MS-24", "notes": "لمراقبة مستوى الضوضاء واكتشاف المشاكل الميكانيكية."},
    {"id": "MO-377", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية التي تستهلكها الماكينة."},
    {"id": "MO-378", "specId": "MS-45", "notes": "لقياس القدرة الكهربائية الفعلية أثناء التشغيل."},
    {"id": "MO-379", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية للماكينة."},
    {"id": "MO-380", "specId": "MS-48", "notes": "لمراقبة التيار الذي تسحبه الماكينة واكتشاف الأحمال الزائدة."},
    {"id": "MO-381", "specId": "MS-49", "notes": "لقياس معامل القدرة والتأكد من كفاءة استخدام الطاقة."},
    {"id": "MO-382", "specId": "MS-1", "notes": "لقياس إجمالي الإنتاج الذي مرّ بالماكينة خلال فترة التشغيل."},
    {"id": "MO-383", "specId": "MS-3", "notes": "لقياس عدد الوحدات المرفوضة خلال الفترة."},
    {"id": "MO-384", "specId": "MS-15", "notes": "لقياس سرعة الإنتاج الفعلية للماكينة في الساعة."},
    {"id": "MO-385", "specId": "MS-29", "notes": "لقياس زمن تجهيز الماكينة قبل بدء الإنتاج."},
    {"id": "MO-386", "specId": "MS-30", "notes": "لقياس زمن تغيير المقاس أو المنتج."},
    {"id": "MO-387", "specId": "MS-10", "notes": "لقياس كمية الخردة الناتجة."},
    {"id": "MO-388", "specId": "MS-37", "notes": "لقياس الانحراف في الأبعاد عن القيمة المطلوبة."},
    {"id": "MO-389", "specId": "MS-12", "notes": "لقياس كمية الزيوت المستهلكة."},
    {"id": "MO-390", "specId": "MS-13", "notes": "لقياس كمية الهواء المضغوط التي تستهلكها الماكينة."},
    {"id": "MO-391", "specId": "MS-33", "notes": "لقياس عدد الوحدات المعيبة."},
    {"id": "MO-566", "specId": "MS-69", "notes": "لقياس إجمالي الإنتاج بما فيه المرفوض."},
  ],
};
