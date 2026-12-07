/* Missing-COLUMN test for the workbook writer.
 * Run:  node tests/column_create_test.ts
 *
 * Case A - the user's real template with two of the table's own columns taken away (the template now holds
 * every column of his design, so the gap is made here): the IO table sits right next to it, so some of the
 * columns have no free cell to go to. The writer must NOT stop and must NOT write over the IO table: what
 * fits is appended, what does not is reported instead of failing.
 *
 * Case B - the same template with the other tables removed: now the columns fit, so they are appended
 * to the table itself and its ref is widened, and no companion table is created.
 */
import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { RunLine, MACHINES, CONFIG, FindDatabaseTemplate } from "../main.ts";
import { BuildProductionTables } from "../Core/ProductionTables.ts";
import type { TimelineEvent } from "../Core/ProductionTables.ts";
import { WriteProductionTables } from "../Core/ProductionWriter.ts";
import { at } from "../Core/Paths.ts";

const SHEET = "DataBase - Production Daily";
const TABLE = "Production_Operating_Modes";
// the columns the code writes now (his design, 6:53am): taken from the builder itself, never typed here
const WANT_ALL = BuildProductionTables(RunLine({ 4: { CuppingPressData: "F-013" } }, CONFIG.buffers, 10),
  [{ startMinute: 180, endMinute: 240, machine: "CuppingPressData", kind: "failure", scenarioId: "F-013" }] as TimelineEvent[],
  CONFIG.start, MACHINES).tables.find((t) => t.name === TABLE)!.columns;
let WANT: string[] = [];
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);
const md5 = (p: string) => createHash("md5").update(readFileSync(p)).digest("hex");

const TEMPLATE = FindDatabaseTemplate();
if (!existsSync(TEMPLATE)) throw new Error(`${TEMPLATE} not found`);
const tplMd5Before = md5(TEMPLATE);
mkdirSync("output", { recursive: true });

const cn = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const rect = (r: string) => { const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(r)!; return { c1: cn(m[1]), c2: cn(m[3]), r1: Number(m[2]), r2: Number(m[4]) }; };

type Tab = { name: string; ref: string; columns: string[]; part: string };
async function readTables(file: string) {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const wbRels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${SHEET}"`))!;
  const rid = /r:id="([^"]+)"/.exec(tag)![1];
  const rel = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
  const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  const sheet = await zip.file(sheetPath)!.async("string");
  const rels = await zip.file(relsPath)!.async("string");
  const onSheet = new Set([...rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
  const tabs: Tab[] = [];
  for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
    if (!onSheet.has(p)) continue;
    const x = await zip.file(p)!.async("string");
    tabs.push({
      name: /<table [^>]*? name="([^"]+)"/.exec(x)![1],
      ref: /<table [^>]*? ref="([^"]+)"/.exec(x)![1],
      columns: [...x.matchAll(/<tableColumn [^>]*? name="([^"]*)"/g)].map((m) => m[1]),
      part: p,
    });
  }
  const merges = [...sheet.matchAll(/<mergeCell ref="([A-Z]+\d+:[A-Z]+\d+)"\/>/g)].map((m) => rect(m[1]));
  const usedCol = (() => { let m = 0; for (const c of sheet.matchAll(/<c r="([A-Z]+)\d+"/g)) m = Math.max(m, cn(c[1])); return m; })();
  const cell = (r: number, col: string): string | undefined => {
    const row = new RegExp(`<row r="${r}"[^>]*>([\\s\\S]*?)</row>`).exec(sheet)?.[1];
    if (!row) return undefined;
    const c = new RegExp(`<c r="${col}${r}"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`).exec(row);
    if (!c) return undefined;
    const body = c[1] ?? "";
    const v = /<v>([^<]*)<\/v>/.exec(body);
    return v ? v[1] : /<t[^>]*>([^<]*)<\/t>/.exec(body)?.[1];
  };
  return { tabs, merges, usedCol, cell };
}

/* His template already holds every column of his design, so the case this test is about is made here: the last
   `n` columns of the table are taken out of the copy (the table column elements, the ref, and their cells). */
async function stripColumns(file: string, tableName: string, n: number): Promise<string[]> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const wbRels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${SHEET}"`))!;
  const rid = /r:id="([^"]+)"/.exec(tag)![1];
  const rel = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
  const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  const rels = await zip.file(relsPath)!.async("string");
  for (const part of [...rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`)) {
    let x = await zip.file(part)!.async("string");
    if (/<table [^>]*? name="([^"]+)"/.exec(x)![1] !== tableName) continue;
    const cols = [...x.matchAll(/<tableColumn [^>]*?\/>/g)].map((m) => m[0]);
    const drop = cols.slice(-n);
    const ref = /ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(x)!;
    const last = cn(ref[3]);
    for (const d of drop) x = x.replace(d, "");
    x = x.replace(/<tableColumns count="(\d+)">/, (_m, c: string) => `<tableColumns count="${Number(c) - n}">`);
    x = x.replace(/ref="[A-Z]+\d+:[A-Z]+\d+"/, `ref="${ref[1]}${ref[2]}:${String.fromCharCode(64 + last - n)}${ref[4]}"`);
    zip.file(part, x);
    let sheet = await zip.file(sheetPath)!.async("string");
    for (let c = last - n + 1; c <= last; c++) {
      const col = String.fromCharCode(64 + c);
      sheet = sheet.replace(new RegExp(`<c r="${col}\\d+"[^>]*?(?:/>|>[\\s\\S]*?</c>)`, "g"), "");
    }
    zip.file(sheetPath, sheet);
    writeFileSync(file, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
    return drop.map((d) => /name="([^"]*)"/.exec(d)![1]);
  }
  return [];
}

const report = RunLine({ 4: { CuppingPressData: "F-013" } }, CONFIG.buffers, 10);
const timeline: TimelineEvent[] = [
  { startMinute: 180, endMinute: 240, machine: "CuppingPressData", kind: "failure", scenarioId: "F-013" },
  { startMinute: 300, endMinute: 330, machine: "CuppingPressData", kind: "corrective", scenarioId: "CM-019" },
];

/* ------------------------------------------------------------------ */
/* A) the user's template as it is: no room next to the table          */
/* ------------------------------------------------------------------ */
say("CASE A - the template as it is: Production_Operating_Modes has 6 columns and the IO table is at P");
const workA = at("output/tpl_missing_columns.xlsm");
writeFileSync(workA, readFileSync(TEMPLATE));
const takenAway = await stripColumns(workA, TABLE, 2);
say(`  taken out of the copy on purpose: ${takenAway.join(", ")}`);
const before = await readTables(workA);
const beforeTable = before.tabs.find((t) => t.name === TABLE)!;
{
  const has = new Set(beforeTable.columns.map((c) => c.trim().toLowerCase()));
  WANT = WANT_ALL.filter((c) => !has.has(c.trim().toLowerCase()));
  say(`  the builder writes ${WANT_ALL.length} columns; this template is missing ${WANT.length}: ${WANT.join(", ") || "nothing"}`);
}
say(`  before: ${TABLE} ${beforeTable.ref} ${beforeTable.columns.length} columns: ${beforeTable.columns.join(", ")}`);
say(`  before: the sheet uses columns up to ${String.fromCharCode(64 + before.usedCol)}`);

const resA = await WriteProductionTables(report, timeline, CONFIG.start, MACHINES, workA);
if (!resA) throw new Error("the writer returned nothing");
say(`  written: ${resA.tables.map((t) => `${t.name} ${t.ref}${(t as any).companion ? ` (+${(t as any).companion.name} ${(t as any).companion.ref})` : ""}`).join(" | ")}`);
const issuesA = existsSync(at("output/production_issues.json")) ? readFileSync(at("output/production_issues.json"), "utf8") : "";

const afterA = await readTables(workA);
const mainA = afterA.tabs.find((t) => t.name === TABLE)!;
const extraA = afterA.tabs.find((t) => t.name === `${TABLE}_Extra`);
check("the run did not stop", true, "the writer returned a result instead of throwing");
check("his own columns stay first and in his own order",
  beforeTable.columns.every((c, i) => mainA.columns[i] === c),
  `${mainA.columns.length} columns: ${mainA.columns.join(", ")}`);
const resTabA = resA.tables.find((t) => t.name === TABLE)! as any;
const addedA: string[] = resTabA.appended ?? [];
/* His template's titles are merged wider than the tables, so the cells right after Production_Operating_Modes
   are not free: the writer must report the columns instead of writing over the title or the IO table. When a
   cell IS free, the column goes inside the table (Case B proves that side). */
const reportedA: string[] = [...((resTabA.notFilled ?? []) as string[]), ...((resTabA.skipped ?? []) as string[])];
check("every missing column either went inside his table or was reported, none was written over anything",
  addedA.every((c) => mainA.columns.includes(c) && WANT.includes(c)) &&
    WANT.every((c) => mainA.columns.includes(c) || reportedA.includes(c)),
  addedA.length ? `added: ${addedA.join(", ")}` : `nothing was added; reported: ${reportedA.join(", ") || "none"}`);
check("no companion table is created any more", !extraA, extraA ? `${extraA.name} ${extraA.ref}` : "none");
check("the table's ref covers every column it now has",
  rect(mainA.ref).c2 - rect(mainA.ref).c1 + 1 === mainA.columns.length, `${mainA.ref} covers ${mainA.columns.length} columns`);
check("the table overlaps no other table",
  afterA.tabs.filter((t) => t !== mainA).every((t) => { const a = rect(mainA.ref); const b = rect(t.ref); return !(a.c1 <= b.c2 && b.c1 <= a.c2 && a.r1 <= b.r2 && b.r1 <= a.r2); }),
  `${afterA.tabs.length} tables on the sheet`);
check("the table overlaps no merged range",
  !afterA.merges.some((m) => { const a = rect(mainA.ref); return a.c1 <= m.c2 && m.c1 <= a.c2 && a.r1 <= m.r2 && m.r1 <= a.r2; }),
  `${afterA.merges.length} merged ranges in the sheet`);
{
  const c = rect(mainA.ref);
  const probe = addedA.filter((w) => w !== "Status").pop();
  let filled = 0;
  if (probe) {
    const col = String.fromCharCode(64 + c.c1 + mainA.columns.indexOf(probe));
    for (let r = c.r1 + 1; r <= c.r2; r++) if (afterA.cell(r, col) !== undefined && afterA.cell(r, col) !== "") filled++;
  }
  check("the columns that were added are filled on every row", !probe || filled === c.r2 - c.r1, probe ? `${filled} of ${c.r2 - c.r1} data rows have ${probe}` : "nothing was added");
}
{
  // the table next to it keeps its own columns, in its own order; the writer only appends the columns the
  // code writes for that table and the template does not have - it never renames or reorders his columns
  const ioBefore = before.tabs.find((t) => t.name === "Production_Operational_IO")!;
  const ioAfter = afterA.tabs.find((t) => t.name === "Production_Operational_IO")!;
  const ioWant = BuildProductionTables(report, timeline, CONFIG.start, MACHINES).tables.find((t) => t.name === "Production_Operational_IO")!.columns;
  const addedIo = ioAfter.columns.slice(ioBefore.columns.length);
  check("the table that was next to it keeps its own columns and only gains the code's missing ones",
    ioBefore.columns.every((c, i) => ioAfter.columns[i] === c) && addedIo.every((c) => ioWant.some((w) => w.toLowerCase() === c.toLowerCase())),
    `${ioAfter.ref} ${ioAfter.columns.join(", ")}`);
}
{
  // the columns that had no free cell are reported, not silently dropped
  const notWritten = WANT.filter((w) => !mainA.columns.includes(w));
  const reported = [...((resTabA.notFilled ?? []) as string[]), ...((resTabA.skipped ?? []) as string[])];
  const inFile = notWritten.every((w) => issuesA.includes(`"${w}"`));
  check("the columns with no free cell are reported, not silently dropped",
    notWritten.every((w) => reported.includes(w)) || inFile,
    notWritten.length ? `not written: ${notWritten.join(", ")} | writer says: ${reported.join(", ") || "none"} | in production_issues.json: ${inFile}` : "every missing column fitted");
}

/* the run after this one: nothing is added twice */
{
  const resA2 = await WriteProductionTables(report, timeline, CONFIG.start, MACHINES, workA);
  const afterA2 = await readTables(workA);
  const mainA2 = afterA2.tabs.find((t) => t.name === TABLE)!;
  check("a second run adds no column and creates no table",
    mainA2.columns.join("|") === mainA.columns.join("|") && !afterA2.tabs.find((t) => t.name.startsWith(`${TABLE}_Extra`)),
    `${afterA2.tabs.length} tables, ${mainA2.columns.length} columns`);
  check("the second run wrote no duplicate rows", !!resA2 && resA2.tables.find((t) => t.name === TABLE)!.rows === rect(mainA.ref).r2 - rect(mainA.ref).r1,
    `rows written ${resA2!.tables.find((t) => t.name === TABLE)!.rows}`);
}

/* ------------------------------------------------------------------ */
/* B) the same template with the IO table gone: the columns fit        */
/* ------------------------------------------------------------------ */
say("CASE B - the same template with the space next to the table freed, so the columns fit");
const workB = at("output/tpl_columns_fit.xlsm");
writeFileSync(workB, readFileSync(TEMPLATE));
await stripColumns(workB, TABLE, 2);
{
  // keep only the three tables that do not sit in columns O.. and strip every cell / merge to the right of
  // column N: that is a template in which the missing columns have room next to the table
  const KEEP = new Set(["Production_Operating_Modes", "Production_Day", "Production_Shifts"]);
  const FREE_FROM = 15; // column O
  const zip = await JSZip.loadAsync(readFileSync(workB));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const wb = await text("xl/workbook.xml");
  const wbRels = await text("xl/_rels/workbook.xml.rels");
  const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${SHEET}"`))!;
  const rid = /r:id="([^"]+)"/.exec(tag)![1];
  const rel = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
  const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  let sheet = await text(sheetPath);
  let rels = await text(relsPath);
  let ct = await text("[Content_Types].xml");
  for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
    const x = await text(p);
    const name = /<table [^>]*? name="([^"]+)"/.exec(x)?.[1] ?? "";
    if (KEEP.has(name)) continue;
    const relTag = [...rels.matchAll(/<Relationship [^>]*?\/>/g)].map((m) => m[0]).find((t) => t.includes(`tables/${p.split("/").pop()}"`));
    if (!relTag) continue; // a table that belongs to another sheet
    const trid = /Id="([^"]+)"/.exec(relTag)![1];
    rels = rels.replace(relTag, "");
    sheet = sheet.replace(`<tablePart r:id="${trid}"/>`, "").replace(/<tableParts count="(\d+)"/, (_m, n) => `<tableParts count="${Number(n) - 1}"`);
    ct = ct.replace(new RegExp(`<Override PartName="/${p}"[^>]*/>`), "");
    zip.remove(p);
  }
  // every cell and merge in column O and to the right of it goes
  sheet = sheet.replace(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g, (whole: string, rs: string, body: string) => {
    if (Number(rs) < 5) return whole;
    const kept = body.replace(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, (c: string, col: string) => (cn(col) >= FREE_FROM ? "" : c));
    return kept === body ? whole : whole.replace(body, kept);
  });
  sheet = sheet.replace(/<mergeCells count="(\d+)">([\s\S]*?)<\/mergeCells>/, (_m, _n, inner: string) => {
    const keep = [...inner.matchAll(/<mergeCell ref="[A-Z]+\d+:[A-Z]+\d+"\/>/g)].map((m) => m[0]).filter((m) => cn(/:([A-Z]+)/.exec(m)![1]) < FREE_FROM);
    return `<mergeCells count="${keep.length}">${keep.join("")}</mergeCells>`;
  });
  zip.file(sheetPath, sheet); zip.file(relsPath, rels); zip.file("[Content_Types].xml", ct);
  writeFileSync(workB, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 4 } }));
}
const resB = await WriteProductionTables(report, timeline, CONFIG.start, MACHINES, workB);
const afterB = await readTables(workB);
const mainB = afterB.tabs.find((t) => t.name === TABLE)!;
const extraB = afterB.tabs.find((t) => t.name.startsWith(`${TABLE}_Extra`));
say(`  written: ${resB!.tables.map((t) => `${t.name} ${t.ref}`).join(" | ")}`);
check("with room available the columns go INSIDE the table, as asked",
  WANT.every((w) => mainB.columns.includes(w)), `${mainB.ref} ${mainB.columns.length} columns: ${mainB.columns.join(", ")}`);
check("the table's ref was widened to cover them",
  rect(mainB.ref).c2 - rect(mainB.ref).c1 + 1 === mainB.columns.length, `ref ${mainB.ref} covers ${mainB.columns.length} columns`);
check("no companion table is created when the columns fit", !extraB, extraB ? extraB.name : "none");
{
  const c = rect(mainB.ref);
  const probe = WANT.filter((w) => w !== "Status").pop() ?? WANT[WANT.length - 1];
  const col = String.fromCharCode(64 + c.c1 + mainB.columns.indexOf(probe));
  let filled = 0;
  for (let r = c.r1 + 1; r <= c.r2; r++) if (afterB.cell(r, col) !== undefined && afterB.cell(r, col) !== "") filled++;
  check("the appended columns are filled on every row", filled === c.r2 - c.r1, `${filled} of ${c.r2 - c.r1} data rows have ${probe}`);
}

/* ------------------------------------------------------------------ */
/* C) the user's template itself was never written to                  */
/* ------------------------------------------------------------------ */
check("the template file is untouched", md5(TEMPLATE) === tplMd5Before, `md5 ${tplMd5Before}`);

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nMISSING-COLUMN TEST PASSED");
process.exit(failed ? 1 : 0);
