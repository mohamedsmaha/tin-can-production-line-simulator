/* ================================================================== */
/* The two buffer tables of the workbook:                               */
/*   Buffer_Master  (sheet "DataBase-Machine")  one row per buffer,     */
/*                  with the two machines' names (user's design, 6:53am) */
/*   Buffer_Log     (sheet "DataBase - Production Daily")  one row per  */
/*                  buffer per period, read from the buffer analysis    */
/*                  the engine already keeps for every period           */
/* Nothing here touches the simulation: the capacities, the levels and  */
/* the production numbers come from the engine as they are. The only    */
/* thing computed is the reporting status of a level.                   */
/* ================================================================== */
import type { AnyMachine, FullReport } from "./Types.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";
import type { BufferSpec } from "./Simulation.ts";
import { GetLineAnalysis } from "./Simulation.ts";
import type { Cell, ProdTable } from "./ProductionTables.ts";
import { BuildUnitSteps } from "./ProductionTables.ts";

export const BUFFER_MASTER_SHEET = "DataBase-Machine";
export const BUFFER_LOG_SHEET = "DataBase - Production Daily";
export const BUFFER_MASTER_TABLE = "Buffer_Master";
export const BUFFER_LOG_TABLE = "Buffer_Log";

/** share of the capacity that counts as the minimum level (monitoring threshold, never read by the engine) */
export const MIN_LEVEL_SHARE = 0.10;

export type BufferRow = {
  id: string;
  /** machine names of the model (the engine's own keys, used to find the buffer in the analysis) */
  upstream: string;
  downstream: string;
  /** the workbook id of the same two machines (M-1 ... M-35, the id of the Machine table) */
  upstreamId: string;
  downstreamId: string;
  /** the Machine Name of the same two machines (the name column of the Machine table) */
  upstreamName: string;
  downstreamName: string;
  capacity: number;
  initial: number;
  minimumLevel: number;
  unit: string;
  kind: string;
};

/**
 * The workbook id of every machine of the line: machine name (the engine's key, e.g. "SheetFeedingData")
 * -> the id of the Machine table ("M-1" ... "M-35"). The order of MACHINES in main.ts and of the
 * Names.ts files in Machines/Registry.ts is the same, and DatabaseTables.ts already checks that the
 * id of machine k is `M-${k+1}`. Nothing here invents an id: a machine without one is an error.
 */
export function MachineIds(machines: AnyMachine[]): Map<string, string> {
  if (machines.length !== MACHINE_DATA.length) {
    throw new Error(`MachineIds: ${machines.length} machines in the line but ${MACHINE_DATA.length} Names.ts files`);
  }
  const map = new Map<string, string>();
  machines.forEach((m, k) => {
    const id = MACHINE_DATA[k]?.machine.id;
    if (!id) throw new Error(`MachineIds: the Names.ts of machine ${k + 1} (${m.name}) has no id`);
    if (map.has(m.name)) throw new Error(`MachineIds: two machines named ${m.name}`);
    map.set(m.name, id);
  });
  return map;
}

/** the buffers of the model, in flow order, with the id and the minimum level each row of the tables shows */
export function BufferRows(buffers: BufferSpec[], ids: Map<string, string> = new Map(), names: Map<string, string> = new Map()): BufferRow[] {
  return buffers.map((b, i) => {
    const capacity = Number.isFinite(b.capacity) ? b.capacity : 0;
    const minimumLevel = b.minimumLevel ?? (capacity > 0 ? Math.ceil(capacity * MIN_LEVEL_SHARE) : 0);
    return {
      id: b.id ?? `BUF-${String(i + 1).padStart(2, "0")}`,
      upstream: b.between[0],
      downstream: b.between[1],
      upstreamId: ids.get(b.between[0]) ?? "",
      downstreamId: ids.get(b.between[1]) ?? "",
      upstreamName: names.get(b.between[0]) ?? b.between[0],
      downstreamName: names.get(b.between[1]) ?? b.between[1],
      capacity,
      initial: b.initial ?? 0,
      minimumLevel,
      unit: b.unit ?? "unit",
      kind: b.kind ?? (capacity > 0 ? "accumulation" : "direct"),
    };
  });
}

/**
 * The status of one buffer at the end of one period, from its level, its capacity, its minimum level
 * and whether the upstream machine was held back in that period. Order matters:
 *   Direct   - the connection has no storage (capacity 0), the two machines are synchronised
 *   Blocked  - the upstream machine pushed units the buffer could not take (it is full and holding the line back)
 *   Empty    - level 0: the downstream machine has nothing in front of it
 *   Full     - level = capacity (the next unit the upstream pushes is blocked)
 *   Low      - level under the minimum level of the buffer
 *   Normal   - anything else
 */
export function BufferStatus(level: number, capacity: number, minimumLevel: number, blocked: number): string {
  if (capacity <= 0) return "Direct";
  if (blocked > 0.5) return "Blocked";
  if (level <= 0.5) return "Empty";
  if (level >= capacity - 0.5) return "Full";
  if (level < minimumLevel) return "Low";
  return "Normal";
}

const r4 = (v: number) => (Number.isFinite(v) ? Number(v.toFixed(4)) : 0);

export type BufferBuild = { tables: ProdTable[]; stats: Record<string, number>; issues: string[] };

/** the Machine Name of every machine of the line: engine name (e.g. "SheetFeedingData") -> the Machine table's own name */
export function MachineNames(machines: AnyMachine[]): Map<string, string> {
  const map = new Map<string, string>();
  machines.forEach((m, k) => map.set(m.name, MACHINE_DATA[k]?.machine.name ?? m.name));
  return map;
}

/** Buffer_Master: one row per buffer of the model, with the names of its upstream and downstream machine (user's design, 6:53am). */
export function BuildBufferMaster(buffers: BufferSpec[], machines: AnyMachine[]): BufferBuild {
  const ids = MachineIds(machines);
  const names = MachineNames(machines);
  const list = BufferRows(buffers, ids, names);
  const issues: string[] = [];
  const unknown = [...new Set(list.flatMap((b) => [b.upstream, b.downstream]).filter((n) => !names.has(n)))];
  if (unknown.length) issues.push(`Buffer_Master: no Machine Name for ${unknown.join(", ")} - the engine's own name is written instead`);
  const table: ProdTable = {
    name: BUFFER_MASTER_TABLE,
    columns: ["Buffer ID", "UpStream Machine Name", "DownStream Machine Name", "Capacity", "Initial Quantity", "Minimum Level"],
    defaultStyle: {},
    count: list.length,
    *rows() {
      for (const b of list) yield [b.id, b.upstreamName, b.downstreamName, b.capacity, b.initial, b.minimumLevel] as Cell[];
    },
  };
  return { tables: [table], stats: { buffers: list.length }, issues };
}

/** Buffer_Log: one row per buffer per period, straight from the engine's buffer analysis */
export function BuildBufferLog(report: FullReport, buffers: BufferSpec[]): BufferBuild {
  const list = BufferRows(buffers);
  const analysis = GetLineAnalysis(report);
  if (!analysis) throw new Error("the report has no buffer analysis (it was not made by SimulateLine)");
  const periods = analysis.periods;
  const key = (b: BufferRow) => `${b.upstream} -> ${b.downstream}`;
  const issues: string[] = [];
  // every buffer of the model must appear in every period of the analysis: if it does not, say so instead of writing 0
  for (const b of list) {
    const missing = periods.filter((p) => !p.buffers.some((x) => x.name === key(b)));
    if (missing.length) issues.push(`${b.id} (${key(b)}): no buffer row in ${missing.length} period(s)`);
  }
  const table: ProdTable = {
    name: BUFFER_LOG_TABLE,
    // Buffer_Log has its own ID (user, 7:09am); Buffer ID stays the link to Buffer_Master
    columns: ["ID", "Buffer ID", "Unite Step ID", "Input", "Output", "Current Level", "Available Space", "Buffer Status"],
    defaultStyle: {},
    count: periods.length * list.length,
    *rows() {
      const steps = BuildUnitSteps(report);
      let n = 0;
      for (const p of periods) {
        const us = steps.idOf(new Date(report[p.id].start).getTime());
        for (const b of list) {
          const id = `BL-${String(++n).padStart(6, "0")}`;
          const x = p.buffers.find((y) => y.name === key(b));
          if (!x) { yield [id, b.id, us, null, null, null, null, "Missing"] as Cell[]; continue; }
          const level = r4(x.levelEnd);
          const capacity = Number.isFinite(x.capacity) ? x.capacity : 0;
          yield [
            id, b.id, us,
            r4(x.inflow), r4(x.outflow), level,
            r4(Math.max(0, capacity - level)),
            BufferStatus(level, capacity, b.minimumLevel, x.blocked),
          ] as Cell[];
        }
      }
    },
  };
  return { tables: [table], stats: { buffers: list.length, periods: periods.length, rows: periods.length * list.length }, issues };
}
