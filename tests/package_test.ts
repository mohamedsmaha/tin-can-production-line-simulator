/* Package test: the workbook the writers produce must be one Excel accepts.
 * Run:  node tests/package_test.ts
 *
 * Excel checks the package before it shows the file. A part that points at another part that is not
 * there, a table whose range and column list disagree, a string table whose count is not the number of
 * cells pointing at it, a sheet that lost what the rest of the workbook still refers to (the VBA module's
 * code name, a merged title, a table's own id) - Excel offers to repair such a workbook and drops what it
 * cannot place, while LibreOffice opens it without a word. So the checks here are the ones Excel makes.
 *
 * 1) a real run's workbook is built from the template (KPI + database tables) and must have no problem
 * 2) the DataBase-KPI sheet must stay HIS sheet: his code name, his three merged titles, his table ids
 * 3) three broken packages are made on purpose and each one must be caught, so the test fails on a
 *    writer that breaks the package instead of the user finding it in Excel
 */
import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { MACHINES } from "../main.ts";
import { BuildKpiTables } from "../Core/KpiTables.ts";
import { WriteKpiTablesIntoWorkbook } from "../Core/KpiWriter.ts";
import { BuildDatabaseTables } from "../Core/DatabaseTables.ts";
import { WriteTablesIntoWorkbook } from "../Core/WorkbookWriter.ts";
import { CheckPackage, FixSharedStrings } from "../Core/PackageFix.ts";
import { at } from "../Core/Paths.ts";

const KPI_SHEET = "DataBase-KPI";
const DB_SHEET = "DataBase-Machine";
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);

const template = readdirSync("Templates").filter((f) => f.toLowerCase().endsWith(".xlsm")).map((f) => `Templates/${f}`)[0];
if (!template) throw new Error("no .xlsm in Templates/");
mkdirSync("output", { recursive: true });
const work = at("output/package_test.xlsm");
writeFileSync(work, readFileSync(template));
say(`template: ${template}`);

/* ---- 1) the workbook of a real run ---- */
const db = BuildDatabaseTables(MACHINES);
const dbWrite = await WriteTablesIntoWorkbook(work, work, DB_SHEET, db.tables, { strict: true });
const kpi = BuildKpiTables(MACHINES);
const kpiWrite = await WriteKpiTablesIntoWorkbook(work, KPI_SHEET, kpi.tables);
check("the writers ran on the template", dbWrite.tables.length > 0 && kpiWrite.tables.length === 3, `${dbWrite.tables.length} database tables, ${kpiWrite.tables.length} KPI tables`);

const zip = await JSZip.loadAsync(readFileSync(work));
const issues = await CheckPackage(zip);
check("the package has no problem Excel would repair", issues.length === 0, issues.length ? issues.map((i) => `${i.part}: ${i.problem}`).join(" | ") : "every part agrees with every other part");

/* ---- 2) his DataBase-KPI sheet stays his sheet ---- */
const text = async (p: string) => await zip.file(p)!.async("string");
const wb = await text("xl/workbook.xml");
const wbRels = await text("xl/_rels/workbook.xml.rels");
const sheetOf = async (file: string, name: string) => {
  const z = await JSZip.loadAsync(readFileSync(file));
  const w = await z.file("xl/workbook.xml")!.async("string");
  const r = await z.file("xl/_rels/workbook.xml.rels")!.async("string");
  const tag = [...w.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((x) => x.includes(`name="${name}"`))!;
  const id = /r:id="([^"]+)"/.exec(tag)![1];
  const rel = [...r.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((x) => x.includes(`Id="${id}"`))!;
  const p = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  return { path: p, xml: await z.file(p)!.async("string"), rels: await z.file(p.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels"))!.async("string") };
};
const nowSheet = await sheetOf(work, KPI_SHEET);
const tplSheet = await sheetOf(template, KPI_SHEET);
const block = (xml: string, name: string) => new RegExp(`<${name}[\\s\\S]*?</${name}>`).exec(xml)?.[0] ?? "";
check("the KPI sheet keeps its own code name (the VBA project has a module for it)", /<sheetPr[^>]*codeName="([^"]+)"/.test(nowSheet.xml) && /<sheetPr[^>]*codeName="([^"]+)"/.exec(nowSheet.xml)![1] === /<sheetPr[^>]*codeName="([^"]+)"/.exec(tplSheet.xml)![1], /codeName="([^"]+)"/.exec(nowSheet.xml)?.[1] ?? "none");
check("the KPI sheet keeps the merged titles above the tables", block(nowSheet.xml, "mergeCells") === block(tplSheet.xml, "mergeCells") && block(nowSheet.xml, "mergeCells").length > 0, block(nowSheet.xml, "mergeCells") || "no merges");
check("the KPI sheet keeps the titles of row 1", /<row r="1"/.test(nowSheet.xml) && block(nowSheet.xml, "row").includes("t=\"s\"") === block(tplSheet.xml, "row").includes("t=\"s\""), /<row r="1"/.test(nowSheet.xml) ? "row 1 is there" : "row 1 is gone");
check("the KPI sheet keeps his column widths and his view", block(nowSheet.xml, "cols") === block(tplSheet.xml, "cols") && block(nowSheet.xml, "sheetViews") === block(tplSheet.xml, "sheetViews"), "widths and view as in the template");

const ids = async (rels: string) => [...rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => m[1]).sort().join(",");
check("his three KPI table parts are the same parts, not new ones", await ids(nowSheet.rels) === await ids(tplSheet.rels), `${await ids(nowSheet.rels)} | template ${await ids(tplSheet.rels)}`);
const kpiParts = await Promise.all([...nowSheet.rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map(async (m) => await text(`xl/tables/${m[1]}`)));
check("each KPI table keeps its own id", kpiParts.every((x, i) => /id="(\d+)"/.exec(x)![1] === ["2", "6", "7"][i]), kpiParts.map((x) => `/id=${/id="(\d+)"/.exec(x)?.[1] ?? "?"}`).join(", "));
check("the KPI table gained the Group column as its 8th, in his order", /<tableColumn [^>]*name="Group"\/>/.test(kpiParts[0]) && [...kpiParts[0].matchAll(/<tableColumn [^>]*name="([^"]*)"/g)].map((m) => m[1]).join("|") === "KPI ID|KPI Name|Category|Unit|Formula|Description|Aggregation|Group", [...kpiParts[0].matchAll(/<tableColumn [^>]*name="([^"]*)"/g)].map((m) => m[1]).join(", "));
check("no table part is left behind that no sheet points at", !(issues.some((i) => /no sheet points at/.test(i.problem))), "none");

/* ---- 3) a broken package must be caught ---- */
const broken = async (what: string, breakIt: (z: JSZip) => Promise<void>, mustMatch: RegExp) => {
  const z = await JSZip.loadAsync(readFileSync(work));
  await breakIt(z);
  const found = await CheckPackage(z);
  check(`a package with ${what} is caught`, found.some((i) => mustMatch.test(i.problem)), found.length ? found.map((i) => i.problem).slice(0, 2).join(" | ") : "nothing was found");
};
await broken("a wrong string count", async (z) => {
  const sst = await z.file("xl/sharedStrings.xml")!.async("string");
  z.file("xl/sharedStrings.xml", sst.replace(/count="\d+"/, 'count="7"'), { createFolders: false });
}, /count \d+ but the sheets point at it/);
await broken("a table part that is not there", async (z) => {
  const p = [...nowSheet.rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`)[0];
  z.remove(p);
}, /points at a part that is not there/);
await broken("a table whose range and columns disagree", async (z) => {
  const p = [...nowSheet.rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`)[0];
  const x = await z.file(p)!.async("string");
  z.file(p, x.replace(/<tableColumn [^>]*name="Group"\/>/, ""), { createFolders: false });
}, /columns wide and the table lists/);
// the repair every write runs last puts a wrong count back
{
  const z = await JSZip.loadAsync(readFileSync(work));
  const before = await z.file("xl/sharedStrings.xml")!.async("string");
  z.file("xl/sharedStrings.xml", before.replace(/count="\d+"/, 'count="0"'), { createFolders: false });
  const fixed = await FixSharedStrings(z);
  const after = await z.file("xl/sharedStrings.xml")!.async("string");
  check("the repair sets the count to the cells that point at the table", /count="(\d+)"/.exec(after)![1] === String(fixed.count) && fixed.count > 0, `count ${/count="(\d+)"/.exec(after)![1]}, strings ${fixed.uniqueCount}`);
  const still = await CheckPackage(z);
  check("the repaired package has no problem", still.length === 0, still.length ? still.map((i) => i.problem).slice(0, 2).join(" | ") : "clean");
}

/* ---- 4) a workbook that still holds KPI tables of an earlier design ---- */
/*   The writer of the earlier runs deleted the three KPI table parts and made three new ones on every
 *   rebuild (table30-32 -> 33-35 -> 36-38 ...), so a workbook that went through several runs can still
 *   carry parts of a design his sheet no longer has. Excel reads those parts too: one that no sheet
 *   points at, or that sits in the sheet's list while his design has no such table, is what the repair
 *   log calls "Repaired Records: Table from /xl/tables/tableNN.xml part (Table)". */
{
  const w = at("output/package_test_leftover.xlsm");
  writeFileSync(w, readFileSync(work));
  const z = await JSZip.loadAsync(readFileSync(w));
  const kpiPart = (await sheetOf(w, KPI_SHEET)).path;
  const kpiRels = kpiPart.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  const ct0 = await z.file("[Content_Types].xml")!.async("string");
  const rels0 = await z.file(kpiRels)!.async("string");
  const sheet0 = await z.file(kpiPart)!.async("string");
  const ghost = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="%ID%" name="%NAME%" displayName="%NAME%" ref="A5:C6" totalsRowShown="0"><autoFilter ref="A5:C6"/><tableColumns count="3"><tableColumn id="1" name="ID"/><tableColumn id="2" name="Machine ID"/><tableColumn id="3" name="KPI ID"/></tableColumns></table>`;
  // one part the sheet still lists, one part no sheet points at
  z.file("xl/tables/table41.xml", ghost.replace(/%ID%/g, "60").replace(/%NAME%/g, "Machine_KPI"), { createFolders: false });
  z.file("xl/tables/table42.xml", ghost.replace(/%ID%/g, "61").replace(/%NAME%/g, "Ghost_KPI"), { createFolders: false });
  z.file(kpiRels, rels0.replace("</Relationships>", `<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table41.xml"/></Relationships>`), { createFolders: false });
  z.file(kpiPart, sheet0.replace(/<tableParts count="(\d+)">/, (_m, n) => `<tableParts count="${Number(n) + 1}">`).replace("</tableParts>", `<tablePart r:id="rId9"/></tableParts>`), { createFolders: false });
  z.file("[Content_Types].xml", ct0.replace("</Types>", `<Override PartName="/xl/tables/table41.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/><Override PartName="/xl/tables/table42.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>`), { createFolders: false });
  writeFileSync(w, await z.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  const before = await CheckPackage(await JSZip.loadAsync(readFileSync(w)));
  check("a workbook with a leftover KPI table of an earlier design is a broken package", before.length > 0, `${before.length} problem(s)`);

  await WriteKpiTablesIntoWorkbook(w, KPI_SHEET, kpi.tables);
  const after = await CheckPackage(await JSZip.loadAsync(readFileSync(w)));
  const left = await JSZip.loadAsync(readFileSync(w));
  check("the leftover table parts are gone", !left.file("xl/tables/table41.xml") && !left.file("xl/tables/table42.xml"), `${left.file("xl/tables/table41.xml") ? "table41 still there" : "table41 gone"}, ${left.file("xl/tables/table42.xml") ? "table42 still there" : "table42 gone"}`);
  check("the workbook with the leftovers cleaned is a package Excel accepts", after.length === 0, after.length ? after.map((i) => i.problem).slice(0, 2).join(" | ") : "clean");
}

if (failed) { console.log(`\n${failed} CHECK(S) FAILED`); process.exit(1); }
console.log("\nPACKAGE TEST PASSED");
