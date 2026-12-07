import type { AnyMachine, MachineData } from "./Types.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";
import { KPIS, partId } from "../Machines/KpiDefinitions.ts";
import type { KpiApplies, KpiPartDefinition } from "../Machines/KpiDefinitions.ts";

/* ================================================================== */
/* The three KPI tables of the sheet DataBase-KPI, built from           */
/* Machines/KpiDefinitions.ts and from what each machine actually        */
/* measures (its Machine_Operational_IO rows).                          */
/*   KPI            every KPI of the catalogue, both sides (19 rows)    */
/*   KPI_Parts      the parts of the calculated ones (the 6)            */
/*   KPI_Parameters the machine link of those parts                     */
/* The Group column of KPI says which side a KPI belongs to. The logic  */
/* KPIs sit in the same table but carry no parts at all (user, 6:50am), */
/* so they have no KPI_Parts and no KPI_Parameters row. The machine     */
/* link of the 6 is the Machine Operational ID inside KPI_Parameters:   */
/* the Machine_Operational_IO row of the same machine with the same     */
/* specification as the part. Nothing is typed by hand: add a KPI to    */
/* the catalogue, or a measurement to a machine's Names.ts, and the     */
/* tables follow.                                                       */
/* Logic_KPI and Machine_Logic_KPI are gone (user, 6:35am and 6:50am).  */
/* ================================================================== */

export const KPI_SHEET = "DataBase-KPI";

export type KpiTable = {
  name: string;
  columns: string[];
  rows: (string | number | boolean | null)[][];
};

const KPI_COLS = ["KPI ID", "KPI Name", "Category", "Unit", "Formula", "Description", "Aggregation", "Group"];
const PART_COLS = ["Part ID", "KPI ID", "Part Name", "Part Role", "Sequence"];
const PARAM_COLS = ["ID", "Machine Operational ID", "Part ID"];

const hasSpec = (d: MachineData, specId: string) => d.io.some((r) => r.specId === specId);

/** the Machine_Operational_IO row that carries a part: the row of the first of the part's specifications the
 *  machine actually measures (the process machines measure MS-15, a conveyor measures MS-66 instead) */
const ioRowOf = (d: MachineData, p: KpiPartDefinition) => {
  for (const specId of p.specIds) {
    const row = d.io.find((r) => r.specId === specId);
    if (row) return row;
  }
  return undefined;
};

/** a conveyor only counts what passes on it: the quality KPIs are calculated at the machine that made or
 *  rejected the unit, not on the conveyor that carried it (machine-kpi-map, M-9 and M-27) */
const isCarrier = (d: MachineData) => /conveyor|scrap handling/i.test(String(d.machine.type ?? ""));

const appliesTo = (rule: KpiApplies, d: MachineData): boolean => {
  switch (rule) {
    case "all": return true;
    case "rated": return hasSpec(d, "MS-15"); // a production KPI needs a rated speed to compare against
    case "quality": return hasSpec(d, "MS-3") && !isCarrier(d);
    case "scrap": return hasSpec(d, "MS-10") && !isCarrier(d);
  }
};

export function BuildKpiTables(machines: AnyMachine[], data: MachineData[] = MACHINE_DATA): { tables: KpiTable[]; issues: string[] } {
  const issues: string[] = [];
  if (machines.length !== data.length) issues.push(`KPI: ${machines.length} machines in the code but ${data.length} Names.ts files`);

  const kpi = { name: "KPI", columns: KPI_COLS, rows: [] as KpiTable["rows"] };
  const parts = { name: "KPI_Parts", columns: PART_COLS, rows: [] as KpiTable["rows"] };
  const params = { name: "KPI_Parameters", columns: PARAM_COLS, rows: [] as KpiTable["rows"] };

  const main = KPIS.filter((k) => k.group === "KPI");
  const logic = KPIS.filter((k) => k.group === "Logic");
  if (main.length + logic.length !== KPIS.length) issues.push(`KPI: ${KPIS.length - main.length - logic.length} KPI(s) are in neither table`);

  // ONE KPI table with every KPI of the catalogue, in id order; the Group column says which side it belongs to.
  // The parts tables are built from the calculated KPIs only: a logic KPI carries no parts row at all.
  for (const k of KPIS) {
    kpi.rows.push([k.id, k.name, k.category, k.unit, k.formula, k.description, k.aggregation, k.group]);
    if (!k.parts.length) issues.push(`${k.id}: the KPI has no part, so it cannot be calculated`);
  }
  for (const k of main) {
    for (const p of k.parts) parts.rows.push([partId(k.id, p.sequence), k.id, p.name, p.role, p.sequence]);
    for (const p of k.parts) if (!p.specIds.length) issues.push(`${k.id}: part "${p.name}" has no parameter in Machine_IO_Specifications (MS-x) - written with an empty Machine Operational ID`);
  }

  // KPI_Parameters: the machine link of the 6 is the Machine_Operational_IO row of the same machine and the
  // same specification as the part (the first specification of the part the machine measures). A part with no
  // specification, or a machine that measures none of them, has no such row: its Machine Operational ID stays
  // empty and the gap is reported once below.
  const missing = new Map<string, { spec: string; machines: number; skipped: boolean }>();
  let kpNo = 0;
  data.forEach((d) => {
    const mid = d.machine.id;
    for (const k of main) {
      if (!appliesTo(k.applies, d)) continue;
      for (const p of k.parts) {
        const ioRow = ioRowOf(d, p);
        // a part that is only written where it is measured gets no row at all on the other machines
        if (ioRow || !p.onlyWhereMeasured) {
          kpNo++;
          params.rows.push([`KP-${String(kpNo).padStart(4, "0")}`, ioRow?.id ?? "", partId(k.id, p.sequence)]);
        }
        if (p.specIds.length && !ioRow) {
          const key = `${k.id}|${p.name}`;
          const e = missing.get(key) ?? { spec: p.specIds.join(" / "), machines: 0, skipped: !!p.onlyWhereMeasured };
          e.machines++;
          missing.set(key, e);
        }
      }
    }
  });
  for (const [key, e] of missing) {
    const [kpiId, name] = key.split("|");
    const what = e.skipped ? "no row is written for those machines" : "written with an empty Machine Operational ID";
    issues.push(`${kpiId}: part "${name}" (${e.spec}) has no Machine_Operational_IO row on ${e.machines} of the machines it applies to - ${what}`);
  }

  // the order of the tables on the sheet: the catalogue, then the parts, then their machine link
  return { tables: [kpi, parts, params], issues };
}
