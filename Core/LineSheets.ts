import type { AnyMachine, FullReport } from "./Types.ts";
import { GetLineAnalysis } from "./Simulation.ts";

/* ================================================================== */
/* The two sheets of the line itself, as data:                          */
/*   "Line Summary"  : one row per period, the mode of every machine    */
/*   "Line Analysis" : one row per period, the bottleneck, every flow   */
/*                     constraint, the utility constraints and the      */
/*                     buffers (level, in, requested, out, blocked,     */
/*                     fill)                                            */
/* One builder for both places the sheets are written:                  */
/*   - the report workbook (output/line_report.xlsx, ExcelJS, ExcelReport.ts) */
/*   - the user's own workbook (output/replace1.xlsm, in place, LineSheetWriter.ts) */
/* so the two can never drift apart: same columns, same order, same    */
/* widths, same number formats, same fills.                             */
/* ================================================================== */

export const FONT = "Arial";

// colour of the "Mode" cell (ScenarioCategory -> ARGB)
export const MODE_FILL: Record<string, string> = {
  Normal: "FFE2EFDA", // green
  Stopped: "FFD9D9D9", // grey
  Failure: "FFFFE699", // amber
  Breakdown: "FFF8CBAD", // red / orange
  "Corrective Maintenance": "FFDDEBF7", // blue
  "Preventive Maintenance": "FFE4DFEC", // purple
};

// "Line Analysis": why a machine is the bottleneck (LinePeriodAnalysis.reason -> text, colour)
export const REASON: Record<string, { label: string; fill: string }> = {
  stopped: { label: "Stopped / in maintenance", fill: "FFF8CBAD" }, // red / orange
  saturated: { label: "Saturated (could not take all it was offered)", fill: "FFFFE699" }, // amber
  supply: { label: "Supply (the first machine sets the pace)", fill: "FFE2EFDA" }, // green
};
export const BLOCKED_FILL = "FFF8CBAD";

export const HEADER_FILL = "FF1F3864";
export const DATE_FORMAT = "yyyy-mm-dd hh:mm";
export const HEADER_BORDER_COLOR = "FF808080";

/** one cell of a sheet: a text, a number, a date (written with DATE_FORMAT) or nothing */
export type SheetCell = string | number | Date | null;

export type SheetColumn = { header: string; width: number; numFmt?: string };

export type SheetRow = {
  cells: SheetCell[];
  /** 1-based column -> ARGB, the cells of that row that carry a background colour */
  fills?: Record<number, string>;
};

export type SheetSpec = {
  name: string;
  columns: SheetColumn[];
  rows: SheetRow[];
  /** height of the header row, in points (the buffer names of "Line Analysis" are long) */
  headerHeight: number;
  freeze: { xSplit: number; ySplit: number };
  /** last column of the header filter range; undefined = no filter */
  autoFilter?: number;
};

/** "Line Summary": one row per period, one column per machine (its mode in that period) */
export function BuildLineSummary(fullReport: FullReport, machines: AnyMachine[]): SheetSpec {
  const ids = Object.keys(fullReport)
    .map(Number)
    .sort((a, b) => a - b);
  const columns: SheetColumn[] = [
    { header: "Report ID", width: 10 },
    { header: "Start", width: 18, numFmt: DATE_FORMAT },
    { header: "End", width: 18, numFmt: DATE_FORMAT },
    { header: "Minutes", width: 9 },
    ...machines.map((m) => ({ header: `${m.name} - Mode`, width: 26 })),
  ];
  const rows: SheetRow[] = ids.map((id) => {
    const p = fullReport[id];
    const fills: Record<number, string> = {};
    const cells: SheetCell[] = [id, asWallClock(p.start), asWallClock(p.End), Math.round((p.End.getTime() - p.start.getTime()) / 60_000)];
    machines.forEach((m, j) => {
      const mode = p.Data[m.name]?.Mode ?? "";
      cells.push(mode);
      const argb = MODE_FILL[String(mode)];
      if (argb) fills[5 + j] = argb;
    });
    return { cells, fills };
  });
  return { name: "Line Summary", columns, rows, headerHeight: 34, freeze: { xSplit: 4, ySplit: 1 } };
}

/** "Line Analysis": one row per period, the bottleneck and every buffer of the line (null when the report has none) */
export function BuildLineAnalysis(fullReport: FullReport): SheetSpec | undefined {
  const analysis = GetLineAnalysis(fullReport);
  if (!analysis || analysis.periods.length === 0) return undefined;
  const ids = Object.keys(fullReport)
    .map(Number)
    .sort((a, b) => a - b);
  const byId = new Map(analysis.periods.map((p) => [p.id, p]));
  const bufferNames = analysis.periods[0].buffers.map((b) => b.name);
  const PER_BUFFER = 7; // columns per buffer
  const FIRST_BUFFER_COL = 9; // Report ID, Start, End, Minutes, Bottleneck, Reason, Constraints, Utility Constraints, then the buffers

  const columns: SheetColumn[] = [
    { header: "Report ID", width: 10 },
    { header: "Start", width: 18, numFmt: DATE_FORMAT },
    { header: "End", width: 18, numFmt: DATE_FORMAT },
    { header: "Minutes", width: 9 },
    { header: "Bottleneck", width: 26 },
    { header: "Reason", width: 40 },
    { header: "Flow Constraints (all)", width: 60 },
    { header: "Utility Constraints", width: 50 },
    ...bufferNames.flatMap((name) => [
      { header: `${name} - Level Start (sheet)`, width: 18, numFmt: "#,##0" },
      { header: `${name} - In (sheet)`, width: 18, numFmt: "#,##0" },
      { header: `${name} - Requested Out (sheet)`, width: 18, numFmt: "#,##0" },
      { header: `${name} - Out (sheet)`, width: 18, numFmt: "#,##0" },
      { header: `${name} - Blocked (sheet)`, width: 18, numFmt: "#,##0" },
      { header: `${name} - Level End (sheet)`, width: 18, numFmt: "#,##0" },
      { header: `${name} - Fill (%)`, width: 14, numFmt: "0%" },
    ]),
  ];

  const rows: SheetRow[] = [];
  for (const id of ids) {
    const a = byId.get(id);
    if (!a) continue;
    const fills: Record<number, string> = {};
    const cells: SheetCell[] = [
      id,
      asWallClock(fullReport[id].start),
      asWallClock(fullReport[id].End),
      Math.round((fullReport[id].End.getTime() - fullReport[id].start.getTime()) / 60_000),
      a.bottleneck,
      REASON[a.reason]?.label ?? a.reason,
      (a.constraints ?? []).map((c) => `${c.machine}: ${c.type}${c.lostProduction > 0 ? ` (-${Math.round(c.lostProduction)})` : ""}`).join("; ") || "-",
      (a.utilityConstraints ?? [])
        .map((u) => `${u.utility}: ${(u.adequacy * 100).toFixed(0)}% of demand -> ${u.dependents.join(", ")}`)
        .join("; ") || "-",
    ];
    const reasonFill = REASON[a.reason]?.fill;
    if (reasonFill) {
      fills[5] = reasonFill;
      fills[6] = reasonFill;
    }
    a.buffers.forEach((b, j) => {
      cells.push(b.levelStart, b.inflow, b.requested, b.outflow, b.blocked, b.levelEnd, b.fillPercent != null ? b.fillPercent / 100 : null);
      // no percentage for a buffer without storage (capacity 0) or an unlimited one
      if (b.blocked > 0) fills[FIRST_BUFFER_COL + j * PER_BUFFER + 4] = BLOCKED_FILL;
    });
    rows.push({ cells, fills });
  }
  return {
    name: "Line Analysis",
    columns,
    rows,
    headerHeight: 48, // the buffer names are long
    freeze: { xSplit: 4, ySplit: 1 },
    autoFilter: 8 + bufferNames.length * PER_BUFFER,
  };
}

export function BuildLineSheets(fullReport: FullReport, machines: AnyMachine[]): SheetSpec[] {
  const analysis = BuildLineAnalysis(fullReport);
  return analysis ? [BuildLineSummary(fullReport, machines), analysis] : [BuildLineSummary(fullReport, machines)];
}

// Excel has no time zones: write the wall-clock time exactly as the Date shows it locally
export const asWallClock = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
