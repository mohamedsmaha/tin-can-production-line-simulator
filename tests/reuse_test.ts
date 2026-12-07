/* Reuse test: DataBase-KPI is his own sheet. A run writes it once, and a later run leaves it exactly as it is.
 * Run:  node tests/reuse_test.ts
 *
 *   1) the shipped template still holds the old KPI tables, so the first write replaces them
 *   2) the second write changes nothing at all: the file is byte for byte the same
 *   3) the tables are named exactly KPI, KPI_Parts, KPI_Parameters - never "KPI_Parts 1" or any other
 *      suffixed copy, which is what Excel does when two tables of his workbook share a name */
import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { MACHINES } from "../main.ts";
import { BuildKpiTables, KPI_SHEET } from "../Core/KpiTables.ts";
import { WriteKpiTablesIntoWorkbook } from "../Core/KpiWriter.ts";
import { at } from "../Core/Paths.ts";

const TEMPLATE = at("Templates/TinCan-ready-with-macros.xlsm");
const WORK = at("output/reuse_test.xlsm");
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);
const hash = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
const un = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** every table of the workbook, in part order: name and column names */
async function tablesOf(file: string): Promise<{ name: string; columns: string[]; part: string }[]> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const parts = Object.keys(zip.files).filter((p) => /^xl\/tables\/table\d+\.xml$/.test(p))
    .sort((a, b) => Number(/table(\d+)\.xml$/.exec(a)![1]) - Number(/table(\d+)\.xml$/.exec(b)![1]));
  const out: { name: string; columns: string[]; part: string }[] = [];
  for (const p of parts) {
    const x = await zip.file(p)!.async("string");
    const name = un(/<table [^>]*?\bname="([^"]*)"/.exec(x)?.[1] ?? "");
    const columns = [...x.matchAll(/<tableColumn\b[^>]*?\bname="([^"]*)"/g)].map((m) => un(m[1]));
    out.push({ name, columns, part: p });
  }
  return out;
}

/** the tables of one sheet, in the order the sheet lists them */
async function sheetTables(file: string, sheet: string): Promise<string[]> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${sheet}"`));
  if (!tag) return [];
  const rid = /r:id="([^"]+)"/.exec(tag)![1];
  const rels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const rel = [...rels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
  const path = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  const sheetXml = await zip.file(path)!.async("string");
  const sheetRels = path.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  const srels = await zip.file(sheetRels)!.async("string");
  const byRid = new Map<string, string>();
  for (const m of srels.matchAll(/<Relationship Id="([^"]+)"[^>]*?Target="\.\.\/tables\/(table\d+\.xml)"/g)) byRid.set(m[1], `xl/tables/${m[2]}`);
  const names: string[] = [];
  for (const m of sheetXml.matchAll(/<tablePart r:id="([^"]+)"\/>/g)) {
    const part = byRid.get(m[1]);
    if (!part) continue;
    const x = await zip.file(part)!.async("string");
    names.push(un(/<table [^>]*?\bname="([^"]*)"/.exec(x)?.[1] ?? ""));
  }
  return names;
}

mkdirSync(at("output"), { recursive: true });
copyFileSync(TEMPLATE, WORK);
const built = BuildKpiTables(MACHINES);

say(`\nthe template's own ${KPI_SHEET}: ${(await sheetTables(WORK, KPI_SHEET)).join(", ") || "no sheet"}`);
const first = await WriteKpiTablesIntoWorkbook(WORK, KPI_SHEET, built.tables);
check("the first write replaces the template's old KPI tables", first.skipped !== true, `${first.tables.length} tables written`);
const afterFirst = await sheetTables(WORK, KPI_SHEET);
check("the sheet holds exactly his three tables", afterFirst.join(",") === "KPI,KPI_Parts,KPI_Parameters", afterFirst.join(", "));

const h1 = hash(WORK);
const second = await WriteKpiTablesIntoWorkbook(WORK, KPI_SHEET, built.tables);
check("a run over a workbook that already has the sheet writes nothing", second.skipped === true, second.skipped ? "skipped" : "written again");
check("the sheet is left exactly as it was", hash(WORK) === h1, hash(WORK) === h1 ? "the file is byte for byte the same" : "the file changed");

const all = await tablesOf(WORK);
const suffixed = all.filter((t) => /\s\d+$/.test(t.name));
check("no table of the workbook carries a number suffix", suffixed.length === 0, suffixed.map((t) => `${t.name} (${t.part})`).join(", ") || "none");
const kpiNames = all.filter((t) => /^KPI/.test(t.name)).map((t) => t.name);
const dups = kpiNames.filter((n, i) => kpiNames.indexOf(n) !== i);
check("no KPI table name appears twice", dups.length === 0, [...new Set(kpiNames)].join(", "));
const wanted = built.tables.map((t) => t.name);
check("the KPI tables are the ones the run builds", wanted.join(",") === "KPI,KPI_Parts,KPI_Parameters", wanted.join(", "));

// a third run on a workbook where the sheet is right: still nothing
const h2 = hash(WORK);
await WriteKpiTablesIntoWorkbook(WORK, KPI_SHEET, built.tables);
check("and again on the next run", hash(WORK) === h2, "unchanged");

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nREUSE TEST PASSED");
process.exit(failed ? 1 : 0);
