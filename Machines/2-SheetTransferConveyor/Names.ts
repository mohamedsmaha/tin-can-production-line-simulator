import type { MachineData } from "../../Core/Types.ts";

import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* Sheet Transfer Conveyor - measurements                              */
/* ================================================================== */

export const MeasurementIdentity = {
  TotalProduction:       { id: "MO-21", name: "Total Production" },
  OperatingTime:         { id: "MO-22", name: "Operating Time" },
  IdleTime:              { id: "MO-23", name: "Idle Time" },
  Temperature:           { id: "MO-24", name: "Temperature" },
  VibrationVelocity:     { id: "MO-25", name: "Vibration Velocity" },
  LubricationLevel:      { id: "MO-26", name: "Lubrication Level" },
  NoiseLevel:            { id: "MO-27", name: "Noise Level" },
  ActiveEnergy:          { id: "MO-28", name: "Active Energy" },
  ActivePower:           { id: "MO-29", name: "Active Power" },
  Current:               { id: "MO-30", name: "Current" },
  PowerFactor:           { id: "MO-31", name: "Power Factor" },
  FeedingJamQuantity:    { id: "MO-32", name: "Feeding Jam Quantity" },
  MisalignmentQuantity:  { id: "MO-33", name: "Misalignment Quantity" },
  ConveyorSpeed:         { id: "MO-34", name: "Conveyor Speed" },
  RollerRotationSpeed:   { id: "MO-35", name: "Roller Rotation Speed" },
  SheetTransferTime:     { id: "MO-36", name: "Sheet Transfer Time" },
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

export const SheetTransferConveyor_OperatingModeIdentity = {
  Stop: { id: "OPM-3", name: "Stop" },
  ON:   { id: "OPM-4", name: "ON" },
} as const;

export type SheetTransferConveyorOperatingModeType =
  IdentityOf<typeof SheetTransferConveyor_OperatingModeIdentity>;

export type OperatingModeID = SheetTransferConveyorOperatingModeType["id"];

/* ================================================================== */
/* Failures (degraded operation)                                       */
/* ================================================================== */

export const SheetTransferConveyor_FailureIdentity = {
  RollerSurfaceWear:    { id: "F-008", name: "Roller Surface Wear" },
  BearingWear:          { id: "F-009", name: "Bearing Wear" },
  DriveChainElongation: { id: "F-010", name: "Drive Chain Elongation" },
} as const;

export type FailureType = IdentityOf<typeof SheetTransferConveyor_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns (severe / sudden faults)                                 */
/* ================================================================== */

export const SheetTransferConveyor_BreakdownIdentity = {
  MotorFailure:      { id: "F-011", name: "Motor Failure" },
  DriveChainBreakage:{ id: "F-012", name: "Drive Chain Breakage" },
} as const;

export type BreakdownType = IdentityOf<typeof SheetTransferConveyor_BreakdownIdentity>;
export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                              */
/* ================================================================== */

export const SheetTransferConveyor_CorrectiveMaintenanceIdentity = {
  ConveyorRollerReplacement: {
    id: "CM-008",
    name: "Conveyor Roller Replacement",
  },
  BearingReplacement: {
    id: "CM-009",
    name: "Damaged Bearing Replacement",
  },
  DriveChainReplacement: {
    id: "CM-010",
    name: "Excessively Elongated Drive Chain Replacement",
  },
  DriveMotorRepair: {
    id: "CM-011",
    name: "Drive Motor Repair or Replacement",
  },
  BrokenDriveChainReplacement: {
    id: "CM-012",
    name: "Broken Drive Chain Replacement and Sprocket Inspection",
  },
} as const;

export type CorrectiveMaintenanceType =
  IdentityOf<typeof SheetTransferConveyor_CorrectiveMaintenanceIdentity>;

export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID */
export const FAULT_TO_CORRECTIVE: Record<
  FailureID | BreakdownID,
  CorrectiveMaintenanceID
> = {
  "F-008": "CM-008",
  "F-009": "CM-009",
  "F-010": "CM-010",
  "F-011": "CM-011",
  "F-012": "CM-012",
};

export const CORRECTIVE_TO_FAULT: Record<
  CorrectiveMaintenanceID,
  FailureID | BreakdownID
> = {
  "CM-008": "F-008",
  "CM-009": "F-009",
  "CM-010": "F-010",
  "CM-011": "F-011",
  "CM-012": "F-012",
};

/* ================================================================== */
/* Preventive maintenance                                              */
/* ================================================================== */

export const SheetTransferConveyor_PreventiveMaintenanceIdentity = {
  ConveyorRollerInspection: {
    id: "PM-006",
    name: "Conveyor Roller Surface Inspection",
  },
  DriveMotorInspection: {
    id: "PM-007",
    name: "Drive Motor Inspection",
  },
  GearboxOilInspection: {
    id: "PM-008",
    name: "Gearbox Oil Level and Leakage Inspection",
  },
  DriveChainInspection: {
    id: "PM-009",
    name: "Drive Chain Tension Inspection and Lubrication",
  },
  BearingInspection: {
    id: "PM-010",
    name: "Bearing Inspection and Lubrication",
  },
} as const;

export type PreventiveMaintenanceType =
  IdentityOf<typeof SheetTransferConveyor_PreventiveMaintenanceIdentity>;

export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days
export const SheetTransferConveyor_PM_FREQUENCY: Record<
  PreventiveMaintenanceID,
  number
> = {
  "PM-006": 1, // Daily
  "PM-007": 1, // Daily
  "PM-008": 1, // Daily
  "PM-009": 1, // Daily
  "PM-010": 1, // Daily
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
  machine: {"id": "M-2", "name": "Sheet Transfer Conveyor", "category": "Forming", "type": "Conveyor", "task": "نقل ألواح الصفيح من ماكينة التغذية إلى ماكينة الكبس."},
  components: [
    {"id": "CD-12", "categoryId": "CC-1", "name": "Conveyor Rollers", "description": "رولات نقل ألواح الصفيح."},
    {"id": "CD-13", "categoryId": "CC-2", "name": "Drive Motor", "description": "تشغيل الناقل وتوفير الحركة."},
    {"id": "CD-14", "categoryId": "CC-7", "name": "Gearbox", "description": "تخفيض السرعة وزيادة عزم الدوران."},
    {"id": "CD-15", "categoryId": "CC-7", "name": "Drive Chain", "description": "نقل الحركة من المحرك إلى الرولات."},
    {"id": "CD-16", "categoryId": "CC-1", "name": "Conveyor Frame", "description": "الهيكل الحامل لأجزاء الناقل."},
    {"id": "CD-17", "categoryId": "CC-1", "name": "Bearings", "description": "دعم الرولات والسماح بدورانها."},
    {"id": "CD-18", "categoryId": "CC-1", "name": "Side Guides", "description": "توجيه ألواح الصفيح أثناء النقل."},
    {"id": "CD-19", "categoryId": "CC-5", "name": "Control Panel", "description": "تشغيل وإيقاف الناقل."},
  ],
  failureModes: [
    {"id": "F-008", "componentId": "Conveyor Rollers", "rootCause": "الاحتكاك المستمر وتآكل سطح الرولات نتيجة الاستخدام المتكرر.", "kind": "Degradation", "failureMode": "Roller Surface Wear", "effect": "انخفاض كفاءة نقل ألواح الصفيح واحتمالية انزلاقها أثناء الحركة.", "corrective": {"id": "CM-008", "activity": "استبدال رولات الناقل المتآكلة"}},
    {"id": "F-009", "componentId": "Bearings", "rootCause": "نقص التشحيم والتشغيل المستمر للمحامل.", "kind": "Degradation", "failureMode": "Bearing Wear", "effect": "زيادة الاحتكاك والاهتزاز وارتفاع درجة حرارة المحامل.", "corrective": {"id": "CM-009", "activity": "استبدال المحامل التالفة"}},
    {"id": "F-010", "componentId": "Drive Chain", "rootCause": "الأحمال المستمرة وعدم كفاية التشحيم لسلسلة نقل الحركة.", "kind": "Degradation", "failureMode": "Drive Chain Elongation", "effect": "عدم انتظام نقل الحركة وانخفاض كفاءة دوران الرولات.", "corrective": {"id": "CM-010", "activity": "استبدال سلسلة نقل الحركة المتمددة بشكل زائد"}},
    {"id": "F-011", "componentId": "Drive Motor", "rootCause": "زيادة الحمل الكهربائي وتلف العزل الكهربائي لملفات المحرك.", "kind": "Breakdown", "failureMode": "Motor Failure", "effect": "توقف الناقل بالكامل نتيجة فقدان القدرة على تشغيل الرولات.", "corrective": {"id": "CM-011", "activity": "إصلاح أو استبدال محرك التشغيل التالف"}},
    {"id": "F-012", "componentId": "Drive Chain", "rootCause": "الشد الزائد للسلسلة والتعرض لحمل ميكانيكي مفاجئ.", "kind": "Breakdown", "failureMode": "Drive Chain Breakage", "effect": "انقطاع نقل الحركة وتوقف الناقل عن نقل ألواح الصفيح.", "corrective": {"id": "CM-012", "activity": "استبدال سلسلة نقل الحركة المقطوعة وفحص تروس السلسلة"}},
  ],
  preventive: [
    {"id": "PM-006", "frequency": 15, "unit": "Day", "activity": "فحص سطح رولات الناقل والتأكد من عدم وجود تآكل أو تلف", "componentId": "CD-12"},
    {"id": "PM-007", "frequency": 15, "unit": "Day", "activity": "فحص محرك التشغيل والتأكد من عدم وجود ارتفاع غير طبيعي في درجة الحرارة أو اهتزاز", "componentId": "CD-13"},
    {"id": "PM-008", "frequency": 15, "unit": "Day", "activity": "فحص مستوى زيت صندوق التروس والتأكد من عدم وجود تسريب", "componentId": "CD-14"},
    {"id": "PM-009", "frequency": 15, "unit": "Day", "activity": "فحص شد سلسلة نقل الحركة وتزييت الوصلات", "componentId": "CD-15"},
    {"id": "PM-010", "frequency": 15, "unit": "Day", "activity": "فحص المحامل وتزييتها ومراقبة درجة حرارتها", "componentId": "CD-17"},
  ],
  io: [
    {"id": "MO-21", "specId": "MS-1", "notes": "إجمالي عدد ألواح الصفيح التي نقلها الناقل."},
    {"id": "MO-22", "specId": "MS-16", "notes": "إجمالي وقت تشغيل الناقل."},
    {"id": "MO-23", "specId": "MS-17", "notes": "إجمالي وقت خمول الناقل."},
    {"id": "MO-24", "specId": "MS-20", "notes": "درجة حرارة المحرك أو علبة التروس أو المحامل."},
    {"id": "MO-25", "specId": "MS-21", "notes": "مستوى الاهتزاز في المحرك أو الرولات أو المحامل."},
    {"id": "MO-26", "specId": "MS-23", "notes": "مستوى مادة التشحيم في نظام التشحيم."},
    {"id": "MO-27", "specId": "MS-24", "notes": "مستوى الضوضاء الصادرة من الناقل."},
    {"id": "MO-28", "specId": "MS-42", "notes": "إجمالي الطاقة الكهربائية المستهلكة."},
    {"id": "MO-29", "specId": "MS-45", "notes": "القدرة الكهربائية الفعلية المستهلكة."},
    {"id": "MO-30", "specId": "MS-48", "notes": "التيار الكهربائي المسحوب بواسطة المحرك."},
    {"id": "MO-31", "specId": "MS-49", "notes": "معامل القدرة الكهربائية."},
    {"id": "MO-32", "specId": "MS-61", "notes": "عدد مرات انحشار ألواح الصفيح على الناقل."},
    {"id": "MO-33", "specId": "MS-62", "notes": "عدد حالات عدم محاذاة ألواح الصفيح أثناء النقل."},
    {"id": "MO-34", "specId": "MS-66", "notes": "سرعة حركة الناقل."},
    {"id": "MO-35", "specId": "MS-67", "notes": "سرعة دوران رولات الناقل."},
    {"id": "MO-36", "specId": "MS-68", "notes": "الزمن اللازم لنقل اللوح من بداية الناقل إلى نهايته."},
  ],
};
