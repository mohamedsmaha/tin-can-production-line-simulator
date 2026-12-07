import type { MachineData } from "../../Core/Types.ts";
import type { IdentityOf } from "../../Core/Types.ts";

/* ================================================================== */
/* SheetFeeder - measurements                                          */
/* ================================================================== */

export const MeasurementIdentity = {
  TotalProduction:           { id: "MO-1",  name: "Total Production" },
  ActualProductionSpeed:     { id: "MO-2",  name: "Actual Production Speed" },
  OperatingTime:             { id: "MO-3",  name: "Operating Time" },
  IdleTime:                  { id: "MO-4",  name: "Idle Time" },
  CompressedAirConsumption:  { id: "MO-5",  name: "Compressed Air Consumption" },
  Temperature:               { id: "MO-6",  name: "Temperature" },
  VibrationVelocity:         { id: "MO-7",  name: "Vibration Velocity" },
  Pressure:                  { id: "MO-8",  name: "Pressure" },
  SetupTime:                 { id: "MO-9",  name: "Setup Time" },
  ActiveEnergy:              { id: "MO-11", name: "Active Energy" },
  ActivePower:               { id: "MO-12", name: "Active Power" }, // id was missing -> MO-12 (matches report order)
  Voltage:                   { id: "MO-13", name: "Voltage" },
  Current:                   { id: "MO-14", name: "Current" },
  DoubleFeedingQuantity:     { id: "MO-15", name: "Double Feeding Quantity" },
  FeedingJamQuantity:        { id: "MO-16", name: "Feeding Jam Quantity" },
  MisalignmentQuantity:      { id: "MO-17", name: "Misalignment Quantity" },
  VacuumLevel:               { id: "MO-18", name: "Vacuum Level" },
  FeedingCycleTime:          { id: "MO-19", name: "Feeding Cycle Time" },
  MissingSheetQuantity:      { id: "MO-20", name: "Missing Sheet Quantity" },
} as const;

export type MeasurementType = IdentityOf<typeof MeasurementIdentity>;
export type MeasurementsName = MeasurementType["name"];
export type MeasurementID = MeasurementType["id"];

// name -> id lookup (used when building the Measurement list)
export const MEASUREMENT_ID_BY_NAME = Object.fromEntries(
  Object.values(MeasurementIdentity).map((m) => [m.name, m.id])
) as Record<MeasurementsName, MeasurementID>;

/* ================================================================== */
/* Operating modes                                                     */
/* ================================================================== */

export const SheetFeeder_OperatingModeIdentity = {
  Stop: { id: "OPM-1", name: "Stop" },
  ON:   { id: "OPM-2", name: "ON" }, // same order as every machine and as the Excel: Stop first, then ON
} as const;

export type SheetFeederOperatingModeType = IdentityOf<typeof SheetFeeder_OperatingModeIdentity>;
export type OperatingModeID = SheetFeederOperatingModeType["id"];

/* ================================================================== */
/* Failures (degraded operation)                                       */
/* ================================================================== */

export const SheetFeeder_FailureIdentity = {
  FeedingRollerSlippage:     { id: "F-001", name: "Feeding Roller Slippage" },
  DoubleSheetFeeding:        { id: "F-002", name: "Double Sheet Feeding" },
  InsufficientVacuumGrip:    { id: "F-003", name: "Insufficient Vacuum Grip" },
  FeedDriveMotorOverheating: { id: "F-004", name: "Feed Drive Motor Overheating" },
  SheetDetectionFailure:     { id: "F-005", name: "Sheet Detection Failure" },
} as const;

export type FailureType = IdentityOf<typeof SheetFeeder_FailureIdentity>;
export type FailureID = FailureType["id"];

/* ================================================================== */
/* Breakdowns (severe / sudden faults)                                 */
/* ================================================================== */

export const SheetFeeder_BreakdownIdentity = {
  VacuumSystemLeakage: { id: "F-006", name: "Vacuum System Leakage" },
  GuideRailLoosening:  { id: "F-007", name: "Guide Rail Loosening" },
} as const;

export type BreakdownType = IdentityOf<typeof SheetFeeder_BreakdownIdentity>;
export type BreakdownID = BreakdownType["id"];

/* ================================================================== */
/* Corrective maintenance                                              */
/* ================================================================== */

export const SheetFeeder_CorrectiveMaintenanceIdentity = {
  FeedingRollerInspection:  { id: "CM-001", name: "Feeding Roller Inspection and Cleaning" },
  SheetSeparatorAdjustment: { id: "CM-002", name: "Sheet Separator Adjustment" },
  SuctionCupInspection:     { id: "CM-003", name: "Suction Cup Inspection and Replacement" },
  FeedMotorInspection:      { id: "CM-004", name: "Feed Motor and Cooling System Inspection" },
  SheetSensorInspection:    { id: "CM-005", name: "Sheet Detection Sensor Inspection" },
  VacuumHoseLeakInspection: { id: "CM-006", name: "Vacuum System Hoses and Connections Leak Inspection" },
  GuideRailAlignmentRepair: { id: "CM-007", name: "Guide Rail Fastening and Alignment Adjustment" },
} as const;

export type CorrectiveMaintenanceType = IdentityOf<typeof SheetFeeder_CorrectiveMaintenanceIdentity>;
export type CorrectiveMaintenanceID = CorrectiveMaintenanceType["id"];

/* Explicit links by ID (no more matching by list position) */
export const FAULT_TO_CORRECTIVE: Record<FailureID | BreakdownID, CorrectiveMaintenanceID> = {
  "F-001": "CM-001",
  "F-002": "CM-002",
  "F-003": "CM-003",
  "F-004": "CM-004",
  "F-005": "CM-005",
  "F-006": "CM-006",
  "F-007": "CM-007",
};

export const CORRECTIVE_TO_FAULT: Record<CorrectiveMaintenanceID, FailureID | BreakdownID> = {
  "CM-001": "F-001",
  "CM-002": "F-002",
  "CM-003": "F-003",
  "CM-004": "F-004",
  "CM-005": "F-005",
  "CM-006": "F-006",
  "CM-007": "F-007",
};

/* ================================================================== */
/* Preventive maintenance                                              */
/* ================================================================== */

export const SheetFeeder_PreventiveMaintenanceIdentity = {
  LoadingTableInspection:   { id: "PM-001", name: "Loading Table Inspection" },
  SheetLifterInspection:    { id: "PM-002", name: "Sheet Lifter Movement Inspection" },
  SuctionCupInspection:     { id: "PM-003", name: "Suction Cup Inspection" },
  VacuumSystemInspection:   { id: "PM-004", name: "Vacuum System Inspection" },
  SheetSeparatorAdjustment: { id: "PM-005", name: "Sheet Separator Inspection and Adjustment" },
} as const;

export type PreventiveMaintenanceType = IdentityOf<typeof SheetFeeder_PreventiveMaintenanceIdentity>;
export type PreventiveMaintenanceID = PreventiveMaintenanceType["id"];

// How often each preventive task is done, in days (7 = weekly, 30 = monthly)
export const SheetFeeder_PM_FREQUENCY: Record<PreventiveMaintenanceID, number> = {
  "PM-001": 30, // Monthly
  "PM-002": 7,  // Weekly
  "PM-003": 7,  // Weekly
  "PM-004": 30, // Monthly
  "PM-005": 7,  // Weekly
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
  machine: {"id": "M-1", "name": "Sheet Feeding System", "category": "Forming", "type": "Feeding Equipment", "task": "يقوم بفصل ألواح الصفيح عن بعضها وتغذيتها تلقائيًا إلى خط الإنتاج بشكل منتظم ومحاذاة صحيحة."},
  components: [
    {"id": "CD-1", "categoryId": "CC-1", "name": "Sheet Loading Table", "description": "طاولة تحميل ورص ألواح الصفيح"},
    {"id": "CD-2", "categoryId": "CC-1", "name": "Sheet Lifter", "description": "رافع ألواح الصفيح"},
    {"id": "CD-3", "categoryId": "CC-8", "name": "Suction Cups", "description": "أكواب الشفط لفصل وسحب الألواح"},
    {"id": "CD-4", "categoryId": "CC-8", "name": "Vacuum System", "description": "نظام التفريغ الهوائي"},
    {"id": "CD-5", "categoryId": "CC-1", "name": "Sheet Separator", "description": "فاصل الألواح لمنع سحب أكثر من لوح"},
    {"id": "CD-6", "categoryId": "CC-1", "name": "Feeding Rollers", "description": "بكرات تغذية الألواح"},
    {"id": "CD-7", "categoryId": "CC-1", "name": "Guide Rails", "description": "قضبان توجيه الألواح"},
    {"id": "CD-8", "categoryId": "CC-1", "name": "Alignment System", "description": "نظام ضبط ومحاذاة الألواح"},
    {"id": "CD-9", "categoryId": "CC-2", "name": "Feed Drive Motor", "description": "محرك حركة التغذية"},
    {"id": "CD-10", "categoryId": "CC-6", "name": "Sensors", "description": "حساسات اكتشاف ومراقبة الألواح"},
    {"id": "CD-11", "categoryId": "CC-5", "name": "Control Panel", "description": "لوحة التحكم"},
  ],
  failureModes: [
    {"id": "F-001", "componentId": "Feeding Rollers", "rootCause": "تآكل سطح بكرات التغذية", "kind": "Degradation", "failureMode": "Feeding Roller Slippage", "effect": "انزلاق لوح الصاج أثناء التغذية، مما يؤدي إلى عدم انتظام سرعة أو مسافة التغذية", "corrective": {"id": "CM-001", "activity": "فحص سطح بكرات التغذية وتنظيفها، واستبدال البكرات المتآكلة"}},
    {"id": "F-002", "componentId": "Sheet Separator", "rootCause": "الضبط غير الصحيح لفاصل الألواح", "kind": "Degradation", "failureMode": "Double Sheet Feeding", "effect": "سحب لوحين صاج معًا بدلًا من لوح واحد، مما قد يؤدي إلى توقف الماكينة", "corrective": {"id": "CM-002", "activity": "ضبط موضع فاصل الألواح والتأكد من المسافة المناسبة لفصل لوح واحد"}},
    {"id": "F-003", "componentId": "Suction Cups", "rootCause": "تآكل أو تلف أكواب الشفط", "kind": "Degradation", "failureMode": "Insufficient Vacuum Grip", "effect": "عدم قدرة أكواب الشفط على تثبيت ورفع لوح الصاج بشكل صحيح", "corrective": {"id": "CM-003", "activity": "فحص أكواب الشفط والتأكد من عدم وجود تشققات أو تسريب، واستبدال التالف منها"}},
    {"id": "F-004", "componentId": "Feed Drive Motor", "rootCause": "ارتفاع درجة حرارة المحرك", "kind": "Degradation", "failureMode": "Feed Drive Motor Overheating", "effect": "انخفاض كفاءة حركة التغذية أو توقف المحرك نتيجة ارتفاع درجة حرارته", "corrective": {"id": "CM-004", "activity": "فحص المحرك ونظام التبريد وقياس درجة حرارته، وتنظيف فتحات التهوية"}},
    {"id": "F-005", "componentId": "Sensors", "rootCause": "عدم محاذاة الحساس أو تراكم الأوساخ عليه", "kind": "Degradation", "failureMode": "Sheet Detection Failure", "effect": "فشل اكتشاف وجود لوح الصاج أو تحديد موضعه، مما يؤدي إلى تغذية غير منتظمة أو توقف النظام", "corrective": {"id": "CM-005", "activity": "تنظيف الحساسات وفحص تثبيتها ومحاذاتها، والتأكد من دقة اكتشاف الألواح"}},
    {"id": "F-006", "componentId": "Vacuum System", "rootCause": "تسريب الهواء من وصلات نظام التفريغ الهوائي", "kind": "Breakdown", "failureMode": "Vacuum System Leakage", "effect": "توقف عملية سحب ورفع ألواح الصاج نتيجة عدم قدرة النظام على توفير التفريغ الهوائي المطلوب", "corrective": {"id": "CM-006", "activity": "فحص وصلات وخراطيم نظام التفريغ الهوائي، واختبار التسريب وإحكام التوصيلات"}},
    {"id": "F-007", "componentId": "Guide Rails", "rootCause": "ارتخاء أو عدم تثبيت قضبان توجيه الألواح", "kind": "Breakdown", "failureMode": "Guide Rail Loosening", "effect": "انحراف ألواح الصاج عن مسار التغذية الصحيح، مما يؤدي إلى توقف الماكينة أو تغذية الألواح بشكل غير صحيح", "corrective": {"id": "CM-007", "activity": "فحص مسامير تثبيت قضبان التوجيه وإعادة ربطها وضبط محاذاتها"}},
  ],
  preventive: [
    {"id": "PM-001", "frequency": 30, "unit": "Day", "activity": "فحص طاولة التحميل والتأكد من سلامة سطحها وثباتها", "componentId": "CD-1"},
    {"id": "PM-002", "frequency": 15, "unit": "Day", "activity": "فحص حركة رافع الألواح والتأكد من عدم وجود عوائق أو مقاومة أثناء الرفع", "componentId": "CD-2"},
    {"id": "PM-003", "frequency": 15, "unit": "Day", "activity": "فحص أكواب الشفط والتأكد من سلامتها وعدم وجود تشققات أو تلف", "componentId": "CD-3"},
    {"id": "PM-004", "frequency": 30, "unit": "Day", "activity": "فحص نظام التفريغ الهوائي والتأكد من استقرار ضغط التفريغ وعدم وجود تسريب", "componentId": "CD-4"},
    {"id": "PM-005", "frequency": 15, "unit": "Day", "activity": "فحص وضبط فاصل الألواح للتأكد من فصل لوح واحد في كل دورة", "componentId": "CD-5"},
  ],
  io: [
    {"id": "MO-1", "specId": "MS-1", "notes": "لقياس إجمالي عدد ألواح الصاج التي قامت الماكينة بتغذيتها خلال فترة التشغيل."},
    {"id": "MO-2", "specId": "MS-15", "notes": "لقياس سرعة تغذية الألواح فعلياً، أي عدد الألواح التي يتم تمريرها في الساعة."},
    {"id": "MO-3", "specId": "MS-16", "notes": "لتحديد عدد ساعات تشغيل نظام التغذية فعلياً."},
    {"id": "MO-4", "specId": "MS-17", "notes": "لتحديد الوقت الذي تكون فيه الماكينة متوقفة عن التغذية رغم أنها متاحة للتشغيل، مثل انتظار وصول الصاج أو توقف الماكينة التالية."},
    {"id": "MO-5", "specId": "MS-13", "notes": "لقياس استهلاك الهواء المضغوط المستخدم في تشغيل الأجزاء الهوائية المسؤولة عن تحريك أو تثبيت ألواح الصاج، إذا كان النظام يعتمد عليها."},
    {"id": "MO-6", "specId": "MS-20", "notes": "لمراقبة ارتفاع درجة حرارة الموتور أو الأجزاء الميكانيكية المتحركة، مما قد يشير إلى حمل زائد أو مشكلة تشغيلية."},
    {"id": "MO-7", "specId": "MS-21", "notes": "لمراقبة اهتزاز أجزاء التغذية المتحركة، مثل المحركات والبكرات، واكتشاف عدم الاتزان أو التآكل."},
    {"id": "MO-8", "specId": "MS-22", "notes": "لمراقبة ضغط الهواء المستخدم في نظام التغذية الهوائي، والتأكد من أنه مناسب لتشغيل آليات الفصل والتحريك."},
    {"id": "MO-9", "specId": "MS-29", "notes": "لقياس الوقت اللازم لضبط نظام التغذية عند تغيير مقاس أو أبعاد ألواح الصاج."},
    {"id": "MO-11", "specId": "MS-42", "notes": "لقياس الطاقة الكهربائية الفعلية المستهلكة بواسطة نظام التغذية خلال فترة التشغيل."},
    {"id": "MO-12", "specId": "MS-45", "notes": "لمراقبة القدرة الكهربائية الفعلية التي يستهلكها الموتور أثناء تشغيل نظام التغذية."},
    {"id": "MO-13", "specId": "MS-47", "notes": "لمراقبة جهد التغذية الكهربائية والتأكد من استقراره أثناء تشغيل الماكينة."},
    {"id": "MO-14", "specId": "MS-48", "notes": "لمراقبة التيار المسحوب بواسطة الموتور، واكتشاف الزيادة غير الطبيعية التي قد تشير إلى حمل زائد."},
    {"id": "MO-15", "specId": "MS-60", "notes": "لقياس عدد مرات سحب لوحين من الصاج معاً بدلاً من سحب لوح واحد، وهي من أهم أخطاء نظام التغذية."},
    {"id": "MO-16", "specId": "MS-61", "notes": "لقياس عدد مرات حدوث انحشار للصاج أثناء سحبه أو تمريره داخل نظام التغذية."},
    {"id": "MO-17", "specId": "MS-62", "notes": "لقياس عدد مرات عدم محاذاة لوح الصاج بشكل صحيح قبل دخوله إلى الماكينة التالية."},
    {"id": "MO-18", "specId": "MS-63", "notes": "لمراقبة مستوى التفريغ المستخدم في شفاطات سحب ألواح الصاج، لضمان التقاط اللوح بشكل صحيح، إذا كان النظام يعتمد على Vacuum."},
    {"id": "MO-19", "specId": "MS-64", "notes": "لقياس الزمن اللازم لإتمام دورة تغذية لوح صاج واحد، من التقاطه حتى تسليمه للمرحلة التالية."},
    {"id": "MO-20", "specId": "MS-65", "notes": "لقياس عدد مرات فشل نظام التغذية في سحب لوح الصاج المطلوب، مما يؤدي إلى وصول الماكينة التالية دون لوح."},
  ],
};
