/* Schema test: the two databases exactly as the user designed them (6:53am), and their links.
 * Run:  node tests/schema_test.ts
 *
 * Checks, from the builders themselves (no workbook):
 *   1) the tables of each sheet, in his order
 *   2) the columns of every table, in his order and with his spellings
 *   3) the tables that are no longer in his design are gone
 *   4) every foreign key: each value in a child column is an ID of the parent table
 *   5) the untouched tables (KPI, KPI_Parts, KPI_Parameters) still point at the new parents */
import { RunLine, MACHINES, BUFFERS, CONFIG } from "../main.ts";
import { BuildDatabaseTables } from "../Core/DatabaseTables.ts";
import { BuildProductionTables } from "../Core/ProductionTables.ts";
import { BuildBufferMaster, BuildBufferLog, BUFFER_MASTER_SHEET, BUFFER_LOG_SHEET } from "../Core/BufferTables.ts";
import { BuildKpiTables } from "../Core/KpiTables.ts";
import type { TimelineEvent } from "../Core/ProductionTables.ts";
import { DESIGN, MACHINE_SHEET, PROD_SHEET } from "./design.ts";

let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);

const report = RunLine({}, BUFFERS, 3);
const timeline: TimelineEvent[] = [
  { startMinute: 60, endMinute: 120, machine: "CuppingPressData", kind: "failure", scenarioId: "F-013" },
  { startMinute: 130, endMinute: 150, machine: "CuppingPressData", kind: "corrective", scenarioId: "CM-019" },
  { startMinute: 200, endMinute: 240, machine: "BodyMakerData", kind: "preventive", scenarioId: "PM-020" },
];
const db = BuildDatabaseTables(MACHINES).tables;
const prod = BuildProductionTables(report, timeline, CONFIG.start, MACHINES).tables;
const master = BuildBufferMaster(BUFFERS, MACHINES).tables;
const log = BuildBufferLog(report, BUFFERS).tables;
const kpi = BuildKpiTables(MACHINES).tables;

const bySheet: Record<string, { name: string; columns: string[]; rows: (string | number | boolean | null)[][] }[]> = {
  [MACHINE_SHEET]: [...db, ...master],
  [PROD_SHEET]: [...prod, ...log],
};
// the builders emit rows lazily for the production tables: materialise them once for the FK checks
const rowsOf = (t: any): (string | number | boolean | null)[][] => {
  if (Array.isArray(t.rows)) return t.rows;
  const out: (string | number | boolean | null)[][] = [];
  for (const r of t.rows()) out.push(r as (string | number | boolean | null)[]);
  return out;
};

say(`machines ${MACHINES.length}, buffers ${BUFFERS.length}, periods ${Object.keys(report).length}`);

/* ---- 1 + 2) tables and columns ---- */
for (const sheet of [MACHINE_SHEET, PROD_SHEET]) {
  const got = bySheet[sheet];
  const want = DESIGN[sheet];
  check(`${sheet}: the tables, in his order`, got.map((t) => t.name).join(",") === want.map(([n]) => n).join(","),
    got.map((t) => t.name).join(", "));
  for (const [name, cols] of want) {
    const t = got.find((x) => x.name === name);
    check(`${name}: his columns, in his order`, !!t && t.columns.join("|") === cols.join("|"), t ? t.columns.join(" | ") : "the table is missing");
  }
}

/* ---- 3) what is no longer in his design is gone ---- */
const allNames = [...db, ...prod, ...master, ...log, ...kpi].map((t) => t.name);
for (const gone of ["Operating_Mode_Values", "Buffer_Machines", "Machine_Logic_KPI", "Logic_KPI", "Machine_KPI"]) {
  check(`${gone} is gone`, !allNames.includes(gone), allNames.includes(gone) ? "still built" : "not built");
}

/* ---- 4) every foreign key resolves ---- */
const ids = (t: { name: string; columns: string[]; rows: any }) => new Set(rowsOf(t).map((r) => String(r[0])));
const col = (t: { columns: string[] }, name: string) => t.columns.indexOf(name);
const find = (name: string) => [...db, ...prod, ...master, ...log, ...kpi].find((t) => t.name === name)!;
const FKS: [string, string, string][] = [
  ["Components", "Machine ID", "Machine"],
  ["Components", "Component Category ID", "Component_Category"],
  ["Machine_Operational_IO", "Spec ID", "Machine_IO_Specifications"],
  ["Machine_Operational_IO", "Machine ID", "Machine"],
  ["Failure_Modes", "Component ID", "Components"],
  ["Corrective_Maintenance_Mode", "Failure Mode ID", "Failure_Modes"],
  ["Preventive_Maintenance_Mode", "Component ID", "Components"],
  ["Spare_Parts_Corrective_Maintenance", "Corrective Maintenance ID", "Corrective_Maintenance_Mode"],
  ["Spare_Parts_Corrective_Maintenance", "Spare Part ID", "Spare_Parts"],
  ["Spare_Parts_Preventive_Maintenance", "Preventive Maintenance ID", "Preventive_Maintenance_Mode"],
  ["Spare_Parts_Preventive_Maintenance", "Spare Part ID", "Spare_Parts"],
  ["Unit_Step", "Day ID", "Production_Day"],
  ["Unit_Step", "Shift ID", "Production_Shifts"],
  ["Unit_Step", "Hour ID", "Hours"],
  ["Production_Operating_Modes", "Uni Step ID", "Unit_Step"],
  ["Production_Operating_Modes", "Machine ID", "Machine"],
  ["Production_Operating_Modes", "Operating Mode ID", "Operating_Mode"],
  ["Production_Operational_IO", "Unite Step ID", "Unit_Step"],
  ["Production_Operational_IO", "Machine Operational ID", "Machine_Operational_IO"],
  ["Production_Corrective_Maintenance", "Unite Step ID", "Unit_Step"],
  ["Production_Corrective_Maintenance", "Failure Mode ID", "Failure_Modes"],
  ["Production_Preventive_Maintenance", "Unite Step ID", "Unit_Step"],
  ["Production_Preventive_Maintenance", "Preventive Maintenace Mode ID", "Preventive_Maintenance_Mode"],
  ["Failure_Log", "Failure Mode ID", "Failure_Modes"],
  ["Failure_Log", "Unit Step ID", "Unit_Step"],
  ["Buffer_Log", "Buffer ID", "Buffer_Master"],
  ["Buffer_Log", "Unite Step ID", "Unit_Step"],
  ["KPI_Parameters", "Machine Operational ID", "Machine_Operational_IO"],
];
for (const [child, fk, parent] of FKS) {
  const c = find(child), p = find(parent);
  const i = col(c, fk);
  const parentIds = ids(p);
  const rows = rowsOf(c);
  let bad = 0, empty = 0;
  const example: string[] = [];
  for (const r of rows) {
    const v = r[i];
    if (v === null || v === undefined || v === "") { empty++; continue; }
    if (!parentIds.has(String(v))) { bad++; if (example.length < 3) example.push(String(v)); }
  }
  check(`${child}.${fk} -> ${parent}.ID`, i >= 0 && bad === 0,
    `${rows.length} rows, ${bad} broken${example.length ? ` (e.g. ${example.join(", ")})` : ""}, ${empty} empty`);
}

/* ---- 5) the values themselves: a few spot checks a reader would make ---- */
{
  const machine = find("Machine"), comp = find("Components"), io = find("Machine_Operational_IO");
  const c = rowsOf(comp), o = rowsOf(io);
  check("every component row names its own machine", c.every((r) => String(r[col(comp, "Machine ID")]) !== ""), `${c.length} components`);
  check("Machine_Operational_IO carries Max / Min / Rated as numbers", o.length > 0 && o.every((r) => typeof r[col(io, "Max")] === "number" && typeof r[col(io, "Min")] === "number" && typeof r[col(io, "Rated")] === "number"),
    `e.g. ${o[0] ? `${o[0][col(io, "Min")]} / ${o[0][col(io, "Rated")]} / ${o[0][col(io, "Max")]}` : "no rows"}`);
  check("Machine_Operational_IO keeps Notes last and it is free text", io.columns[io.columns.length - 1] === "Notes", io.columns.join(", "));
  const master = find("Buffer_Master"), m = rowsOf(master);
  const machineNames = new Set(rowsOf(machine).map((r) => String(r[1])));
  check("Buffer_Master names the machines the way the Machine table does",
    m.every((r) => machineNames.has(String(r[col(master, "UpStream Machine Name")])) && machineNames.has(String(r[col(master, "DownStream Machine Name")]))),
    `e.g. ${m[0][col(master, "UpStream Machine Name")]} -> ${m[0][col(master, "DownStream Machine Name")]}`);
  const hours = rowsOf(find("Hours")), shifts = rowsOf(find("Production_Shifts"));
  check("Hours has 24 rows and Production_Shifts 3", hours.length === 24 && shifts.length === 3, `${hours.length} hours, ${shifts.length} shifts`);
  const us = rowsOf(find("Unit_Step"));
  const periods = Object.keys(report).map(Number).sort((a, b) => a - b);
  const usStart = col(find("Unit_Step"), "Start"), usEnd = col(find("Unit_Step"), "End");
  const usMinutes = (r: (string | number | boolean | null)[]) => (Number(r[usEnd]) - Number(r[usStart])) * 1440;
  const runMinutes = periods.reduce((s, k) => s + (new Date(report[k].End).getTime() - new Date(report[k].start).getTime()) / 60_000, 0);
  check("Unit_Step has one row per period", us.length === periods.length, `${us.length} rows for ${periods.length} periods`);
  check("Unit_Step rows are the periods' own spans, back to back",
    us.every((r, i) => (i === 0 || Math.abs(Number(r[usStart]) - Number(us[i - 1][usEnd])) < 1e-6) && usMinutes(r) > 0) &&
      Math.abs(us.reduce((s, r) => s + usMinutes(r), 0) - runMinutes) < 1e-3,
    `${us.length} rows, ${us.reduce((s, r) => s + usMinutes(r), 0).toFixed(0)} min = the run's ${runMinutes.toFixed(0)} min`);
  const names = Object.keys(report[periods[0]].Data);
  const perMachine = names.map((n) => periods.filter((k) => report[k].Data[n] !== undefined)
    .reduce((s, k) => s + (new Date(report[k].End).getTime() - new Date(report[k].start).getTime()) / 60_000, 0));
  check("every machine's periods add up to the run length",
    perMachine.length > 0 && perMachine.every((v) => Math.abs(v - runMinutes) < 1e-6),
    `${perMachine.length} machines, ${perMachine[0]} min each = ${periods.length} x 120`);
  const pom = rowsOf(find("Production_Operating_Modes"));
  check("every operating mode row names its machine", pom.every((r) => String(r[col(find("Production_Operating_Modes"), "Machine ID")]) !== ""), `${pom.length} rows`);
  const bl = rowsOf(find("Buffer_Log"));
  check("Buffer_Log has its own ID and one row per buffer per period",
    new Set(bl.map((r) => String(r[0]))).size === bl.length && bl.length === BUFFERS.length * Object.keys(report).length,
    `${bl.length} rows = ${BUFFERS.length} x ${Object.keys(report).length}`);
}

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nSCHEMA TEST PASSED");
process.exit(failed ? 1 : 0);
