import ExcelJS from "exceljs";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { AnyMachine, FullReport } from "./Types.ts";
import type { ValidationIssue } from "./Validation.ts";
import { BuildLineSheets, FONT, MODE_FILL, DATE_FORMAT, asWallClock, type SheetSpec } from "./LineSheets.ts";

/* ------------------------------------------------------------------ */
/* Excel export of a FullReport - works for ANY list of machines        */
/*                                                                     */
/*   "Line Summary"  : one row per period, the mode of every machine    */
/*   "Line Analysis" : one row per period, the bottleneck, every flow   */
/*                     constraint, the utility constraints and the      */
/*                     buffers (level, in, requested, out, blocked,     */
/*                     fill) - only when the report comes from SimulateLine
/*   "Validation"    : the issues ValidateLine found - only when given  */
/*   one sheet / machine: one row per period, a column per measurement  */
/*                       (in machine.reportOrder, unit in the header)   */
/*                                                                     */
/* "Line Summary" and "Line Analysis" are built in LineSheets.ts, which */
/* is also what writes them into the user's own workbook: one builder,  */
/* so the two files can never drift apart.                              */
/* ------------------------------------------------------------------ */

const HEADER_FILL = "FF1F3864";

// Excel sheet names: max 31 characters, none of  \ / ? * [ ] :
const sheetName = (name: string, used: Set<string>) => {
  const base = name.replace(/[\\/?*[\]:]/g, "_").slice(0, 31) || "Sheet";
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) {
    candidate = base.slice(0, 31 - String(i).length - 1) + "_" + i;
  }
  used.add(candidate.toLowerCase());
  return candidate;
};

function styleHeader(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.height = 34;
  row.eachCell((cell) => {
    cell.font = { name: FONT, bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: "FF808080" } } };
  });
}

function styleBody(sheet: ExcelJS.Worksheet, modeColumns: number[]) {
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.eachCell((cell) => {
      cell.font = { name: FONT, size: 10 };
    });
    for (const col of modeColumns) {
      const cell = row.getCell(col);
      const argb = MODE_FILL[String(cell.value)];
      if (argb) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
    }
  });
}

const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

/** writes one SheetSpec exactly as LineSheetWriter writes it into the .xlsm: same columns, widths, formats, fills, header and freeze */
function writeSpec(workbook: ExcelJS.Workbook, spec: SheetSpec, used: Set<string>) {
  const sheet = workbook.addWorksheet(sheetName(spec.name, used));
  sheet.columns = spec.columns.map((c) => ({ header: c.header, width: c.width, ...(c.numFmt ? { style: { numFmt: c.numFmt } } : {}) }));
  for (const row of spec.rows) {
    const added = sheet.addRow(row.cells as (string | number | Date | null)[]);
    added.eachCell((cell) => { cell.font = { name: FONT, size: 10 }; });
    for (const [col, argb] of Object.entries(row.fills ?? {})) added.getCell(Number(col)).fill = fill(argb);
  }
  styleHeader(sheet);
  sheet.getRow(1).height = spec.headerHeight;
  sheet.views = [{ state: "frozen", xSplit: spec.freeze.xSplit, ySplit: spec.freeze.ySplit }];
  if (spec.autoFilter) sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: spec.autoFilter } };
}

/**
 * @param fullReport the result of SimulateLine(...)
 * @param machines   the same machines (their measurements give the units / integer flag / column order)
 * @param filePath   e.g. "./output/line_report.xlsx" (folders are created if missing)
 */
export async function ExportToExcel(
  fullReport: FullReport,
  machines: AnyMachine[],
  filePath: string,
  validation?: ValidationIssue[]
): Promise<void> {
  const ids = Object.keys(fullReport)
    .map(Number)
    .sort((a, b) => a - b);
  if (ids.length === 0) throw new Error("ExportToExcel: the report is empty.");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Production line simulator";
  workbook.created = new Date();
  const used = new Set<string>();

  // the two sheets of the line, from the one builder both files use (LineSheets.ts)
  for (const spec of BuildLineSheets(fullReport, machines)) writeSpec(workbook, spec, used);

  /* ---------------- Validation ---------------- */
  if (validation) {
    const sheet = workbook.addWorksheet(sheetName("Validation", used));
    sheet.columns = [
      { header: "Validation Rule", key: "rule", width: 24 },
      { header: "Machine / Conveyor / Buffer", key: "subject", width: 34 },
      { header: "Report ID", key: "reportId", width: 10 },
      { header: "Detected Issue", key: "issue", width: 46 },
      { header: "Expected Condition", key: "expected", width: 46 },
      { header: "Actual Condition", key: "actual", width: 46 },
      { header: "Severity", key: "severity", width: 10 },
      { header: "Suggested Correction", key: "suggestion", width: 46 },
    ];
    const SEVERITY_FILL: Record<string, string> = { error: "FFF8CBAD", warning: "FFFFE699", info: "FFDDEBF7" };
    if (validation.length === 0) {
      sheet.addRow({ rule: "-", subject: "-", reportId: "-", issue: "No issues found: every validation rule passed.", expected: "-", actual: "-", severity: "info", suggestion: "-" });
    } else {
      for (const v of validation) sheet.addRow({ ...v });
    }
    styleHeader(sheet);
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.eachCell((cell) => {
        cell.font = { name: FONT, size: 10 };
      });
      const argb = SEVERITY_FILL[String(row.getCell(7).value)];
      if (argb) row.getCell(7).fill = fill(argb);
    });
    sheet.views = [{ state: "frozen", xSplit: 0, ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 8 } };
  }

  /* ---------------- one sheet per machine ---------------- */
  for (const machine of machines) {
    const sheet = workbook.addWorksheet(sheetName(machine.name, used));
    const info = new Map(machine.measurements.map((x) => [x.name as string, x]));

    // columns: machine.reportOrder first, then anything else the report contains
    const present = new Set<string>();
    for (const id of ids) for (const k of Object.keys(fullReport[id].Data[machine.name]?.Data ?? {})) present.add(k);
    const order = [
      ...(machine.reportOrder as string[]).filter((k) => present.has(k)),
      ...[...present].filter((k) => !(machine.reportOrder as string[]).includes(k)),
    ];

    sheet.columns = [
      { header: "Report ID", key: "__id", width: 10 },
      { header: "Start", key: "__start", width: 18, style: { numFmt: DATE_FORMAT } },
      { header: "End", key: "__end", width: 18, style: { numFmt: DATE_FORMAT } },
      { header: "Minutes", key: "__minutes", width: 9 },
      { header: "Mode", key: "__mode", width: 22 },
      ...order.map((k) => {
        const meas = info.get(k);
        return {
          header: meas?.unit ? `${k} (${meas.unit})` : k,
          key: k,
          width: Math.max(12, Math.min(22, Math.ceil(k.length * 0.9))),
          style: { numFmt: meas?.integer ? "#,##0" : "#,##0.00" },
        };
      }),
    ];

    for (const id of ids) {
      const p = fullReport[id];
      const entry = p.Data[machine.name];
      if (!entry) continue;
      sheet.addRow({
        __id: id,
        __start: asWallClock(p.start),
        __end: asWallClock(p.End),
        __minutes: Math.round((p.End.getTime() - p.start.getTime()) / 60_000),
        __mode: entry.Mode,
        ...entry.Data,
      });
    }

    styleHeader(sheet);
    styleBody(sheet, [5]);
    sheet.views = [{ state: "frozen", xSplit: 5, ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 5 + order.length } };
  }

  mkdirSync(dirname(filePath), { recursive: true });
  await workbook.xlsx.writeFile(filePath);
}
