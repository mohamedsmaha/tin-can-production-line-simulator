import type { AnyMachine, MachineData, Scenario } from "./Types.ts";
import { ScenarioCategory } from "./Types.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";
import { SPECIFICATIONS } from "../Machines/Specifications.ts";
import { SPARE_PARTS, SPARE_PARTS_CORRECTIVE, SPARE_PARTS_PREVENTIVE } from "../Machines/SpareParts.ts";
import { COMPONENT_CATEGORIES } from "../Machines/ComponentCategories.ts";
import { PmFrequencyDays } from "./PreventiveFrequency.ts";

/* ================================================================== */
/* The database tables of the Excel file, built from ONE source:        */
/*   Machines/<n>/Names.ts       texts, components, failure details ...   */
/*   Machines/Specifications.ts I/O specifications (machine independent) */
/*   Machines/<n>/Names.ts + Scenarios.ts  ids, operating modes, ranges  */
/* Nothing here is typed by hand: change the source, run again.         */
/* ================================================================== */

export type DbTable = {
  name: string; // the Excel table name (as in the workbook)
  sheet: string; // the sheet that holds it
  columns: string[]; // header names, exactly as in the workbook
  rows: (string | number | null)[][];
};

const idNum = (id: string) => Number(id.replace(/\D/g, "")) || 0;
const byId = (a: (string | number | null)[], b: (string | number | null)[]) => idNum(String(a[0])) - idNum(String(b[0])) || String(a[0]).localeCompare(String(b[0]));

export type DbIssue = { table: string; id: string; issue: string };

/** the 12 tables of the machine sheet (Buffer_Master, the 13th, is built in BufferTables.ts) */
export function BuildDatabaseTables(machines: AnyMachine[], data: MachineData[] = MACHINE_DATA, seed: number = 0): { tables: DbTable[]; issues: DbIssue[] } {
  const issues: DbIssue[] = [];
  const issue = (table: string, id: string, text: string) => issues.push({ table, id, issue: text });
  if (machines.length !== data.length) issue("Machine", "-", `${machines.length} machines in the code but ${data.length} Names.ts files`);

  const T = (name: string, columns: string[]): DbTable => ({ name, sheet: "DataBase-Machine", columns, rows: [] });
  // the tables of the user's design, in his order (6:53am): Machine, Operating_Mode, Components, Component_Category,
  // Machine_IO_Specifications, Machine_Operational_IO, Failure_Modes, Corrective_Maintenance_Mode,
  // Preventive_Maintenance_Mode, Spare_Parts, Spare_Parts_Corrective_Maintenance, Spare_Parts_Preventive_Maintenance
  // (Buffer_Master is the 13th and is built in BufferTables.ts)
  const machine = T("Machine", ["ID", "Machine Name", "Category", "Machine Type", "Task"]);
  const operatingMode = T("Operating_Mode", ["ID", "Mode"]);
  const components = T("Components", ["ID", "Machine ID", "Component Category ID", "Name", "الوصف"]);
  const componentCategory = T("Component_Category", ["ID", "الوصف", "Category", "Responsible Department"]);
  const specs = T("Machine_IO_Specifications", ["ID", "Unit", "Frequency", "Name", "State", "Note", "Category", "Aggregation"]);
  const io = T("Machine_Operational_IO", ["ID", "Spec ID", "Machine ID", "Max", "Min", "Rated", "Notes"]);
  const failures = T("Failure_Modes", ["ID", "Component ID", "Root Cause", "Kind", "Failure Mode", "Failure Effect"]);
  const cm = T("Corrective_Maintenance_Mode", ["ID", "Activity", "Failure Mode ID"]);
  const pm = T("Preventive_Maintenance_Mode", ["ID", "Frequency", "Frequency Unit", "Activity", "Component ID"]);
  // the line has two operating modes for every machine: On and Off (no mode per machine)
  const MODE_ON = "OPM-1", MODE_OFF = "OPM-2";

  const seen = new Map<string, string>();
  const unique = (table: string, id: string) => {
    const key = `${table}:${id}`;
    if (seen.has(key)) issue(table, id, "duplicate ID");
    seen.set(key, id);
  };
  const specIds = new Set(SPECIFICATIONS.map((s) => s.id));
  const categoryIds = new Set(COMPONENT_CATEGORIES.map((c) => c.id));

  machines.forEach((m, k) => {
    const d = data[k];
    if (!d) return;
    const mid = d.machine.id;
    if (mid !== `M-${k + 1}`) issue("Machine", mid, `Names.ts of machine ${k + 1} says ${mid}`);
    unique("Machine", mid);
    machine.rows.push([mid, d.machine.name, d.machine.category, d.machine.type, d.machine.task]);

    const compIds = new Set(d.components.map((c) => c.id));
    for (const c of d.components) {
      unique("Components", c.id);
      if (c.categoryId && !categoryIds.has(c.categoryId)) issue("Components", c.id, `unknown component category ${c.categoryId}`);
      components.rows.push([c.id, mid, c.categoryId, c.name, c.description]);
    }

    // everything that comes from the simulation code of the machine
    const set = m.CreateScenarios(60);
    const modes: Scenario[] = [...set.operating].sort((a, b) => idNum(a.Identity.id) - idNum(b.Identity.id));
    const idOfMeasurement = new Map<string, string>(m.measurements.map((x: any) => [x.name, x.id]));
    const offScenario = modes.find((x) => /stop/i.test(x.Identity.name)) ?? modes[0];
    const onScenario = modes.find((x) => x !== offScenario);
    if (!onScenario) issue("Operating_Mode", mid, `${mid}: only one operating mode in the code, expected Stop + ON`);
    for (const sc of modes) {
      if (sc !== offScenario && sc !== onScenario) issue("Operating_Mode", sc.Identity.id, `${mid}: third operating mode ${sc.Identity.name} is not written (the line has On and Off only)`);
    }
    // the range of every measurement in the On scenario: Max / Min / Rated of Machine_Operational_IO.
    // Rated is the Normal value of the same range; the Off-mode ranges are not written anywhere in the new design
    const rangeOf = new Map<string, { min: number; normal: number; max: number }>();
    for (const v of onScenario?.Variables ?? []) {
      const mo = idOfMeasurement.get(v.measurement as string);
      if (mo) rangeOf.set(mo, { min: v.Range.min, normal: v.Range.normal, max: v.Range.max });
    }
    let noRange = 0;
    for (const r of d.io) {
      unique("Machine_Operational_IO", r.id);
      if (!r.specId) issue("Machine_Operational_IO", r.id, `${mid}: no specification (MS-x) yet: add it to Machines/Specifications.ts and set specId in this machine's Names.ts`);
      else if (!specIds.has(r.specId)) issue("Machine_Operational_IO", r.id, `${mid}: specification ${r.specId} is not in Machines/Specifications.ts`);
      const rg = rangeOf.get(r.id);
      if (!rg) noRange++;
      // Machine ID: the machine whose Names.ts owns this measurement (and so its Spec)
      io.rows.push([r.id, r.specId, mid, rg ? rg.max : null, rg ? rg.min : null, rg ? rg.normal : null, r.notes]);
    }
    if (noRange) issue("Machine_Operational_IO", mid, `${mid}: ${noRange} of ${d.io.length} measurements have no range in the On scenario (Max / Min / Rated left empty)`);

    // failures / breakdowns / corrective / preventive: ids and links from the code, texts from Names.ts
    const faults = [...set.failures, ...set.breakdowns];
    const codeFaultIds = new Set(faults.map((s) => s.Identity.id));
    const faultName = new Map(faults.map((s) => [s.Identity.id, s.Identity.name]));
    const dataFault = new Map(d.failureModes.map((f) => [f.id, f]));
    for (const f of d.failureModes) if (!codeFaultIds.has(f.id)) issue("Failure_Modes", f.id, `${f.id} is in Names.ts of ${mid} but not in its code`);
    const failureKind = new Set(set.failures.map((s) => s.Identity.id));
    const noText = faults.filter((x) => !dataFault.get(x.Identity.id)?.rootCause).length;
    if (noText) issue("Failure_Modes", mid, `${mid}: ${noText} of ${faults.length} failure modes have no Component ID / Root Cause / Effect text in Names.ts (${d.components.length} components defined for this machine)`);
    for (const sc of faults) {
      const f = dataFault.get(sc.Identity.id);
      unique("Failure_Modes", sc.Identity.id);
      // the old rows wrote the component NAME instead of its CD-id: resolve it from this machine's own components (exact, unique name only)
      let componentId = f?.componentId ?? null;
      if (componentId && !compIds.has(componentId)) {
        const hit = d.components.filter((c) => c.name === componentId);
        if (hit.length === 1) componentId = hit[0].id;
        else issue("Failure_Modes", sc.Identity.id, `${mid}: component "${componentId}" is not a CD-id of this machine and matches ${hit.length} component names`);
      }
      failures.rows.push([sc.Identity.id, componentId, f?.rootCause ?? null, f?.kind ?? (failureKind.has(sc.Identity.id) ? "Degradation" : "Breakdown"), f?.failureMode ?? faultName.get(sc.Identity.id) ?? null, f?.effect ?? null]);
    }
    // the corrective maintenance text lives inside the failure mode it fixes
    const dataCm = new Map(d.failureModes.filter((f) => f.corrective).map((f) => [f.corrective!.id, { activity: f.corrective!.activity, failureModeId: f.id }]));
    const codeCm = m.CreateCorrectiveMaintenances(set.corrective);
    for (const c of codeCm) {
      unique("Corrective_Maintenance_Mode", c.Identity.id);
      const row = dataCm.get(c.Identity.id);
      if (row && row.failureModeId !== c.failureID) issue("Corrective_Maintenance_Mode", c.Identity.id, `Names.ts keeps it under ${row.failureModeId}, the code says it fixes ${c.failureID}`);
      cm.rows.push([c.Identity.id, row?.activity ?? c.Identity.name, c.failureID]);
    }
    const dataPm = new Map(d.preventive.map((p) => [p.id, p]));
    const codePm = m.CreatePreventiveMaintenances(set.preventive);
    for (const p of codePm) {
      unique("Preventive_Maintenance_Mode", p.Identity.id);
      const row = dataPm.get(p.Identity.id);
      // the Frequency column is the drawn number of DAYS (Core/PreventiveFrequency.ts), the same one the run uses
      pm.rows.push([p.Identity.id, PmFrequencyDays(p.Identity.id, String(row?.activity ?? p.Identity.name), seed), "Day", row?.activity ?? p.Identity.name, row?.componentId ?? null]);
    }
  });

  operatingMode.rows.push([MODE_ON, "On"], [MODE_OFF, "Off"]);
  for (const s of SPECIFICATIONS) { unique("Machine_IO_Specifications", s.id); specs.rows.push([s.id, s.unit, s.frequency, s.name, s.state, s.note, s.category, s.aggregation]); }
  for (const c of COMPONENT_CATEGORIES) { unique("Component_Category", c.id); componentCategory.rows.push([c.id, c.description, c.category, c.responsibleDepartment]); }

  // spare parts: the catalog and which parts each maintenance job (CM / PM) needs
  const spareParts = T("Spare_Parts", ["ID", "Spare Part Name", "Category", "Description"]);
  const spCm = T("Spare_Parts_Corrective_Maintenance", ["ID", "Corrective Maintenance ID", "Spare Part ID", "Quantity"]);
  const spPm = T("Spare_Parts_Preventive_Maintenance", ["ID", "Preventive Maintenance ID", "Spare Part ID", "Quantity"]);
  const partIds = new Set<string>();
  for (const p of SPARE_PARTS) { unique("Spare_Parts", p.id); partIds.add(p.id); spareParts.rows.push([p.id, p.name, p.category, p.description]); }
  const cmIds = new Set(cm.rows.map((r) => String(r[0])));
  const pmIds = new Set(pm.rows.map((r) => String(r[0])));
  SPARE_PARTS_CORRECTIVE.forEach((u, i) => {
    if (!cmIds.has(u.maintenanceId)) issue("Spare_Parts_Corrective_Maintenance", u.maintenanceId, "unknown corrective maintenance");
    if (!partIds.has(u.sparePartId)) issue("Spare_Parts_Corrective_Maintenance", u.maintenanceId, `unknown spare part ${u.sparePartId}`);
    spCm.rows.push([`SPCM-${String(i + 1).padStart(3, "0")}`, u.maintenanceId, u.sparePartId, u.quantity]);
  });
  SPARE_PARTS_PREVENTIVE.forEach((u, i) => {
    if (!pmIds.has(u.maintenanceId)) issue("Spare_Parts_Preventive_Maintenance", u.maintenanceId, "unknown preventive maintenance");
    if (!partIds.has(u.sparePartId)) issue("Spare_Parts_Preventive_Maintenance", u.maintenanceId, `unknown spare part ${u.sparePartId}`);
    spPm.rows.push([`SPPM-${String(i + 1).padStart(3, "0")}`, u.maintenanceId, u.sparePartId, u.quantity]);
  });

  const tables = [machine, operatingMode, components, componentCategory, specs, io, failures, cm, pm, spareParts, spCm, spPm];
  for (const t of tables) t.rows.sort(byId);
  return { tables, issues };
}

export { ScenarioCategory };
