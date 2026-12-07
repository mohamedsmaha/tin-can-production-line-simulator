/* Missing-table test for the workbook writer.
 * Run:  node tests/writer_create_test.ts
 * Takes the template, removes two of the production tables completely (part, relationship, tableParts entry,
 * content-type override and their rows), then runs the real writer and checks that it CREATES them:
 * a real Excel table, in the production sheet, with the builder's columns, placed where nothing else is. */
import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { RunLine, MACHINES, CONFIG } from "../main.ts";
import { BuildProductionTables } from "../Core/ProductionTables.ts";
import type { TimelineEvent } from "../Core/ProductionTables.ts";
import { WriteProductionTables } from "../Core/ProductionWriter.ts";
import { at } from "../Core/Paths.ts";

const SHEET = "DataBase - Production Daily";
const REMOVE = ["Production_Corrective_Maintenance", "Production_Preventive_Maintenance"];
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);

// the base is the workbook of a normal run (the template with its production tables already written once);
// a plant template that never had the tables at all is the same case for the writer
const src = existsSync(at("output/replace1.xlsm")) ? at("output/replace1.xlsm") : at("Templates/replace1.xlsm");
if (!existsSync(src)) throw new Error(`${src} not found`);
mkdirSync("output", { recursive: true });
const work = at("output/tpl_missing_tables.xlsm");
writeFileSync(work, readFileSync(src));
say(`base workbook: ${src}`);

// ---- 1) strip the two tables out of the template, as a template that never had them
{
  const zip = await JSZip.loadAsync(readFileSync(work));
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
  const removed: string[] = [];
  for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
    const x = await text(p);
    const name = /<table [^>]*? name="([^"]+)"/.exec(x)?.[1];
    if (!name || !REMOVE.includes(name)) continue;
    const ref = /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(x)!;
    const hdr = Number(ref[2]), bottom = Number(ref[4]);
    const col1 = ref[1], col2 = ref[3];
    const ridTable = [...rels.matchAll(/<Relationship [^>]*?\/>/g)].map((m) => m[0]).find((t) => t.includes(`tables/${p.split("/").pop()}"`))!;
    const trid = /Id="([^"]+)"/.exec(ridTable)![1];
    rels = rels.replace(ridTable, "");
    sheet = sheet.replace(`<tablePart r:id="${trid}"/>`, "");
    sheet = sheet.replace(/<tableParts count="(\d+)"/, (_m, n) => `<tableParts count="${Number(n) - 1}"`);
    ct = ct.replace(new RegExp(`<Override PartName="/${p}"[^>]*/>`), "");
    zip.remove(p);
    // the rows of that table (header and data) go too: this template never had it
    const colNum = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const c1 = colNum(col1), c2 = colNum(col2);
    sheet = sheet.replace(/<row r="(\d+)"[^>]*>[\s\S]*?<\/row>/g, (row, r: string) => {
      const n = Number(r);
      if (n < hdr || n > bottom) return row;
      const cells = [...row.matchAll(/<c r="([A-Z]+)\d+"/g)].map((m) => colNum(m[1]));
      return cells.every((c) => c >= c1 && c <= c2) ? "" : row;
    });
    removed.push(`${name} (${ref[1]}${hdr}:${col2}${bottom})`);
  }
  zip.file(sheetPath, sheet);
  zip.file(relsPath, rels);
  zip.file("[Content_Types].xml", ct);
  writeFileSync(work, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 4 } }));
  {
    const cn = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    let m = 0;
    for (const c of sheet.matchAll(/<c r="([A-Z]+)\d+"/g)) m = Math.max(m, cn(c[1]));
    for (const c of sheet.matchAll(/<mergeCell ref="[A-Z]+\d+:([A-Z]+)\d+"/g)) m = Math.max(m, cn(c[1]));
    (globalThis as any).__usedColBefore = m;
    say(`the sheet used columns up to ${m} before the write`);
  }
  say(`removed from the template: ${removed.join(", ")}`);
  check("the two tables are really gone from the template", removed.length === REMOVE.length, `${removed.length} of ${REMOVE.length} removed`);
}

// ---- 2) run the writer on that template
const report = RunLine({ 4: { CuppingPressData: "F-013" } }, CONFIG.buffers, 10);
const timeline: TimelineEvent[] = [
  { startMinute: 180, endMinute: 240, machine: "CuppingPressData", kind: "failure", scenarioId: "F-013" },
  { startMinute: 300, endMinute: 330, machine: "CuppingPressData", kind: "corrective", scenarioId: "CM-019" },
  { startMinute: 400, endMinute: 460, machine: "BodyMakerData", kind: "preventive", scenarioId: "PM-020" },
];
const res = await WriteProductionTables(report, timeline, CONFIG.start, MACHINES, work);
if (!res) throw new Error("the writer returned nothing");
const made = res.tables.filter((t) => t.created);
say(`tables written: ${res.tables.map((t) => `${t.name}${t.created ? " (CREATED)" : ""} ${t.ref}`).join(", ")}`);
check("the two missing tables were created, the others were filled as before", made.length === REMOVE.length && res.tables.filter((t) => !t.created).length === res.tables.length - REMOVE.length,
  `${made.length} created, ${res.tables.length - made.length} filled in place`);

// ---- 3) the file itself: part, relationship, content type, tableParts, header cells
{
  const zip = await JSZip.loadAsync(readFileSync(work));
  const names = Object.keys(zip.files);
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const wbRels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${SHEET}"`))!;
  const rid = /r:id="([^"]+)"/.exec(tag)![1];
  const rel = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
  const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  const sheet = await zip.file(sheetPath)!.async("string");
  const rels = await zip.file(relsPath)!.async("string");
  const ct = await zip.file("[Content_Types].xml")!.async("string");
  const parts = Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q));
  const tableXml = await Promise.all(parts.map(async (p) => ({ p, x: await zip.file(p)!.async("string") })));
  const newOnes = tableXml.filter((t) => REMOVE.some((n) => t.x.includes(`name="${n}"`)));
  check("each created table has its own part in xl/tables", newOnes.length === REMOVE.length, `${newOnes.length} parts: ${newOnes.map((t) => t.p).join(", ")}`);
  check("each part is declared in [Content_Types].xml", newOnes.every((t) => ct.includes(`PartName="/${t.p}"`)), `${newOnes.filter((t) => ct.includes(`PartName="/${t.p}"`)).length} of ${newOnes.length}`);
  const tableRels = [...rels.matchAll(/<Relationship [^>]*Type="[^"]*\/table"[^>]*\/>/g)].map((m) => m[0]);
  check("each part has a relationship from the sheet", newOnes.every((t) => tableRels.some((r) => r.includes(t.p.split("/").pop()!))),
    `${tableRels.length} table relationships in the sheet`);
  const tp = /<tableParts count="(\d+)">([\s\S]*?)<\/tableParts>/.exec(sheet);
  check("the sheet lists the new tables in tableParts", !!tp && Number(tp[1]) === tableRels.length && tp[2].includes("tablePart"),
    tp ? `tableParts count ${tp[1]}, ${[...tp[2].matchAll(/<tablePart /g)].length} entries` : "no tableParts element");

  // placement: no overlap with anything on THIS sheet, and the header row holds the builder's column names
  const rect = (r: string) => { const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(r)!; const cn = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); return { c1: cn(m[1]), c2: cn(m[3]), r1: Number(m[2]), r2: Number(m[4]) }; };
  const onThisSheet = new Set([...rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
  const all = tableXml.filter((t) => onThisSheet.has(t.p)).map((t) => ({ name: /<table [^>]*? name="([^"]+)"/.exec(t.x)![1], ...rect(/<table [^>]*? ref="([^"]+)"/.exec(t.x)![1]) }));
  let overlaps = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.c1 <= b.c2 && b.c1 <= a.c2 && a.r1 <= b.r2 && b.r1 <= a.r2) { overlaps++; say(`    overlap: ${a.name} and ${b.name}`); }
  }
  check("no created table overlaps another table", overlaps === 0, `${all.length} tables, ${overlaps} overlapping pairs`);
  const merges = [...sheet.matchAll(/<mergeCell ref="([A-Z]+\d+:[A-Z]+\d+)"\/>/g)].map((m) => rect(m[1]));
  const hits = all.filter((t) => merges.some((m) => t.c1 <= m.c2 && m.c1 <= t.c2 && t.r1 <= m.r2 && m.r1 <= t.r2));
  check("no created table overlaps a merged range", hits.length === 0, `${merges.length} merged ranges in the sheet, ${hits.length} collisions`);
  const usedCol = (globalThis as any).__usedColBefore as number;
  const newCols = all.filter((t) => REMOVE.includes(t.name));
  check("every created table sits to the right of the last column the sheet used", newCols.every((t) => t.c1 > usedCol),
    `the sheet used columns up to ${usedCol}; the created tables start at ${newCols.map((t) => t.c1).join(" and ")}`);
  check("and to the right of every other table", newCols.every((t) => all.filter((o) => !REMOVE.includes(o.name)).every((o) => t.c1 > o.c2)),
    `rightmost edge of the other tables ${Math.max(...all.filter((o) => !REMOVE.includes(o.name)).map((o) => o.c2))}`);
  for (const t of newOnes) {
    const name = /<table [^>]*? name="([^"]+)"/.exec(t.x)![1];
    const cols = [...t.x.matchAll(/<tableColumn id="\d+" name="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    const r = rect(/<table [^>]*? ref="([^"]+)"/.exec(t.x)![1]);
    const colName = (n: number) => { let x = ""; while (n > 0) { const m = (n - 1) % 26; x = String.fromCharCode(65 + m) + x; n = Math.floor((n - 1) / 26); } return x; };
    const hdrCells = cols.map((_c, i) => {
      const col = colName(r.c1 + i);
      const m = new RegExp(`<c r="${col}${r.r1}"[^>]*>(?:<is><t[^>]*>([^<]*)</t></is>|<v>(\\d+)</v>)</c>`).exec(sheet);
      return m ? (m[1] ?? `#${m[2]}`) : null;
    });
    const ok = cols.every((c, i) => hdrCells[i] === c);
    check(`the header row of ${name} holds its column names`, ok, `${cols.length} columns at row ${r.r1}: ${cols.join(" | ")}`);
    check(`${name} keeps the header row of the other tables`, r.r1 === Math.min(...all.filter((o) => o.name !== name).map((o) => o.r1)), `row ${r.r1}`);
    check(`${name} has ${r.r2 - r.r1} rows (header + data)`, r.r2 > r.r1, `rows ${r.r1}..${r.r2}`);
  }
}
say("");
say(failed === 0 ? "MISSING-TABLE TEST PASSED" : `${failed} CHECK(S) FAILED`);
if (failed) process.exitCode = 1;
