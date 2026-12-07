import type JSZip from "jszip";

/* ================================================================== */
/* The workbook as a package: the parts must agree with each other.    */
/* Excel checks that before it shows the file and offers to repair a   */
/* workbook that fails, dropping what it cannot place; LibreOffice     */
/* opens the same file without a word, so the checks below run on      */
/* every write and the tests run them on the result of a real run.     */
/* ================================================================== */

const XML_HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n`;

/** how many cells of a sheet point at the shared string table */
async function sharedRefsIn(zip: JSZip, part: string): Promise<number> {
  const buf = await zip.file(part)!.async("nodebuffer");
  const needle = Buffer.from('t="s"');
  let n = 0, at = buf.indexOf(needle);
  while (at >= 0) { n++; at = buf.indexOf(needle, at + needle.length); }
  return n;
}

/**
 * sharedStrings.xml says `count` (cells pointing at it) and `uniqueCount` (the strings it holds).
 * A writer that replaces cells leaves the old count behind, and Excel repairs a string table whose
 * count does not match the sheets. Both numbers are recounted from the parts themselves.
 */
export async function FixSharedStrings(zip: JSZip): Promise<{ count: number; uniqueCount: number; before: number; beforeUnique: number }> {
  const f = zip.file("xl/sharedStrings.xml");
  if (!f) return { count: 0, uniqueCount: 0, before: 0, beforeUnique: 0 };
  const sst = await f.async("string");
  const head = /<sst[^>]*>/.exec(sst)![0];
  const before = Number(/\bcount="(\d+)"/.exec(head)?.[1] ?? 0);
  const beforeUnique = Number(/\buniqueCount="(\d+)"/.exec(head)?.[1] ?? 0);
  let uniqueCount = 0, at = 0;
  for (;;) { const i = sst.indexOf("<si>", at); if (i < 0) break; uniqueCount++; at = i + 4; }
  at = 0;
  for (;;) { const i = sst.indexOf("<si ", at); if (i < 0) break; uniqueCount++; at = i + 4; }
  let count = 0;
  for (const p of Object.keys(zip.files)) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(p) && zip.file(p)) count += await sharedRefsIn(zip, p);
  }
  const newHead = head
    .replace(/\bcount="\d+"/, `count="${count}"`)
    .replace(/\buniqueCount="\d+"/, `uniqueCount="${uniqueCount}"`);
  if (newHead !== head) zip.file("xl/sharedStrings.xml", sst.replace(head, newHead), { createFolders: false });
  return { count, uniqueCount, before, beforeUnique };
}

export type PackageIssue = { part: string; problem: string };

type TableInfo = { part: string; sheet: string; name: string; id: string; ref: string; cols: string[]; head: number; c1: number; c2: number; r2: number };

/**
 * Every rule Excel applies to the package and LibreOffice forgives: a relationship that points at a
 * part that is not there, a part with no content type, a table that no sheet points at, two tables
 * with one id or one name, a table whose range and column list disagree, a header cell that is not
 * the column's name, a filter range that is not the table's range, two tables that overlap, a cell
 * outside its sheet's dimension or out of order, a style or a string index that is not there, a
 * merge range that is not on the sheet, a tableParts list that does not match the relationships.
 */
export async function CheckPackage(zip: JSZip): Promise<PackageIssue[]> {
  const issues: PackageIssue[] = [];
  const add = (part: string, problem: string) => issues.push({ part, problem });
  const names = new Set(Object.keys(zip.files).filter((n) => zip.file(n)));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const colToNum = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const numToCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const dir = (p: string) => p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
  const norm = (base: string, target: string) => {
    const parts = (base ? base.split("/") : []).concat(target.split("/"));
    const out: string[] = [];
    for (const s of parts) { if (!s || s === ".") continue; if (s === "..") out.pop(); else out.push(s); }
    return out.join("/");
  };

  /* content types */
  const ct = await text("[Content_Types].xml");
  const defaults = new Set([...ct.matchAll(/<Default [^>]*Extension="([^"]+)"/g)].map((m) => m[1].toLowerCase()));
  const overrides = new Map([...ct.matchAll(/<Override [^>]*PartName="([^"]+)"[^>]*ContentType="([^"]+)"/g)].map((m) => [m[1].replace(/^\//, ""), m[2]]));
  for (const p of overrides.keys()) if (!names.has(p)) add("[Content_Types].xml", `an override for a part that is not in the package: ${p}`);
  for (const p of names) {
    if (p === "[Content_Types].xml" || p.endsWith("/")) continue;
    if (overrides.has(p)) continue;
    const ext = p.includes(".") ? p.slice(p.lastIndexOf(".") + 1).toLowerCase() : "";
    if (!defaults.has(ext)) add("[Content_Types].xml", `a part with no content type: ${p}`);
  }
  /* every relationship points at a part that is there */
  for (const p of [...names].filter((n) => n.endsWith(".rels"))) {
    const base = dir(dir(p));
    for (const m of (await text(p)).matchAll(/<Relationship [^>]*>/g)) {
      if (/TargetMode="External"/.test(m[0])) continue;
      const t = /Target="([^"]+)"/.exec(m[0])![1];
      const full = t.startsWith("/") ? t.slice(1) : norm(base, t);
      if (!names.has(full)) add(p, `a relationship points at a part that is not there: ${full}`);
    }
  }

  /* workbook, sheets, their parts */
  const wb = await text("xl/workbook.xml");
  const wbRels = new Map([...(await text("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship [^>]*>/g)]
    .map((m) => [/Id="([^"]+)"/.exec(m[0])![1], norm("xl", /Target="([^"]+)"/.exec(m[0])![1])] as [string, string]));
  const sheets = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => ({
    name: /name="([^"]*)"/.exec(m[0])?.[1] ?? "",
    id: /sheetId="(\d+)"/.exec(m[0])?.[1] ?? "",
    rid: /r:id="([^"]+)"/.exec(m[0])?.[1] ?? "",
  }));
  const sheetIds = sheets.map((s) => s.id);
  if (new Set(sheetIds).size !== sheetIds.length) add("xl/workbook.xml", "two sheets with one sheetId");
  const sheetPart = new Map<string, string>();
  for (const s of sheets) {
    const p = wbRels.get(s.rid);
    if (!p || !names.has(p)) add("xl/workbook.xml", `the sheet "${s.name}" points at a part that is not there`);
    else sheetPart.set(s.name, p);
  }

  /* styles and strings */
  const styles = await text("xl/styles.xml");
  const cellXfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles);
  const xfCount = cellXfs ? [...cellXfs[1].matchAll(/<xf\b/g)].length : 0;
  const sst = names.has("xl/sharedStrings.xml") ? await text("xl/sharedStrings.xml") : "";
  const siCount = [...sst.matchAll(/<si[ >]/g)].length;
  const siTexts: string[] = [];
  if (sst) for (const m of sst.matchAll(/<si[^>]*>([\s\S]*?)<\/si>/g)) siTexts.push([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  const sstHead = /<sst[^>]*>/.exec(sst)?.[0] ?? "";
  const sstCount = Number(/\bcount="(\d+)"/.exec(sstHead)?.[1] ?? 0);
  const sstUnique = Number(/\buniqueCount="(\d+)"/.exec(sstHead)?.[1] ?? 0);
  if (sstUnique !== siCount) add("xl/sharedStrings.xml", `uniqueCount ${sstUnique} but the part holds ${siCount} strings`);

  /* the sheets: cells, tables, merges */
  const tables = new Map<string, TableInfo>();
  let refsSeen = 0;
  for (const [sheetName, part] of sheetPart) {
    const xml = await text(part);
    const rows = new Map<number, Map<number, string>>();
    let prevRow = 0, maxRow = 0, maxCol = 0;
    for (const rm of xml.matchAll(/<row ([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = Number(/\br="(\d+)"/.exec(rm[1])?.[1] ?? 0);
      if (!r) add(part, "a row with no r");
      if (r <= prevRow) add(part, `row ${r} is not after row ${prevRow}`);
      prevRow = r; maxRow = Math.max(maxRow, r);
      const cells = new Map<number, string>();
      let prevCol = 0;
      for (const cm of (rm[3] ?? "").matchAll(/<c ([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /r="([A-Z]+)(\d+)"/.exec(cm[1]);
        if (!ref) { add(part, "a cell with no reference"); continue; }
        const c = colToNum(ref[1]);
        if (Number(ref[2]) !== r) add(part, `cell ${ref[1]}${ref[2]} sits in row ${r}`);
        if (c <= prevCol) add(part, `cell ${ref[1]}${ref[2]} is not after column ${numToCol(prevCol)}`);
        prevCol = c; maxCol = Math.max(maxCol, c);
        const st = /\bs="(\d+)"/.exec(cm[1])?.[1];
        if (st !== undefined && Number(st) >= xfCount) add(part, `cell ${ref[1]}${ref[2]} uses style ${st}, the workbook has ${xfCount}`);
        const ty = /\bt="([^"]+)"/.exec(cm[1])?.[1];
        const v = /<v>([\s\S]*?)<\/v>/.exec(cm[3] ?? "")?.[1];
        if (ty === "s" && v !== undefined) {
          refsSeen++;
          if (Number(v) >= siCount) add(part, `cell ${ref[1]}${ref[2]} points at string ${v}, the table holds ${siCount}`);
        }
        if (ty === "inlineStr") {
          for (const tm of (cm[3] ?? "").matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) {
            if (tm[1].length > 32767) add(part, `cell ${ref[1]}${ref[2]} holds ${tm[1].length} characters, Excel stops at 32767`);
          }
        }
        cells.set(c, ty === "s" && v !== undefined ? (siTexts[Number(v)] ?? "") : (/<t[^>]*>([\s\S]*?)<\/t>/.exec(cm[3] ?? "")?.[1] ?? v ?? ""));
      }
      rows.set(r, cells);
    }
    const dim = /<dimension ref="([^"]*)"\/>/.exec(xml)?.[1];
    if (dim) {
      const m = /^[A-Z]+(\d+):([A-Z]+)(\d+)$/.exec(dim);
      if (m && (maxRow > Number(m[3]) || maxCol > colToNum(m[2]))) add(part, `cells outside the dimension ${dim} (rows to ${maxRow}, columns to ${numToCol(maxCol)})`);
    }
    // merged ranges: inside the sheet, and the list's count matches it
    const mc = /<mergeCells([^>]*)>([\s\S]*?)<\/mergeCells>/.exec(xml);
    if (mc) {
      const list = [...mc[2].matchAll(/<mergeCell ref="([^"]+)"/g)].map((m) => m[1]);
      const declared = Number(/count="(\d+)"/.exec(mc[1])?.[1] ?? list.length);
      if (declared !== list.length) add(part, `mergeCells says ${declared} and lists ${list.length}`);
      if (!list.length) add(part, "an empty mergeCells element (Excel expects at least one range or none at all)");
      const ranges: number[][] = [];
      for (const r of list) {
        const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(r);
        if (!m) { add(part, `a merge range that is not a range: ${r}`); continue; }
        ranges.push([colToNum(m[1]), colToNum(m[3]), Number(m[2]), Number(m[4])]);
      }
      for (let i = 0; i < ranges.length; i++) for (let j = i + 1; j < ranges.length; j++) {
        const [a1, b1, r1a, r2a] = ranges[i], [a2, b2, r1b, r2b] = ranges[j];
        if (a1 <= b2 && a2 <= b1 && r1a <= r2b && r1b <= r2a) add(part, `two merged ranges overlap: ${list[i]} and ${list[j]}`);
      }
    }
    // the sheet's own table parts: the list and the relationships agree, and every part is there
    const relsPart = `${dir(part)}/_rels/${part.slice(part.lastIndexOf("/") + 1)}.rels`;
    const sheetRels = names.has(relsPart) ? [...(await text(relsPart)).matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]) : [];
    const tableRel = new Map<string, string>();
    for (const r of sheetRels) {
      if (!/\/table"/.test(r)) continue;
      const id = /Id="([^"]+)"/.exec(r)![1];
      const target = norm(dir(part), /Target="([^"]+)"/.exec(r)![1]);
      tableRel.set(id, target);
      if (!names.has(target)) add(relsPart, `a table relationship points at a part that is not there: ${target}`);
    }
    const tp = /<tableParts([^>]*)>([\s\S]*?)<\/tableParts>/.exec(xml);
    const listed = tp ? [...tp[2].matchAll(/<tablePart r:id="([^"]+)"/g)].map((m) => m[1]) : [];
    if (tp) {
      const declared = Number(/count="(\d+)"/.exec(tp[1])?.[1] ?? listed.length);
      if (declared !== listed.length) add(part, `tableParts says ${declared} and lists ${listed.length}`);
      for (const id of listed) if (!tableRel.has(id)) add(part, `tableParts names ${id}, which the sheet has no relationship for`);
    }
    for (const [id, target] of tableRel) if (!listed.includes(id)) add(part, `the table ${target} has a relationship ${id} that the sheet's tableParts does not list`);
    for (const target of new Set(tableRel.values())) {
      if (!names.has(target)) continue;
      const x = await text(target);
      const head = /<table [^>]*>/.exec(x)?.[0] ?? "";
      const m = /ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(head);
      if (!m) { add(target, "a table with no range"); continue; }
      const cols = [...x.matchAll(/<tableColumn\b[^>]*?\bname="([^"]*)"/g)].map((mm) => mm[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
      const c1 = colToNum(m[1]), c2 = colToNum(m[3]), hdr = Number(m[2]), r2 = Number(m[4]);
      const name = /name="([^"]*)"/.exec(head)?.[1] ?? "";
      if (c2 - c1 + 1 !== cols.length) add(target, `the range ${m[1]}${m[2]}:${m[3]}${m[4]} is ${c2 - c1 + 1} columns wide and the table lists ${cols.length}`);
      const declaredCols = /<tableColumns count="(\d+)"/.exec(x)?.[1];
      if (declaredCols !== undefined && Number(declaredCols) !== cols.length) add(target, `tableColumns says ${declaredCols} and lists ${cols.length}`);
      const af = /<autoFilter ref="([^"]*)"/.exec(x)?.[1];
      if (af !== undefined && af !== `${m[1]}${m[2]}:${m[3]}${m[4]}`) add(target, `the filter range ${af} is not the table's range`);
      const low = cols.map((c) => c.toLowerCase());
      if (new Set(low).size !== low.length) add(target, `two columns with one name: ${cols.join(", ")}`);
      if (cols.some((c) => !c.trim())) add(target, "a column with no name");
      // the header cells hold the column names, in order
      const hrow = rows.get(hdr);
      cols.forEach((c, i) => {
        const got = hrow?.get(c1 + i) ?? "";
        if (got !== c) add(target, `the header cell ${numToCol(c1 + i)}${hdr} holds "${got}" and the column is named "${c}"`);
      });
      if (tables.has(name)) add(target, `two tables with the name "${name}"`);
      tables.set(name, { part: target, sheet: sheetName, name, id: /id="(\d+)"/.exec(head)?.[1] ?? "", ref: `${m[1]}${m[2]}:${m[3]}${m[4]}`, cols, head: hdr, c1, c2, r2 });
    }
  }
  if (sst && sstCount !== refsSeen) add("xl/sharedStrings.xml", `count ${sstCount} but the sheets point at it ${refsSeen} times`);
  /* two tables on one sheet may not overlap */
  const bySheet = new Map<string, TableInfo[]>();
  for (const t of tables.values()) {
    const list = bySheet.get(t.sheet) ?? [];
    list.push(t);
    bySheet.set(t.sheet, list);
  }
  for (const [sheetName, list] of bySheet) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.c1 <= b.c2 && b.c1 <= a.c2 && a.head <= b.r2 && b.head <= a.r2) add(a.part, `the tables "${a.name}" (${a.ref}) and "${b.name}" (${b.ref}) overlap on ${sheetName}`);
    }
  }
  /* two tables may not share an id */
  const ids = new Map<string, string[]>();
  for (const t of tables.values()) ids.set(t.id, [...(ids.get(t.id) ?? []), t.name]);
  for (const [id, list] of ids) if (list.length > 1) add("xl/tables", `the tables ${list.join(", ")} all use the id ${id}`);
  /* no table part left behind that no sheet points at */
  for (const p of [...names].filter((n) => /^xl\/tables\/table\d+\.xml$/.test(n))) {
    if (![...tables.values()].some((t) => t.part === p)) add(p, "a table part that no sheet points at");
  }
  return issues;
}
