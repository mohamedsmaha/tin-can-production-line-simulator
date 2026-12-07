import type { MachineData } from "./Types.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";

/* ================================================================== */
/* The preventive-maintenance frequency and cadence, taken from the     */
/* Activity of every row of Preventive_Maintenance_Mode (the table on   */
/* DataBase-Machine) - and written into that table's Frequency column   */
/* by Core/DatabaseTables.ts, so the workbook and the run always show    */
/* the same number.                                                     */
/*                                                                      */
/* The frequency is not one fixed number for every activity: an         */
/* activity is classified by what it does, every class has an           */
/* engineering range in DAYS, and the row gets a whole number inside    */
/* its own range.                                                       */
/*                                                                      */
/* The draw is seeded (settings.randomSeed + the PM id), so the same    */
/* run always produces the same frequencies - nothing changes between   */
/* two runs of the same settings.                                       */
/*                                                                      */
/* A machine has several activities and every activity runs on ITS OWN  */
/* cycle: one event per activity, and the event carries its PM id.      */
/* ================================================================== */

export type PmCategory =
  | "lubrication"
  | "inspection"
  | "cleaning"
  | "filters"
  | "belts"
  | "adjustment"
  | "calibration"
  | "wear_parts"
  | "drives"
  | "utilities";

/** engineering range in days per class: how often that kind of work is really done */
export const PM_CATEGORY_RANGE: Record<PmCategory, [number, number]> = {
  lubrication: [15, 30], // grease, oil level: short
  inspection: [15, 30], // look / check / confirm
  cleaning: [15, 45], // lenses, spray heads, cooling surfaces
  filters: [30, 60], // filter elements, separators
  belts: [30, 60], // belts, chains, rollers, wear strips
  adjustment: [30, 60], // alignment, tension, gap setting
  calibration: [30, 90], // sensors, cameras, encoders, gauges
  wear_parts: [90, 180], // replacement of a worn part
  drives: [90, 180], // motors, gearboxes, bearings, pumps
  utilities: [180, 365], // fixed plant: electrics, gas, water, air, steam
};

/* the words that put an activity in a class - the first class that matches wins */
const KEYWORDS: [PmCategory, string[]][] = [
  ["lubrication", ["تشحيم", "زيت", "شحم", "تزييت"]],
  ["filters", ["فلتر", "مرشح", "فاصل", "مصفاة"]],
  ["belts", ["سير", "سيور", "بلي", "رولمان", "جنزير", "بكرة", "شريط"]],
  ["calibration", ["معايرة", "حساس", "كاميرا", "مشفر", "عدسة", "مقياس", "دقة قراء"]],
  ["adjustment", ["محاذاة", "ضبط", "شد", "فاصل الألواح", "خلوص"]],
  ["cleaning", ["تنظيف", "غسيل", "إزالة", "نظافة"]],
  ["wear_parts", ["استبدال", "تغيير", "تآكل", "خدوش", "اهتراء", "تلف"]],
  ["drives", ["موتور", "محرك", "جيربوكس", "كرسي تحميل", "مضخة", "مروحة", "عمود المرفق", "أسطوانة", "رأس الضغط"]],
  ["utilities", ["كهرب", "لوحة", "قاطع", "بارة", "مكثف", "غاز", "مياه", "تبريد", "ضغط", "بخار", "عداد الطاقة"]],
  ["inspection", ["فحص", "تأكد", "مراجعة", "اختبار", "قياس"]],
];

export const PmCategoryOf = (activity: string): PmCategory => {
  const text = String(activity ?? "");
  for (const [cat, words] of KEYWORDS) if (words.some((w) => text.includes(w))) return cat;
  return "inspection"; // a PM row without a recognisable action is treated as an inspection
};

/** a small seeded generator: same seed + same id -> same number, always */
const draw01 = (seed: number, key: string) => {
  let h = (seed >>> 0) ^ 0x9e3779b9;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** the Frequency (in DAYS) of one PM activity: a whole number inside the range of its own class */
export function PmFrequencyDays(pmId: string, activity: string, seed: number): number {
  const [lo, hi] = PM_CATEGORY_RANGE[PmCategoryOf(activity)];
  return lo + Math.floor(draw01(seed, pmId) * (hi - lo + 1));
}

export type PmCadence = { pmId: string; days: number; hours: number; category: PmCategory };

/** machine name -> every preventive activity of that machine with its frequency and interval */
export function PreventiveCadences(machines: { name: string }[], seed: number, data: MachineData[] = MACHINE_DATA): Record<string, PmCadence[]> {
  const out: Record<string, PmCadence[]> = {};
  machines.forEach((m, k) => {
    const d = data[k];
    if (!d) return;
    const list: PmCadence[] = [];
    for (const p of d.preventive ?? []) {
      const days = PmFrequencyDays(p.id, String(p.activity ?? p.id), seed);
      list.push({ pmId: p.id, days, hours: days * 24, category: PmCategoryOf(String(p.activity ?? p.id)) });
    }
    if (list.length) out[m.name] = list;
  });
  return out;
}
