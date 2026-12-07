/* Template-robustness test for the database writer (Core/WorkbookWriter.ts).
 * Run:  node tests/template_create_test.ts
 * The template must only supply what it has: the writer creates whatever is missing instead of throwing.
 *   1) a workbook with none of the sheets and none of the tables  -> sheet + all 12 tables created
 *   2) a real template with two tables removed                    -> those two created, the rest filled as before
 *   3) a real template with a renamed column                      -> the code's column is added to the table and filled
 * Every case is read back from the produced file, not from the builder. */
import JSZip from "jszip";
import ExcelJS from "exceljs";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { MACHINES } from "../main.ts";
import { BuildDatabaseTables } from "../Core/DatabaseTables.ts";
import { WriteTablesIntoWorkbook } from "../Core/WorkbookWriter.ts";
import { at } from "../Core/Paths.ts";

const SHEET = "DataBase-Machine";
const tables = BuildDatabaseTables(MACHINES).tables;
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);

const un = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** everything this test needs to know about a produced workbook */
async function readBack(file: string) {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const wb = await text("xl/workbook.xml");
  const rels = await text("xl/_rels/workbook.xml.rels");
  const ct = await text("[Content_Types].xml");
  const sheetNames = [...wb.matchAll(/<sheet [^>]*?name="([^"]*)"/g)].map((m) => un(m[1]));
  const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${SHEET}"`));
  if (!tag) return { sheetNames, sheet: "", tables: [] as { name: string; ref: string; columns: string[]; style: string }[], ct, rels, missingParts: [] as string[] };
  const rid = /r:id="([^"]+)"/.exec(tag)![1];
  const rel = [...rels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
  const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  const sheet = await text(sheetPath);
  const sheetRels = zip.file(relsPath) ? await text(relsPath) : "";
  const onSheet = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
  const out: { name: string; ref: string; columns: string[]; style: string }[] = [];
  const missingParts: string[] = [];
  for (const p of onSheet) {
    if (!zip.file(p)) { missingParts.push(p); continue; }
    const x = await text(p);
    out.push({
      name: un(/<table [^>]*? name="([^"]+)"/.exec(x)![1]),
      ref: /<table [^>]*? ref="([^"]+)"/.exec(x)![1],
      columns: [...x.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => un(m[1])),
      style: /<tableStyleInfo name="([^"]+)"/.exec(x)?.[1] ?? "",
    });
  }
  return { sheetNames, sheet, tables: out, ct, rels, missingParts };
}

/** the cells of one column of a sheet, as written in the sheet XML */
function columnCells(sheet: string, col: string) {
  const out: string[] = [];
  for (const m of sheet.matchAll(new RegExp(`<c r="${col}(\\d+)"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`, "g"))) {
    const v = /<t[^>]*>([\s\S]*?)<\/t>/.exec(m[2] ?? "")?.[1] ?? /<v>([\s\S]*?)<\/v>/.exec(m[2] ?? "")?.[1] ?? "";
    out.push(`${col}${m[1]}=${un(v)}`);
  }
  return out;
}

mkdirSync(at("output"), { recursive: true });
// the shipped template, always: output/replace1.xlsm is the output of a run and already carries the code's tables
const real = at("Templates/TinCan-ready-with-macros.xlsm");
say(`machines ${MACHINES.length}, ${tables.length} database tables`);

/* ---- 1) a workbook with nothing the code needs: no sheet, no tables ---- */
{
  const bare = at("output/tpl_bare.xlsx");
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Sheet1");
  await book.xlsx.writeFile(bare);
  const out = at("output/tpl_bare_out.xlsx");
  const res = await WriteTablesIntoWorkbook(bare, out, SHEET, tables);
  const rb = await readBack(out);
  say(`\n1) bare workbook: ${res.tables.length} tables written`);
  check("the sheet is created when the template has none", rb.sheetNames.includes(SHEET), rb.sheetNames.join(", "));
  check("every table is created, none is missing", res.tables.length === tables.length && res.tables.every((t) => t.created), res.tables.map((t) => t.name).join(", "));
  check("the produced file has a real table part for each of them", rb.tables.length === tables.length && rb.missingParts.length === 0, `${rb.tables.length} table parts on the sheet, ${rb.missingParts.length} broken`);
  check("each table part carries the code's columns", tables.every((t) => {
    const got = rb.tables.find((x) => x.name === t.name);
    return !!got && got.columns.join("|") === t.columns.join("|");
  }), rb.tables.map((x) => `${x.name}(${x.columns.length})`).join(", "));
  check("each table part has as many rows as the builder", tables.every((t) => {
    const got = rb.tables.find((x) => x.name === t.name)!;
    const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(got.ref)!;
    return Number(m[4]) - Number(m[2]) === t.rows.length;
  }), tables.map((t) => `${t.name} ${t.rows.length}`).join(", "));
  check("the created tables carry a table style (a workbook without the user's Sabry style gets a built-in one)",
    rb.tables.every((x) => x.style === "Sabry" || x.style === "TableStyleMedium2"), [...new Set(rb.tables.map((x) => x.style))].join(","));
  check("every table part is declared in [Content_Types].xml", rb.tables.every((x) => new RegExp(`PartName="/xl/tables/table\\d+\\.xml"`).test(rb.ct)), `${(rb.ct.match(/PartName="\/xl\/tables\//g) ?? []).length} overrides`);
  check("the tables do not overlap on the sheet", (() => {
    const num = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const r = rb.tables.map((x) => /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(x.ref)!).map((m) => ({ c1: num(m[1]), c2: num(m[3]), r1: Number(m[2]), r2: Number(m[4]) }));
    return r.every((a, i) => r.every((b, j) => i === j || a.c2 < b.c1 || b.c2 < a.c1));
  })(), rb.tables.map((x) => `${x.name} ${x.ref}`).join(", "));
  check("the run says what it created", res.issues.some((i) => i.includes("no such sheet")) && res.issues.filter((i) => i.includes("no such table")).length === tables.length, `${res.issues.length} notes`);
}

/* ---- 2) a real template with two of the database tables taken out ---- */
{
  const work = at("output/tpl_db_missing.xlsm");
  writeFileSync(work, readFileSync(real));
  const REMOVE = ["Machine_IO_Specifications", "Operating_Mode"];
  {
    const zip = await JSZip.loadAsync(readFileSync(work));
    const text = async (p: string) => await zip.file(p)!.async("string");
    const wb = await text("xl/workbook.xml");
    const rels = await text("xl/_rels/workbook.xml.rels");
    const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${SHEET}"`))!;
    const rid = /r:id="([^"]+)"/.exec(tag)![1];
    const rel = [...rels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
    const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
    const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
    let sheet = await text(sheetPath);
    let srels = await text(relsPath);
    let ct = await text("[Content_Types].xml");
    for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
      const x = await text(p);
      const name = /<table [^>]*? name="([^"]+)"/.exec(x)?.[1];
      if (!name || !REMOVE.includes(name)) continue;
      const trid = [...srels.matchAll(/<Relationship [^>]*?\/>/g)].map((m) => m[0]).find((t) => t.includes(`tables/${p.split("/").pop()}"`))!;
      const id = /Id="([^"]+)"/.exec(trid)![1];
      srels = srels.replace(trid, "");
      sheet = sheet.replace(`<tablePart r:id="${id}"/>`, "").replace(/<tableParts count="(\d+)"/, (_m, n) => `<tableParts count="${Number(n) - 1}"`);
      ct = ct.replace(new RegExp(`<Override PartName="/${p}"[^>]*/>`), "");
      zip.remove(p);
      say(`  removed ${name} from the template`);
    }
    zip.file(sheetPath, sheet);
    zip.file(relsPath, srels);
    zip.file("[Content_Types].xml", ct);
    writeFileSync(work, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } }));
  }
  const out = at("output/tpl_db_missing_out.xlsm");
  const res = await WriteTablesIntoWorkbook(work, out, SHEET, tables);
  const rb = await readBack(out);
  say(`2) real template without two tables: ${res.tables.length} tables written`);
  check("the two missing tables are created, not fatal", REMOVE.every((n) => res.tables.find((t) => t.name === n)?.created === true), res.tables.filter((t) => t.created).map((t) => t.name).join(", "));
  check("the tables the template already had are filled, not created again", res.tables.filter((t) => !t.created).length === tables.length - REMOVE.length, `${res.tables.filter((t) => !t.created).length} filled in place`);
  check("all twelve table parts exist in the produced file", tables.every((t) => rb.tables.some((x) => x.name === t.name)) && rb.missingParts.length === 0, `${rb.tables.length} parts on the sheet (the template's own ones included), ${rb.missingParts.length} broken`);
  check("the created ones are real tables with the code's columns", REMOVE.every((n) => {
    const t = tables.find((x) => x.name === n)!;
    const got = rb.tables.find((x) => x.name === n);
    return !!got && got.columns.join("|") === t.columns.join("|") && got.style === "Sabry";
  }), REMOVE.map((n) => `${n}: ${rb.tables.find((x) => x.name === n)?.columns.length} columns`).join(", "));
  check("no table overlaps another after the creation", (() => {
    const num = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const r = rb.tables.map((x) => /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(x.ref)!).map((m) => ({ c1: num(m[1]), c2: num(m[3]), r1: Number(m[2]), r2: Number(m[4]) }));
    return r.every((a, i) => r.every((b, j) => i === j || a.c2 < b.c1 || b.c2 < a.c1));
  })(), rb.tables.map((x) => `${x.name} ${x.ref}`).join(", "));
}

/* ---- 3) a real template whose table lost one of the code's columns ---- */
{
  const work = at("output/tpl_db_column.xlsm");
  writeFileSync(work, readFileSync(real));
  const RENAME = { table: "Machine", from: "Task", to: "Task (old)" };
  {
    const zip = await JSZip.loadAsync(readFileSync(work));
    const text = async (p: string) => await zip.file(p)!.async("string");
    const wb = await text("xl/workbook.xml");
    const rels = await text("xl/_rels/workbook.xml.rels");
    const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${SHEET}"`))!;
    const rid = /r:id="([^"]+)"/.exec(tag)![1];
    const rel = [...rels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
    const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
    let sheet = await text(sheetPath);
    for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
      const x = await text(p);
      if (/<table [^>]*? name="([^"]+)"/.exec(x)?.[1] !== RENAME.table) continue;
      const ref = /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(x)!;
      const x2 = x.replace(`name="${RENAME.from}"`, `name="${RENAME.to}"`);
      zip.file(p, x2);
      // the header cell too, so the template looks like a plant workbook with its own column name
      const colNum = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
      const numCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
      const idx = [...x.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => un(m[1])).indexOf(RENAME.from);
      const col = numCol(colNum(ref[1]) + idx);
      sheet = sheet.replace(new RegExp(`(<c r="${col}${ref[2]}"[^>]*>(?:<is>)?<t[^>]*>)${RENAME.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(</t>)`), `$1${RENAME.to}$2`);
      say(`  renamed ${RENAME.table}.${RENAME.from} -> ${RENAME.to} (column ${col}${ref[2]})`);
    }
    zip.file(sheetPath, sheet);
    writeFileSync(work, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } }));
  }
  const out = at("output/tpl_db_column_out.xlsm");
  const res = await WriteTablesIntoWorkbook(work, out, SHEET, tables);
  const rb = await readBack(out);
  const machine = rb.tables.find((x) => x.name === RENAME.table)!;
  say(`3) real template with a renamed column: ${machine.columns.length} columns in ${RENAME.table}`);
  check("the code's column is added to the table", machine.columns.includes(RENAME.from) && machine.columns.length === tables.find((t) => t.name === RENAME.table)!.columns.length + 1, machine.columns.join(", "));
  check("the template's own column is left alone", machine.columns.includes(RENAME.to), "kept as it was");
  check("the added column is inside the table range", (() => {
    const num = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(machine.ref)!;
    return num(m[3]) - num(m[1]) + 1 === machine.columns.length;
  })(), machine.ref);
  check("the added column is filled with the machine ids", (() => {
    const num = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const numCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
    const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(machine.ref)!;
    const col = numCol(num(m[1]) + machine.columns.indexOf(RENAME.from));
    const cells = columnCells(rb.sheet, col).filter((c) => Number(c.slice(col.length).split("=")[0]) > Number(m[2]));
    const want = tables.find((t) => t.name === RENAME.table)!.rows.map((r) => String(r[tables.find((t) => t.name === RENAME.table)!.columns.indexOf(RENAME.from)]));
    return cells.length === want.length && cells.every((c, i) => c.endsWith("=" + want[i]));
  })(), `${machine.ref}`);
  check("the run says the column was added", res.issues.some((i) => i.includes(RENAME.from) && i.includes("added")), res.issues.filter((i) => i.includes(RENAME.from)).join(" | "));
}

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nTEMPLATE CREATE TEST PASSED");
process.exit(failed ? 1 : 0);
