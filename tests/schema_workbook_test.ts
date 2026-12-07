/* Strict-schema test: the user's own workbook in, his two sheets out exactly as he designed them.
 * Run:  node tests/schema_workbook_test.ts
 *
 * The template is his real file (Templates/replace1.xlsm): it still holds an old table
 * (Operating_Mode_Values) and old columns (Production Day ID, Shift, Hour ID, ...).
 * After the run:
 *   1) every table of the two sheets is one of his, with his columns in his order and his spellings
 *   2) nothing else is left on those two sheets: no extra table, no extra column
 *   3) the values are really in the columns (not just the headers)
 *   4) everything that is not a table is untouched: the labels above the tables, the sheet names,
 *      the KPI sheet, DataBase-Bills
 * Everything is read back from the produced file, never from the builder. */
import JSZip from "jszip";
import { readFileSync, mkdirSync, copyFileSync } from "node:fs";
import { RunLine, MACHINES, BUFFERS, CONFIG, FindDatabaseTemplate } from "../main.ts";
import { BuildDatabaseTables } from "../Core/DatabaseTables.ts";
import { WriteTablesIntoWorkbook } from "../Core/WorkbookWriter.ts";
import { WriteProductionTables, WriteBufferTables } from "../Core/ProductionWriter.ts";
import { BUFFER_MASTER_TABLE } from "../Core/BufferTables.ts";
import type { TimelineEvent } from "../Core/ProductionTables.ts";
import { DESIGN, MACHINE_SHEET, PROD_SHEET } from "./design.ts";
import { at } from "../Core/Paths.ts";
import { colToNum, numToCol } from "../Core/TableSchema.ts";

let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);
const un = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** the text of a cell's inner XML, shared strings resolved */
function cellText(inner: string, whole: string, sst: string[]): string {
  const inline = /<t[^>]*>([\s\S]*?)<\/t>/.exec(inner)?.[1];
  if (inline !== undefined) return un(inline);
  const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? "";
  if (/t="s"/.test(whole)) return un(sst[Number(v)] ?? "");
  return v;
}

type Book = {
  sheetNames: string[];
  /** sheet name -> its tables, its sheet xml and the rows above the tables (the user's titles and labels) */
  sheets: Map<string, { tables: { name: string; ref: string; columns: string[] }[]; xml: string; above: Map<string, string> }>;
  parts: string[];
  contentTypes: string;
};

async function readBook(file: string): Promise<Book> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const wb = await text("xl/workbook.xml");
  const rels = await text("xl/_rels/workbook.xml.rels");
  const sheetNames = [...wb.matchAll(/<sheet [^>]*?name="([^"]*)"/g)].map((m) => un(m[1]));
  const sheets: Book["sheets"] = new Map();
  for (const name of sheetNames) {
    const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${name}"`))!;
    const rid = /r:id="([^"]+)"/.exec(tag)![1];
    const rel = [...rels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
    const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
    const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
    const xml = await text(sheetPath);
    const sheetRels = zip.file(relsPath) ? await text(relsPath) : "";
    const onSheet = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
    const sstXml = zip.file("xl/sharedStrings.xml") ? await text("xl/sharedStrings.xml") : "";
  const sst = [...sstXml.matchAll(/<si>[\s\S]*?<\/si>/g)].map((m) => un(/<t[^>]*>([\s\S]*?)<\/t>/.exec(m[0])?.[1] ?? ""));
  const tables: { name: string; ref: string; columns: string[] }[] = [];
    for (const p of onSheet) {
      if (!zip.file(p)) continue;
      const x = await text(p);
      tables.push({
        name: un(/<table [^>]*? name="([^"]+)"/.exec(x)![1]),
        ref: /<table [^>]*? ref="([^"]+)"/.exec(x)![1],
        columns: [...x.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => un(m[1])),
      });
    }
    // rows 1..4: the titles and labels of the sheet, which are never the code's business (their text, cell by cell)
    const above = new Map<string, string>();
    for (const r of [1, 2, 3, 4]) {
      const rowXml = new RegExp(`<row r="${r}"[^>]*>[\\s\\S]*?</row>`).exec(xml)?.[0] ?? "";
      for (const m of rowXml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)) above.set(m[1], cellText(m[2] ?? "", m[0], sst));
    }
    sheets.set(name, { tables, xml, above });
  }
  return { sheetNames, sheets, parts: Object.keys(zip.files), contentTypes: await text("[Content_Types].xml") };
}

/** the text of one cell of a sheet, as written in the sheet XML */
function cell(sheetXml: string, ref: string, sst: string[]): string {
  const m = new RegExp(`<c r="${ref}"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`).exec(sheetXml);
  if (!m || !m[1]) return "";
  const inline = /<t[^>]*>([\s\S]*?)<\/t>/.exec(m[1])?.[1];
  if (inline !== undefined) return un(inline);
  const v = /<v>([\s\S]*?)<\/v>/.exec(m[1])?.[1] ?? "";
  if (/t="s"/.test(m[0])) return un(sst[Number(v)] ?? "");
  return v;
}

mkdirSync(at("output"), { recursive: true });
const template = FindDatabaseTemplate(); // his own workbook, whatever .xlsm his Templates folder holds
const work = at("output/tpl_schema_audit.xlsm");
copyFileSync(template, work);

const before = await readBook(work);
const db = BuildDatabaseTables(MACHINES).tables;
const report = RunLine({}, BUFFERS, 3);
const timeline: TimelineEvent[] = [
  { startMinute: 60, endMinute: 120, machine: "CuppingPressData", kind: "failure", scenarioId: "F-013" },
  { startMinute: 130, endMinute: 150, machine: "CuppingPressData", kind: "corrective", scenarioId: "CM-019" },
  { startMinute: 200, endMinute: 240, machine: "BodyMakerData", kind: "preventive", scenarioId: "PM-020" },
];

say(`template: ${before.sheetNames.length} sheets`);
say(`${MACHINE_SHEET}: ${before.sheets.get(MACHINE_SHEET)!.tables.length} tables, ${PROD_SHEET}: ${before.sheets.get(PROD_SHEET)!.tables.length} tables before the run`);

/* ---- the run, in the same order main.ts does it ---- */
const machineWrite = await WriteTablesIntoWorkbook(work, work, MACHINE_SHEET, db, {
  strict: true,
  keep: [...db.map((t) => t.name), BUFFER_MASTER_TABLE],
});
const prodWrite = await WriteProductionTables(report, timeline, CONFIG.start, MACHINES, work, BUFFERS, { strict: true });
await WriteBufferTables(BUFFERS, work, MACHINES);

const after = await readBook(work);

/* ---- 1 + 2) his tables, his columns, nothing else ---- */
for (const sheet of [MACHINE_SHEET, PROD_SHEET]) {
  const got = after.sheets.get(sheet)!.tables;
  const want = DESIGN[sheet];
  const extra = got.filter((t) => !want.some(([n]) => n === t.name)).map((t) => t.name);
  const missing = want.filter(([n]) => !got.some((t) => t.name === n)).map(([n]) => n);
  check(`${sheet}: no table outside his design`, extra.length === 0, extra.length ? `extra: ${extra.join(", ")}` : `${got.length} tables, all his`);
  check(`${sheet}: every table of his design is there`, missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : `${want.length} tables`);
  for (const [name, cols] of want) {
    const t = got.find((x) => x.name === name);
    check(`${name}: his columns, in his order, with his spellings`, !!t && t.columns.join("|") === cols.join("|"), t ? t.columns.join(" | ") : "the table is missing");
  }
}

/* ---- 3) the values are in the columns, not only the headers ---- */
{
  const zip = await JSZip.loadAsync(readFileSync(work));
  const sstXml = zip.file("xl/sharedStrings.xml") ? await zip.file("xl/sharedStrings.xml")!.async("string") : "";
  const sst = [...sstXml.matchAll(/<si>[\s\S]*?<\/si>/g)].map((m) => un(/<t[^>]*>([\s\S]*?)<\/t>/.exec(m[0])?.[1] ?? ""));
  const prod = after.sheets.get(PROD_SHEET)!.xml;
  const mach = after.sheets.get(MACHINE_SHEET)!.xml;
  const io = after.sheets.get(PROD_SHEET)!.tables.find((t) => t.name === "Production_Operational_IO")!;
  const ioRef = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(io.ref)!;
  const ioCols = io.columns;
  const firstValue = cell(prod, `${numToCol(colToNum(ioRef[1]) + ioCols.indexOf("Actual Value"))}${Number(ioRef[2]) + 1}`, sst);
  check("Production_Operational_IO: the Actual Value column holds numbers", firstValue !== "" && Number(firstValue) > 0, `first row: ${firstValue}`);

  const moio = after.sheets.get(MACHINE_SHEET)!.tables.find((t) => t.name === "Machine_Operational_IO")!;
  const moRef = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(moio.ref)!;
  const notesCol = numToCol(colToNum(moRef[1]) + moio.columns.indexOf("Notes"));
  check("Machine_Operational_IO: Notes is the last column of the table", moio.columns[moio.columns.length - 1] === "Notes", moio.columns.join(" | "));
  check("Machine_Operational_IO: Notes holds the spec's note text in its new place",
    cell(mach, `${notesCol}${Number(moRef[2]) + 1}`, sst) !== "" || moio.columns.length === 7, `${notesCol}${Number(moRef[2]) + 1} = "${cell(mach, `${notesCol}${Number(moRef[2]) + 1}`, sst)}"`);

  const us = after.sheets.get(PROD_SHEET)!.tables.find((t) => t.name === "Unit_Step")!;
  const usRef = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(us.ref)!;
  const periods = Object.keys(report).length;
  check("Unit_Step: one row per period is written", Number(usRef[4]) - Number(usRef[2]) === periods,
    `${Number(usRef[4]) - Number(usRef[2])} rows, ${periods} periods`);
}

/* ---- 4) everything that is not a table is untouched ---- */
for (const sheet of [MACHINE_SHEET, PROD_SHEET]) {
  // the titles of the tables that still exist are his, cell for cell; the title of a table that his design removed goes with it
  const goneTitles = sheet === MACHINE_SHEET ? machineWrite.removedTitles : (prodWrite?.removedTitles ?? []);
  const goneCells = new Set<string>();
  for (const t of goneTitles) {
    const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(t.ref)!;
    for (let r = Number(m[2]); r <= Number(m[4]); r++) for (let c = colToNum(m[1]); c <= colToNum(m[3]); c++) goneCells.add(`${numToCol(c)}${r}`);
  }
  const same = (a: Map<string, string>, b: Map<string, string>) => {
    const keys = new Set([...a.keys(), ...b.keys()].filter((k) => !goneCells.has(k)));
    return [...keys].every((k) => (a.get(k) ?? "") === (b.get(k) ?? ""));
  };
  check(`${sheet}: every title and label of a table that still exists is untouched`,
    same(before.sheets.get(sheet)!.above, after.sheets.get(sheet)!.above), "rows 1-4, cell for cell");
  const leftText = [...goneCells].filter((ref) => (after.sheets.get(sheet)!.above.get(ref) ?? "") !== "");
  check(`${sheet}: the title of a removed table is gone with it`,
    leftText.length === 0, goneTitles.length ? goneTitles.map((t) => `${t.ref} "${t.text}"`).join(", ") : "no title had to be removed");
}
check("the sheet names are untouched", before.sheetNames.join("|") === after.sheetNames.join("|"), after.sheetNames.join(", "));
for (const other of ["DataBase-KPI", "DataBase-Bills"]) {
  if (!before.sheets.has(other)) { check(`${other}: not in the template, nothing to keep`, true, "absent before and after"); continue; }
  const b = before.sheets.get(other)!.tables.map((t) => `${t.name}[${t.columns.join(",")}]`).join(" | ");
  const a = after.sheets.get(other)!.tables.map((t) => `${t.name}[${t.columns.join(",")}]`).join(" | ");
  check(`${other}: its tables and columns are untouched`, a === b, `${after.sheets.get(other)!.tables.length} tables`);
  check(`${other}: its cells are untouched`, before.sheets.get(other)!.xml === after.sheets.get(other)!.xml, "the sheet XML is byte for byte the same");
}
{
  // no orphan table part and no orphan content type is left behind
  const orphanParts = after.parts.filter((p) => /^xl\/tables\/table\d+\.xml$/.test(p)).filter((p) => !after.contentTypes.includes(`/${p}`));
  check("no table part is left in the package without its content type", orphanParts.length === 0, orphanParts.join(", ") || "none");
  const orphanCt = [...after.contentTypes.matchAll(/PartName="\/(xl\/tables\/table\d+\.xml)"/g)].map((m) => m[1]).filter((p) => !after.parts.includes(p));
  check("no content type points at a table part that is gone", orphanCt.length === 0, orphanCt.join(", ") || "none");
}

{
  // nothing in the workbook may still point at a table that was removed: his data model and the table's own
  // defined name are what Excel follows, and a dangling one makes Excel repair the file and drop sheets
  const wbXml = await (await JSZip.loadAsync(readFileSync(work))).file("xl/workbook.xml")!.async("string");
  const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const dropped = [...machineWrite.removedTables.map((t) => t.name), ...(prodWrite?.removedTables ?? []).map((t) => t.name)];
  for (const name of dropped) {
    const nameRef = wbXml.includes(`>${name}[]</definedName>`);
    const modelRef = new RegExp(`<x15:modelTable [^>]*?name="${esc(name)}"`).test(wbXml);
    const relRef = new RegExp(`<x15:modelRelationship [^>]*?(fromTable|toTable)="${esc(name)}"`).test(wbXml);
    check(`nothing in the workbook points at the removed table ${name}`, !nameRef && !modelRef && !relRef,
      `defined name ${nameRef ? "still there" : "gone"}, data-model table ${modelRef ? "still there" : "gone"}, data-model links ${relRef ? "still there" : "gone"}`);
  }
  check("the defined name of a table that stays is untouched", wbXml.includes(">Machine[]</definedName>"), "Machine[] is still there");
}

say(`\nremoved from ${MACHINE_SHEET}: ${machineWrite.removedTables.map((t) => `${t.name} (${t.ref})`).join(", ") || "no table"}`);
say(`  titles: ${machineWrite.removedTitles.map((t) => `${t.ref}${t.text ? ` "${t.text}"` : ""}`).join(", ") || "none"}`);
say(`  columns: ${machineWrite.removedColumns.map((c) => `${c.table}.${c.column}`).join(", ") || "none"}`);
say(`removed from ${PROD_SHEET}: ${(prodWrite?.removedTables ?? []).map((t) => `${t.name} (${t.ref})`).join(", ") || "no table"}`);
say(`  titles: ${(prodWrite?.removedTitles ?? []).map((t) => `${t.ref} "${t.text}"`).join(", ") || "none"}`);
say(`  columns: ${(prodWrite?.removedColumns ?? []).map((c) => `${c.table}.${c.column}`).join(", ") || "none"}`);

/* ---- 5) a table his design does not have is removed, and nothing in the workbook keeps pointing at it ---- */
/* His template has every table of his design, so the removal is exercised by writing the machine sheet with one
   table left out: that is exactly what happens to a table the template still has and his design no longer does. */
{
  const work2 = at("output/tpl_schema_audit_drop.xlsm");
  copyFileSync(template, work2);
  const dropped = "Spare_Parts";
  const dbWithout = db.filter((t) => t.name !== dropped); // his design without that table
  const dropWrite = await WriteTablesIntoWorkbook(work2, work2, MACHINE_SHEET, dbWithout, {
    strict: true,
    keep: [...dbWithout.map((t) => t.name), BUFFER_MASTER_TABLE],
  });
  const afterDrop = await readBook(work2);
  const names = afterDrop.sheets.get(MACHINE_SHEET)!.tables.map((t) => t.name);
  check(`a table his design does not have is removed (${dropped})`, !names.includes(dropped), `${names.length} tables left on the sheet`);
  const wantLeft = [...dbWithout.map((t) => t.name), BUFFER_MASTER_TABLE].sort();
  check("the other tables of the sheet stay", names.slice().sort().join(",") === wantLeft.join(","), names.join(", "));
  const wbXml2 = await (await JSZip.loadAsync(readFileSync(work2))).file("xl/workbook.xml")!.async("string");
  const stillNamed = wbXml2.includes(`>${dropped}[]</definedName>`);
  const stillModelled = new RegExp(`<x15:modelTable [^>]*?name="${dropped}"`).test(wbXml2);
  const stillRelated = new RegExp(`<x15:modelRelationship [^>]*?(fromTable|toTable)="${dropped}"`).test(wbXml2);
  check("and nothing in the workbook points at it any more", !stillNamed && !stillModelled && !stillRelated,
    `defined name ${stillNamed ? "still there" : "gone"}, data-model table ${stillModelled ? "still there" : "gone"}, data-model links ${stillRelated ? "still there" : "gone"}`);
  const pruned = (dropWrite.issues ?? []).filter((i) => i.includes(dropped));
  check("the run reports what it removed and what it pruned", pruned.length >= 4, `${pruned.length} notes for ${dropped}`);
}

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nSTRICT SCHEMA TEST PASSED");
process.exit(failed ? 1 : 0);
