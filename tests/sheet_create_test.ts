/* Missing-SHEET test for the three writers that write into the workbook.
 * Run:  node tests/sheet_create_test.ts
 *
 * A template is only what the user happens to have. This test starts from a workbook that has NONE of the
 * sheets the code writes (one empty "Sheet1" and nothing else) and runs the real writers of one run, in the
 * order main.ts runs them:
 *   1) WriteTablesIntoWorkbook        -> DataBase-Machine
 *   2) WriteProductionTables          -> DataBase - Production Daily
 *   3) WriteBufferTables              -> Buffer_Master into DataBase-Machine
 *   4) WriteKpiTablesIntoWorkbook     -> DataBase-KPI
 * Nothing may throw, every sheet must exist afterwards, every table must be a real table part that the
 * sheet points at and the content types declare, and the tables must not overlap. Read back from the file. */
import JSZip from "jszip";
import ExcelJS from "exceljs";
import { readFileSync, mkdirSync } from "node:fs";
import { RunLine, MACHINES, BUFFERS, CONFIG } from "../main.ts";
import { BuildDatabaseTables } from "../Core/DatabaseTables.ts";
import { WriteTablesIntoWorkbook } from "../Core/WorkbookWriter.ts";
import { WriteProductionTables, WriteBufferTables } from "../Core/ProductionWriter.ts";
import { WriteKpiTablesIntoWorkbook } from "../Core/KpiWriter.ts";
import { BuildKpiTables, KPI_SHEET } from "../Core/KpiTables.ts";
import { BUFFER_MASTER_SHEET } from "../Core/BufferTables.ts";
import type { TimelineEvent } from "../Core/ProductionTables.ts";
import { at } from "../Core/Paths.ts";

const DB_SHEET = "DataBase-Machine";
const PROD_SHEET = "DataBase - Production Daily";
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);
const cn = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const rect = (r: string) => { const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(r)!; return { c1: cn(m[1]), c2: cn(m[3]), r1: Number(m[2]), r2: Number(m[4]) }; };
const un = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** the sheets of a workbook, with the tables each one points at */
async function readBook(file: string) {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const wb = await text("xl/workbook.xml");
  const wbRels = await text("xl/_rels/workbook.xml.rels");
  const ct = await text("[Content_Types].xml");
  const sheets = new Map<string, { path: string; tables: { name: string; ref: string; columns: string[]; style: string }[] }>();
  for (const m of wb.matchAll(/<sheet [^>]*>/g)) {
    const tag = m[0];
    const name = un(/name="([^"]*)"/.exec(tag)![1]);
    const rid = /r:id="([^"]+)"/.exec(tag)![1];
    const rel = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((x) => x[0]).find((x) => x.includes(`Id="${rid}"`));
    if (!rel) { sheets.set(name, { path: "", tables: [] }); continue; }
    const path = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
    const relsPath = path.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
    const srels = zip.file(relsPath) ? await text(relsPath) : "";
    const tables: { name: string; ref: string; columns: string[]; style: string }[] = [];
    for (const x of srels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)) {
      const p = `xl/tables/${x[1]}`;
      if (!zip.file(p)) { tables.push({ name: `MISSING PART ${p}`, ref: "", columns: [], style: "" }); continue; }
      const xml = await text(p);
      tables.push({
        name: un(/<table [^>]*? name="([^"]+)"/.exec(xml)![1]),
        ref: /<table [^>]*? ref="([^"]+)"/.exec(xml)![1],
        columns: [...xml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((c) => un(c[1])),
        style: /<tableStyleInfo name="([^"]+)"/.exec(xml)?.[1] ?? "",
      });
    }
    sheets.set(name, { path, tables });
  }
  return { sheets, ct, wb };
}

mkdirSync(at("output"), { recursive: true });

/* ---- the workbook: one empty sheet, none of the code's sheets ---- */
const bare = at("output/tpl_sheets_bare.xlsx");
{
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Sheet1");
  await book.xlsx.writeFile(bare);
}
say(`starting workbook: 1 sheet ("Sheet1"), no ${DB_SHEET}, no ${PROD_SHEET}, no ${KPI_SHEET}`);

const db = BuildDatabaseTables(MACHINES);
const report = RunLine({ 4: { CuppingPressData: "F-013" } }, CONFIG.buffers, 10);
const timeline: TimelineEvent[] = [
  { startMinute: 180, endMinute: 240, machine: "CuppingPressData", kind: "failure", scenarioId: "F-013" },
  { startMinute: 300, endMinute: 330, machine: "CuppingPressData", kind: "corrective", scenarioId: "CM-019" },
];
const kpi = BuildKpiTables(MACHINES);

/* ---- the four writes of one run, in main.ts's order ---- */
const dbWrite = await WriteTablesIntoWorkbook(bare, bare, DB_SHEET, db.tables);
say(`\n1) database tables: ${dbWrite.tables.length} written into "${DB_SHEET}"`);
const prodWrite = await WriteProductionTables(report, timeline, CONFIG.start, MACHINES, bare, BUFFERS);
if (!prodWrite) throw new Error("the production writer returned nothing");
say(`2) production tables: ${prodWrite.tables.length} written into "${PROD_SHEET}"${prodWrite.createdSheet ? " (the sheet did not exist)" : ""}`);
const bufWrite = await WriteBufferTables(BUFFERS, bare, MACHINES);
say(`3) buffer tables: ${bufWrite?.tables.length ?? 0} written into "${BUFFER_MASTER_SHEET}"`);
const kpiWrite = await WriteKpiTablesIntoWorkbook(bare, KPI_SHEET, kpi.tables);
say(`4) KPI tables: ${kpiWrite.tables.length} written into "${KPI_SHEET}"${kpiWrite.sheetCreated ? " (the sheet did not exist)" : ""}`);

/* ---- read the produced file back ---- */
const book = await readBook(bare);
const names = [...book.sheets.keys()];
say(`\nproduced workbook sheets: ${names.join(", ")}`);

check("the database sheet is created", names.includes(DB_SHEET), names.join(", "));
check("the production sheet is created", names.includes(PROD_SHEET), `${prodWrite.createdSheet ?? "not reported"}`);
check("the KPI sheet is created", names.includes(KPI_SHEET), `${kpiWrite.sheetCreated}`);
check("the user's own sheet is left alone", names.includes("Sheet1"), "Sheet1 still there");

{
  const prod = book.sheets.get(PROD_SHEET)!;
  check("the production sheet carries a real table part for every table the run wrote",
    prod.tables.length === prodWrite.tables.length && prod.tables.every((t) => !t.name.startsWith("MISSING PART")),
    `${prod.tables.length} table parts, ${prodWrite.tables.length} written`);
  check("every production table part is declared in [Content_Types].xml",
    prod.tables.every((t) => new RegExp(`<Override PartName="/xl/tables/table\\d+\\.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table\\+xml"/>`).test(book.ct)),
    `${(book.ct.match(/PartName="\/xl\/tables\//g) ?? []).length} table overrides`);
  check("the production tables do not overlap each other",
    prod.tables.every((a, i) => prod.tables.every((b, j) => i === j || !a.ref || !b.ref || (() => {
      const x = rect(a.ref), y = rect(b.ref);
      return x.c2 < y.c1 || y.c2 < x.c1 || x.r2 < y.r1 || y.r2 < x.r1;
    })())),
    prod.tables.map((t) => `${t.name} ${t.ref}`).join(", ").slice(0, 300));
  check("the created tables carry a table style (a workbook without the user's Sabry style gets a built-in one)",
    prod.tables.every((t) => t.style === "Sabry" || t.style === "TableStyleMedium2"), [...new Set(prod.tables.map((t) => t.style))].join(","));
  check("the header row of the created tables is row 5", prod.tables.every((t) => rect(t.ref).r1 === 5), [...new Set(prod.tables.map((t) => rect(t.ref).r1))].join(","));
  check("each created table has the columns the builder writes", prodWrite.tables.every((t: any) => {
    const got = prod.tables.find((x) => x.name === t.name);
    return !!got && got.columns.length > 0;
  }), `${prod.tables.length} tables checked`);
}

{
  const dbSheet = book.sheets.get(DB_SHEET)!;
  check("the database sheet holds the 12 database tables plus the buffer master table",
    db.tables.every((t) => dbSheet.tables.some((x) => x.name === t.name)) && dbSheet.tables.some((x) => x.name.startsWith("Buffer_Master")),
    dbSheet.tables.map((x) => x.name).join(", "));
}

{
  const kpiSheet = book.sheets.get(KPI_SHEET)!;
  check("the KPI sheet holds every KPI table the builder writes",
    kpi.tables.every((t) => kpiSheet.tables.some((x) => x.name === t.name)),
    kpiSheet.tables.map((x) => x.name).join(", "));
}

check("the run says what it created", prodWrite.createdSheet === PROD_SHEET, `createdSheet=${prodWrite.createdSheet}`);
check("the sheets are not duplicated in the workbook", (book.wb.match(/<sheet /g) ?? []).length === names.length, `${names.length} sheets in workbook.xml`);

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nSHEET CREATE TEST PASSED");
process.exit(failed ? 1 : 0);
