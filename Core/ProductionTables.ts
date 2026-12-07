import type { AnyMachine, FullReport } from "./Types.ts";
import { BuildDatabaseTables } from "./DatabaseTables.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";

/* ================================================================== */
/* Production tables of the sheet "DataBase - Production Daily", built  */
/* from the simulator output (the report + the scenario timeline), in   */
/* the user's design (6:53am):                                          */
/*   Production_Day, Production_Shifts, Hours, Unit_Step,               */
/*   Production_Operating_Modes, Production_Operational_IO,             */
/*   Production_Corrective_Maintenance,                                 */
/*   Production_Preventive_Maintenance                                  */
/* (Buffer_Log is the 9th and is built in BufferTables.ts)              */
/* The day / shift / hour of a row is no longer repeated in every table: */
/* one Unit_Step row per day per hour carries them, and every production */
/* table points at it with its Uni Step ID / Unite Step ID (his two      */
/* spellings are kept exactly as he wrote them).                        */
/* Times are Cairo local time.                                          */
/* Rows are produced one by one (generators): the full month is about   */
/* 584 thousand Operational_IO rows and is never held in memory at once. */
/* ================================================================== */

export type Cell = string | number | null | { f: string; v: string };
export type TimelineEvent = { startMinute: number; endMinute: number; machine: string; kind: string; scenarioId: string };

export const normName = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim().replace("maintenace", "maintenance");

export type ProdTable = {
  name: string; // Excel table name
  /** every column this builder fills, in the order of the rows it yields (matched to the template's table columns by header name) */
  columns: string[];
  /** data cell style of a column (by normalised header name): a style id, or "@text" / "@datetime" (resolved from the template's own styles) */
  defaultStyle: Record<string, string>;
  /** replaces the template's data style of a column (by normalised header name) */
  styleOverride?: Record<string, string>;
  /** columns that may be left out when the template does not have them and has no free column to append them (a note is written instead of failing) */
  optional?: string[];
  /** never add a missing column to the template's table: write only the columns the template already has */
  noAppend?: boolean;
  /** only these columns (normalised header names) are written, the others of the template table stay empty */
  fill?: string[];
  count: number;
  rows: () => Generator<Cell[]>;
};

export type ProductionBuild = {
  tables: ProdTable[];
  stats: { days: number; periods: number; operatingModes: number; operationalIO: number; corrective: number; preventive: number; failures: number; skippedNoMO: number; parameterLinked: number; parameterMissing: number; unitSteps: number };
  /** the maintenance jobs of the run, with their real start and end: the cost tables on DataBase-Bills are built from these */
  cost: { corrective: { id: string; mode: string; start: number; end: number }[]; preventive: { id: string; mode: string; start: number; end: number }[] };
  issues: string[];
};

const TZ = "Africa/Cairo";
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
const offsetCache = new Map<number, number>();
/** Cairo offset from UTC in ms at this instant (cached per hour) */
function offsetMs(ms: number): number {
  const key = Math.floor(ms / 3_600_000);
  let o = offsetCache.get(key);
  if (o === undefined) {
    const p: Record<string, number> = {};
    for (const x of fmt.formatToParts(new Date(ms))) if (x.type !== "literal") p[x.type] = Number(x.value);
    o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
    offsetCache.set(key, o);
  }
  return o;
}
const DAY = 86_400_000;
const local = (ms: number) => ms + offsetMs(ms);
export const serial = (ms: number) => Number((Math.round(local(ms) / 1000) / 86400 + 25569).toFixed(9));
export const dayKey = (ms: number) => Math.floor(local(ms) / DAY);
export const hourOf = (ms: number) => Math.floor((((local(ms) % DAY) + DAY) % DAY) / 3_600_000);
export const hid = (h: number) => `H-${String(h).padStart(2, "0")}`;

/** the three shifts of Production_Shifts: SH-001 06:00, SH-002 14:00, SH-003 22:00 (00:00 belongs to SH-003) */
export const SHIFTS = [
  { id: "SH-001", name: "Shift 1", startHour: 6 },
  { id: "SH-002", name: "Shift 2", startHour: 14 },
  { id: "SH-003", name: "Shift 3", startHour: 22 },
];
export const shiftOf = (h: number) => (h >= 6 && h < 14 ? "SH-001" : h >= 14 && h < 22 ? "SH-002" : "SH-003");
const pad = (p: string, n: number, w: number) => `${p}-${String(n).padStart(w, "0")}`;
const r4 = (v: number) => (Number.isFinite(v) ? Number(v.toFixed(4)) : 0);

/** placeholder: the writer replaces it with the calculated-column formula found in the template's table definition */
export const SHIFT_FORMULA = "@SHIFT@";

export type UnitStep = { id: string; day: string; shift: string; hour: string; start: number; end: number };
export type UnitSteps = { list: UnitStep[]; days: { key: number; id: string }[]; idOf: (ms: number) => string };

/**
 * Unit_Step: one row per PERIOD of the run (the period number is the ID). A period is an event, not an hour:
 * the grid is cut at event boundaries, so a period runs 1 to 77 minutes. The row carries the period's own Start
 * and End, and Day ID / Shift ID / Hour ID are the day, the shift and the hour the period STARTS in, so the usual
 * filtering still works. The production tables and the buffer log all point here, so the day, the shift and the
 * hour of a row are written once instead of in every table.
 * A time that is not a period start (a maintenance instant between two periods) uses the period that contains it;
 * a time after the last period (an event just after the end of the run) uses the last row.
 */
export function BuildUnitSteps(report: FullReport): UnitSteps {
  const keys = Object.keys(report).map(Number).sort((a, b) => a - b);
  const days: { key: number; id: string }[] = [];
  const dayIndex = new Map<number, number>();
  const startsMs = keys.map((k) => new Date(report[k].start).getTime());
  for (const k of keys) {
    const dk = dayKey(new Date(report[k].start).getTime());
    if (!dayIndex.has(dk)) { dayIndex.set(dk, days.length); days.push({ key: dk, id: pad("PD", days.length + 1, 3) }); }
  }
  const last = Math.max(0, days.length - 1);
  const list: UnitStep[] = keys.map((k, i) => {
    const s = startsMs[i];
    const h = hourOf(s);
    const di = dayIndex.get(dayKey(s));
    return {
      id: pad("US", i + 1, 5), day: days[di === undefined ? last : di].id, shift: shiftOf(h), hour: hid(h),
      start: serial(s), end: serial(new Date(report[k].End).getTime()),
    };
  });
  const idOf = (ms: number) => {
    if (!list.length) return pad("US", 1, 5);
    // the last period whose start is <= the instant (the period that contains it)
    let lo = 0, hi = startsMs.length - 1, best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (startsMs[mid] <= ms) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return list[best].id;
  };
  return { list, days, idOf };
}

export function BuildProductionTables(report: FullReport, timeline: TimelineEvent[], simStart: Date, machines: AnyMachine[]): ProductionBuild {
  const issues: string[] = [];
  const db = BuildDatabaseTables(machines).tables;
  const get = (n: string) => db.find((t) => t.name === n)!.rows;

  // the two operating modes of the line (Operating_Mode: On / Off)
  const modeRows = get("Operating_Mode");
  const onId = String(modeRows.find((r) => r[1] === "On")![0]), offId = String(modeRows.find((r) => r[1] === "Off")![0]);
  // the measurement (MO id) -> its row in Machine_IO_Specifications: Machine_Operational_IO carries the link
  const specOfMo = new Map<string, string>();
  for (const r of get("Machine_Operational_IO")) specOfMo.set(String(r[0]), String(r[1] ?? ""));
  const specIds = new Set<string>(get("Machine_IO_Specifications").map((r) => String(r[0])));
  // the workbook id of every machine of the line (M-1 ... M-35), by the engine's own machine name
  const machineId = new Map<string, string>();
  machines.forEach((m, k) => machineId.set(m.name, MACHINE_DATA[k]?.machine.id ?? ""));
  const stopOn = new Map<string, { stop: string; on: string; mo: Map<string, string> }>();
  machines.forEach((m) => {
    stopOn.set(m.name, { stop: offId, on: onId, mo: new Map<string, string>((m as any).measurements.map((x: any) => [x.name, x.id])) });
  });

  const keys = Object.keys(report).map(Number).sort((a, b) => a - b);
  const msOf = (d: Date | string) => new Date(d).getTime();

  // days / shifts / hours / unit steps of the run
  const steps = BuildUnitSteps(report);
  const dayList = steps.days;

  // operating modes: one row per (machine, period)
  type Pom = { id: string; opm: string; start: number; state: string; machine: string; data: Record<string, number> };
  const poms: Pom[] = [];
  for (const k of keys) {
    const p = report[k]; const s = msOf(p.start);
    for (const [machine, md] of Object.entries(p.Data)) {
      const so = stopOn.get(machine);
      if (!so) continue;
      const on = md.Mode === "Normal" || md.Mode === "Failure"; // a degradation keeps the machine running; the other states are stops
      poms.push({ id: pad("POM", poms.length + 1, 5), opm: on ? so.on : so.stop, start: s, state: String(md.Mode), machine, data: md.Data });
    }
  }
  // IO rows: every measurement the machine reports that has an MO id (its Machine_Operational_IO row)
  let ioCount = 0, skipped = 0;
  for (const m of poms) { const so = stopOn.get(m.machine)!; for (const name of Object.keys(m.data)) { if (so.mo.get(name)) ioCount++; else skipped++; } }
  let paramLinked = 0;
  const paramMissing = new Map<string, string>(); // "machine / measurement" -> reason
  for (const m of poms) {
    const so = stopOn.get(m.machine)!;
    for (const name of Object.keys(m.data)) {
      const mo = so.mo.get(name);
      if (!mo) continue;
      const spec = specOfMo.get(mo);
      if (spec && specIds.has(spec)) paramLinked++;
      else paramMissing.set(`${m.machine} / ${name}`, `${mo} ${spec ? `points at ${spec} which is not in Machine_IO_Specifications` : "has no Spec ID in Machine_Operational_IO"}`);
    }
  }
  if (paramMissing.size) for (const [k, why] of paramMissing) issues.push(`Operational_IO: Machine Operational ID missing for ${k} (${why})`);

  // corrective / preventive maintenance from the scenario timeline
  const cmFailure = new Map<string, string>(get("Corrective_Maintenance_Mode").map((r) => [String(r[0]), String(r[2])]));
  const ev = [...timeline].sort((a, b) => a.startMinute - b.startMinute);
  const faultEvents = ev.filter((e) => e.kind === "failure" || e.kind === "breakdown");
  type Mt = { id: string; mode: string; t1: number; t2: number; t3: number };
  const cms: Mt[] = [];
  for (const e of ev.filter((x) => x.kind === "corrective")) {
    // the fault this maintenance follows: the last failure / breakdown of the same machine that ended when the maintenance started
    const f = [...faultEvents].reverse().find((x) => x.machine === e.machine && x.startMinute <= e.startMinute && x.endMinute <= e.startMinute + 1);
    const fm = f?.scenarioId ?? cmFailure.get(e.scenarioId) ?? "";
    if (!f) issues.push(`corrective ${e.scenarioId} (${e.machine}): no failure / breakdown found before it, Failure Time = maintenance start`);
    const failMs = simStart.getTime() + (f ? f.startMinute : e.startMinute) * 60_000;
    cms.push({ id: pad("PF", cms.length + 1, 3), mode: fm, t1: failMs, t2: simStart.getTime() + e.startMinute * 60_000, t3: simStart.getTime() + e.endMinute * 60_000 });
  }
  const pms: Mt[] = [];
  for (const e of ev.filter((x) => x.kind === "preventive")) {
    const s = simStart.getTime() + e.startMinute * 60_000;
    pms.push({ id: pad("PP", pms.length + 1, 3), mode: e.scenarioId, t1: s, t2: simStart.getTime() + e.endMinute * 60_000, t3: 0 });
  }

  // Failure_Log: one row for every failure (a degradation) of the run - the failure mode it came from and the
  // Unit_Step row (the period / event) it happened in. A breakdown is not repeated here: it already has its own
  // row in Production_Corrective_Maintenance.
  const faults = ev.filter((x) => x.kind === "failure");

  const dt: Record<string, string> = { "failure time": "@datetime", "maintenance start time": "@datetime", "maintenance end time": "@datetime", start: "@datetime", end: "@datetime" };
  const tables: ProdTable[] = [
    {
      name: "Production_Day", columns: ["ID", "Day", "Status"], defaultStyle: {}, count: dayList.length,
      *rows() { for (const d of dayList) yield [d.id, d.key + 25569, "Closed"]; },
    },
    {
      name: "Production_Shifts", columns: ["ID", "Name", "Start"], defaultStyle: {}, count: SHIFTS.length,
      *rows() { for (const s of SHIFTS) yield [s.id, s.name, Number((s.startHour / 24).toFixed(9))]; },
    },
    {
      name: "Hours", columns: ["ID", "Hour"], defaultStyle: {}, count: 24,
      *rows() { for (let h = 0; h < 24; h++) yield [hid(h), h]; },
    },
    {
      name: "Unit_Step", columns: ["ID", "Day ID", "Shift ID", "Hour ID", "Start", "End"], defaultStyle: {}, styleOverride: dt, count: steps.list.length,
      *rows() { for (const u of steps.list) yield [u.id, u.day, u.shift, u.hour, u.start, u.end]; },
    },
    {
      name: "Production_Operating_Modes", columns: ["ID", "Uni Step ID", "Machine ID", "Status", "Operating Mode ID"], defaultStyle: {}, count: poms.length,
      *rows() { for (const m of poms) yield [m.id, steps.idOf(m.start), machineId.get(m.machine) ?? "", m.state, m.opm]; },
    },
    {
      name: "Production_Operational_IO", columns: ["ID", "Unite Step ID", "Machine Operational ID", "Actual Value"], defaultStyle: {}, count: ioCount,
      *rows() {
        let n = 0;
        for (const m of poms) {
          const so = stopOn.get(m.machine)!;
          const us = steps.idOf(m.start);
          for (const [name, value] of Object.entries(m.data)) {
            const mo = so.mo.get(name);
            if (!mo) continue;
            yield [pad("PLD", ++n, 6), us, mo, r4(value)];
          }
        }
      },
    },
    {
      name: "Production_Corrective_Maintenance", columns: ["ID", "Unite Step ID", "Failure Mode ID", "Failure Time", "Maintenace Start Time", "Maintenace End Time"], defaultStyle: {}, styleOverride: dt, count: cms.length,
      *rows() { for (const c of cms) yield [c.id, steps.idOf(c.t1), c.mode, serial(c.t1), serial(c.t2), serial(c.t3)]; },
    },
    {
      name: "Production_Preventive_Maintenance", columns: ["ID", "Unite Step ID", "Preventive Maintenace Mode ID", "Start", "End"], defaultStyle: {}, styleOverride: dt, count: pms.length,
      // Start / End: the same two instants the corrective table writes (simStart + the event's own minutes, as an
      // Excel date serial), so both maintenance tables read on the same time base (user, 5:31pm)
      *rows() { for (const c of pms) yield [c.id, steps.idOf(c.t1), c.mode, serial(c.t1), serial(c.t2)]; },
    },
    {
      name: "Failure_Log", columns: ["ID", "Failure Mode ID", "Unit Step ID"], defaultStyle: {}, count: faults.length,
      *rows() { let n = 0; for (const f of faults) yield [pad("FL", ++n, 3), f.scenarioId, steps.idOf(simStart.getTime() + f.startMinute * 60_000)]; },
    },
  ];
  return {
    tables,
    cost: {
      corrective: cms.map((c) => ({ id: c.id, mode: c.mode, start: c.t2, end: c.t3 })),
      preventive: pms.map((p) => ({ id: p.id, mode: p.mode, start: p.t1, end: p.t2 })),
    },
    stats: { days: dayList.length, periods: keys.length, operatingModes: poms.length, operationalIO: ioCount, corrective: cms.length, preventive: pms.length, failures: faults.length, skippedNoMO: skipped, parameterLinked: paramLinked, parameterMissing: paramMissing.size, unitSteps: steps.list.length },
    issues,
  };
}
