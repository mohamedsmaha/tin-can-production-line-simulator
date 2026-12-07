import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { KpiTable } from "./KpiTables.ts";
import { FixSharedStrings } from "./PackageFix.ts";

/* ================================================================== */
/* Writes the KPI tables into the sheet DataBase-KPI of the workbook:   */
/* tables side by side on the same header row (row 5, like the other    */
/* database sheets), table style "Sabry", no column widths, no number   */
/* formats, no freeze panes, no gridlines setting.                       */
/*                                                                       */
/* The sheet is EDITED, never rebuilt. A rebuilt sheet loses what Excel  */
/* keeps on it and what the workbook's own parts still point at:         */
/*   - <sheetPr codeName="Sheet13"/>: the VBA project has a module for   */
/*     that code name, and a sheet without it no longer matches          */
/*   - the merged titles above the tables ("Opertional Io KPI" ...)      */
/*   - the cell styles of the headers and the data rows                  */
/*   - an existing table part keeps its id, its xr:uid and its dxf ids   */
/* Excel treats a workbook whose parts no longer agree like that as      */
/* damaged: it offers to repair it and drops what it cannot place.       */
/* So: only the cells of the tables are written, only the table parts    */
/* that are really missing are created, and everything else in the .xlsm */
/* stays as it is in the template.                                       */
/* ================================================================== */

const colToNum = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const numToCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const unesc = (v: string) => v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const esc = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const HEADER_ROW = 5;
const STYLE_BUILTIN = "TableStyleMedium2";
const XML_HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n`;
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

type Row = { attrs: string; cells: Map<number, string> };

const cellXml = (ref: string, value: string | number | boolean | null, style?: string): string => {
  const s = style ? ` s="${style}"` : "";
  if (value === null || value === undefined || value === "") return `<c r="${ref}"${s}/>`;
  if (typeof value === "boolean") return `<c r="${ref}"${s} t="b"><v>${value ? 1 : 0}</v></c>`;
  if (typeof value === "number") return `<c r="${ref}"${s}><v>${Number.isFinite(value) ? value : 0}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
};

const tableXml = (id: number, name: string, ref: string, columns: string[], style: string): string =>
  XML_HEAD +
  `<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${esc(name)}" displayName="${esc(name)}" ref="${ref}" totalsRowShown="0">` +
  `<autoFilter ref="${ref}"/><tableColumns count="${columns.length}">` +
  columns.map((c, i) => `<tableColumn id="${i + 1}" name="${esc(c)}"/>`).join("") +
  `</tableColumns><tableStyleInfo name="${style}" showFirstColumn="0" showLastColumn="0" showRowStripes="0" showColumnStripes="0"/></table>`;

export type KpiWriteResult = { file: string; sheet: string; sheetCreated: boolean; skipped?: boolean; tables: { name: string; rows: number; ref: string }[]; issues: string[] };

export async function WriteKpiTablesIntoWorkbook(file: string, sheetName: string, tables: KpiTable[]): Promise<KpiWriteResult> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const put = (p: string, data: string | Buffer) => zip.file(p, data, { createFolders: false });

  let wb = await text("xl/workbook.xml");
  let wbRels = await text("xl/_rels/workbook.xml.rels");
  let ct = await text("[Content_Types].xml");
  const app = zip.file("docProps/app.xml") ? await text("docProps/app.xml") : "";
  // the user's own table style when the template defines it; a workbook without it gets a built-in one
  const style = /<tableStyle [^>]*name="Sabry"/.test(zip.file("xl/styles.xml") ? await text("xl/styles.xml") : "") ? "Sabry" : STYLE_BUILTIN;

  /* ---- the sheet: reuse it if the workbook already has it, create it otherwise ---- */
  const sheetTag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${esc(sheetName)}"`) || t.includes(`name="${sheetName}"`));
  let sheetPath: string, sheetRelsPath: string;
  const sheetCreated = !sheetTag;
  if (sheetTag) {
    const rid = /r:id="([^"]+)"/.exec(sheetTag)![1];
    const relTag = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
    sheetPath = "xl/" + /Target="([^"]+)"/.exec(relTag)![1].replace(/^\/?(xl\/)?/, "");
    sheetRelsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  } else {
    const used = Object.keys(zip.files).map((p) => Number(/^xl\/worksheets\/sheet(\d+)\.xml$/.exec(p)?.[1] ?? 0));
    const no = Math.max(0, ...used) + 1;
    sheetPath = `xl/worksheets/sheet${no}.xml`;
    sheetRelsPath = `xl/worksheets/_rels/sheet${no}.xml.rels`;
    const sheetIds = [...wb.matchAll(/<sheet [^>]*? sheetId="(\d+)"/g)].map((m) => Number(m[1]));
    const rids = [...wbRels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
    const newRid = `rId${Math.max(0, ...rids) + 1}`;
    wb = wb.replace("</sheets>", `<sheet name="${esc(sheetName)}" sheetId="${Math.max(0, ...sheetIds) + 1}" r:id="${newRid}"/></sheets>`);
    wbRels = wbRels.replace("</Relationships>", `<Relationship Id="${newRid}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${no}.xml"/></Relationships>`);
    ct = ct.replace("</Types>", `<Override PartName="/xl/worksheets/sheet${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  }

  /* ---- the sheet is already there with exactly these tables: leave it alone ---- */
  /*   His workbook already has DataBase-KPI, and a run must not rebuild it:    */
  /*   the sheet, its tables, its cells and its layout stay exactly as they     */
  /*   are. Only a sheet that is missing a table of his design, or has one he   */
  /*   does not have, is written.                                              */
  const ownParts = new Set<string>();
  const byName = new Map<string, string>();
  if (sheetTag) {
    const srels0 = zip.file(sheetRelsPath) ? await text(sheetRelsPath) : "";
    for (const m of srels0.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)) ownParts.add(`xl/tables/${m[1]}`);
    const onSheet: { name: string; columns: string[] }[] = [];
    for (const part of ownParts) {
      if (!zip.file(part)) continue;
      const x = await text(part);
      const nm = /<table [^>]*?\bname="([^"]*)"/.exec(x)?.[1];
      const cols = [...x.matchAll(/<tableColumn\b[^>]*?\bname="([^"]*)"/g)].map((m) => unesc(m[1]));
      if (nm !== undefined) onSheet.push({ name: unesc(nm), columns: cols });
    }
    // his own sheet decides the order its tables sit in; what matters is that every table he has is the table
    // this run would write, with the same columns
    const same = onSheet.length === tables.length && tables.every((t) => {
      const o = onSheet.find((x) => x.name === t.name);
      return !!o && o.columns.length === t.columns.length && o.columns.every((c, j) => c === t.columns[j]);
    });
    if (same) {
      return {
        file, sheet: sheetName, sheetCreated: false, skipped: true, issues: [],
        tables: tables.map((t) => ({ name: t.name, rows: t.rows.length, ref: "" })),
      };
    }
  }
  // every table part of the workbook, by name (a table of that name on another sheet may never be duplicated)
  let maxNo = 0, maxId = 0;
  for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
    const x = await text(p);
    maxNo = Math.max(maxNo, Number(/table(\d+)\.xml$/.exec(p)![1]));
    maxId = Math.max(maxId, Number(/<table [^>]*? id="(\d+)"/.exec(x)?.[1] ?? 0));
    const n = /<table [^>]*? name="([^"]+)"/.exec(x)?.[1];
    if (n) byName.set(n, p);
  }

  /* ---- the sheet itself: read it, edit it, write it back ---- */
  const rows = new Map<number, Row>();
  let head: string, tail: string;
  if (sheetTag && zip.file(sheetPath)) {
    const full = await text(sheetPath);
    const sdS = full.indexOf("<sheetData>"), sdE = full.indexOf("</sheetData>");
    if (sdS < 0 || sdE < 0) throw new Error(`${sheetName}: sheetData not found`);
    head = full.slice(0, sdS + "<sheetData>".length);
    tail = full.slice(sdE);
    for (const m of full.slice(sdS + 11, sdE).matchAll(/<row ([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g)) {
      const attrs = m[1];
      const r = Number(/\br="(\d+)"/.exec(attrs)![1]);
      const keep = attrs.replace(/\br="\d+"/, "").replace(/\bspans="[^"]*"/, "").replace(/\s+/g, " ").trim();
      const cells = new Map<number, string>();
      for (const c of (m[3] ?? "").matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)) cells.set(colToNum(c[1]), c[0]);
      rows.set(r, { attrs: keep, cells });
    }
  } else {
    head = XML_HEAD + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL_NS}">` +
      `<dimension ref="A1:A1"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData>`;
    tail = "</sheetData></worksheet>";
  }
  const styleAt = (r: number, c: number) => /\bs="(\d+)"/.exec(rows.get(r)?.cells.get(c) ?? "")?.[1];
  const rowOf = (r: number) => rows.get(r) ?? (rows.set(r, { attrs: "", cells: new Map() }), rows.get(r)!);

  const result: KpiWriteResult = { file, sheet: sheetName, sheetCreated, skipped: false, tables: [], issues: [] };
  const tableRels: string[] = [];
  const keepParts = new Set<string>();
  let col = 1, lastCol = 1, maxRow = HEADER_ROW;

  for (const [i, t] of tables.entries()) {
    // a table of that name on another sheet of his workbook: two tables may never share a name, Excel renames
    // the second one to "Name 1", so this one is not written at all
    const elsewhere = byName.get(t.name);
    if (elsewhere && !ownParts.has(elsewhere)) {
      result.issues.push(`${t.name}: the workbook already has a table of that name on another sheet, so it was not written here`);
      continue;
    }
    const c1 = col, c2 = col + t.columns.length - 1;
    const lastRow = HEADER_ROW + Math.max(t.rows.length, 1);
    const ref = `${numToCol(c1)}${HEADER_ROW}:${numToCol(c2)}${lastRow}`;
    const existing = elsewhere && ownParts.has(elsewhere) ? elsewhere : undefined;

    let headStyle: (string | undefined)[] = [];
    let dataStyle: (string | undefined)[] = [];
    let old: { c1: number; c2: number; end: number } | undefined;
    let partPath: string | undefined = existing;

    if (existing) {
      const x = await text(existing);
      const m = /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(x)!;
      const oc1 = colToNum(m[1]), oc2 = colToNum(m[3]), ohdr = Number(m[2]), oend = Number(m[4]);
      const oldCols = [...x.matchAll(/<tableColumn\b[^>]*?\bname="([^"]*)"/g)].map((mm) => unesc(mm[1]));
      headStyle = oldCols.map((_c, j) => styleAt(ohdr, oc1 + j));
      dataStyle = oldCols.map((_c, j) => styleAt(ohdr + 1, oc1 + j));
      // his columns first, in his order, then the ones he has and the table had not: the part keeps its id,
      // its xr:uid, its column uids and its dxf ids, so nothing that points at the table has to change
      const appendable = oldCols.length <= t.columns.length && oldCols.every((c, j) => c === t.columns[j]);
      if (appendable) {
        old = { c1: oc1, c2: oc2, end: oend };
        let nid = Math.max(0, ...[...x.matchAll(/<tableColumn id="(\d+)"/g)].map((mm) => Number(mm[1])));
        const add = t.columns.slice(oldCols.length).map((c) => `<tableColumn id="${++nid}" name="${esc(c)}"/>`).join("");
        const y = x
          .replace("</tableColumns>", add + "</tableColumns>")
          .replace(/<tableColumns count="\d+"/, `<tableColumns count="${t.columns.length}"`)
          .replace(/(<table [^>]*? )ref="[^"]*"/, `$1ref="${ref}"`)
          .replace(/<autoFilter ref="[^"]*"/, `<autoFilter ref="${ref}"`);
        put(existing, y);
        keepParts.add(existing);
        partPath = existing;
        if (add) result.issues.push(`${t.name}: his design has ${t.columns.length} columns and the template table had ${oldCols.length}, so ${t.columns.length - oldCols.length} were added to it`);
      } else {
        // his design is not this table any more: the part is replaced, and the old one leaves nothing behind
        zip.remove(existing);
        ct = ct.replace(new RegExp(`<Override PartName="/${rx(existing)}"[^>]*/>`), "");
        byName.delete(t.name);
        partPath = undefined;
      }
    }

    if (!partPath) {
      const no = ++maxNo, id = ++maxId;
      const part = `xl/tables/table${no}.xml`;
      ct = ct.replace("</Types>", `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>`);
      put(part, tableXml(id, t.name, ref, t.columns, style));
      byName.set(t.name, part);
      keepParts.add(part);
      partPath = part;
    }

    const relId = `rId${i + 1}`;
    tableRels.push(`<Relationship Id="${relId}" Type="${REL_NS}/table" Target="../tables/${partPath.replace("xl/tables/", "")}"/>`);

    // the place this table covered is cleared before his rows go in: no old column, no old header, no old row stays
    const clearTo = Math.max(old?.end ?? 0, lastRow);
    const clearFrom = old?.c1 ?? c1;
    const clearEnd = Math.max(old?.c2 ?? 0, c2);
    for (const [r, row] of rows) if (r >= HEADER_ROW && r <= clearTo) for (let c = clearFrom; c <= clearEnd; c++) row.cells.delete(c);

    const fallbackHead = headStyle.length ? headStyle[headStyle.length - 1] : undefined;
    const fallbackData = dataStyle.length ? dataStyle[dataStyle.length - 1] : undefined;
    const hrow = rowOf(HEADER_ROW);
    t.columns.forEach((c, j) => hrow.cells.set(c1 + j, cellXml(`${numToCol(c1 + j)}${HEADER_ROW}`, c, headStyle[j] ?? fallbackHead)));
    t.rows.forEach((vals, k) => {
      const r = HEADER_ROW + 1 + k;
      const row = rowOf(r);
      for (let j = 0; j < t.columns.length; j++) {
        const v = j < vals.length ? vals[j] : null;
        row.cells.set(c1 + j, cellXml(`${numToCol(c1 + j)}${r}`, v, dataStyle[j] ?? fallbackData));
      }
    });

    result.tables.push({ name: t.name, rows: t.rows.length, ref });
    maxRow = Math.max(maxRow, lastRow);
    lastCol = Math.max(lastCol, c2);
    col = c2 + 2; // one empty column between two tables
  }

  // a table part of this sheet that this run does not write is dropped, with its cells: an orphan part that no
  // sheet points at is another thing Excel repairs
  for (const part of ownParts) {
    if (keepParts.has(part) || !zip.file(part)) continue;
    zip.remove(part);
    ct = ct.replace(new RegExp(`<Override PartName="/${rx(part)}"[^>]*/>`), "");
  }

  // sheetData, rows and cells in order
  const out: string[] = [];
  for (const r of [...rows.keys()].sort((a, b) => a - b)) {
    const row = rows.get(r)!;
    const cells = [...row.cells.keys()].sort((a, b) => a - b).map((k) => row.cells.get(k)!).join("");
    if (!cells && !row.attrs) continue;
    out.push(`<row r="${r}"${row.attrs ? " " + row.attrs : ""}>${cells}</row>`);
  }
  const sheetMax = Math.max(HEADER_ROW, ...rows.keys());
  head = head.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:${numToCol(lastCol)}${sheetMax}"/>`);
  // the table parts of the sheet are the ones written now, and the count matches the list exactly
  const block = `<tableParts count="${tableRels.length}">${tableRels.map((_r, i) => `<tablePart r:id="rId${i + 1}"/>`).join("")}</tableParts>`;
  if (/<tableParts[^>]*>/.test(tail)) tail = tail.replace(/<tableParts[\s\S]*?<\/tableParts>/, block);
  else tail = tail.replace("</worksheet>", block + "</worksheet>");

  put(sheetPath, head + out.join("") + tail);

  // the sheet's relationships: the tables written now, plus whatever else the sheet already pointed at
  const oldRels = zip.file(sheetRelsPath) ? await text(sheetRelsPath) : "";
  const otherRels = [...oldRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).filter((r) => !/\/table"/.test(r));
  const usedIds = new Set(otherRels.map((r) => /Id="([^"]+)"/.exec(r)![1]));
  const renumbered = tableRels.map((r, i) => {
    let id = `rId${i + 1}`, k = i + 1;
    while (usedIds.has(id)) id = `rId${++k}`;
    usedIds.add(id);
    return r.replace(/Id="[^"]+"/, `Id="${id}"`);
  });
  const relBody = otherRels.join("") + renumbered.join("");
  put(sheetRelsPath, `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relBody}</Relationships>`);
  // the tableParts of the sheet name the ids written above
  if (renumbered.length !== tableRels.length || renumbered.some((r, i) => !r.includes(`Id="rId${i + 1}"`))) {
    const ids = renumbered.map((r) => /Id="([^"]+)"/.exec(r)![1]);
    const fixed = `<tableParts count="${ids.length}">${ids.map((id) => `<tablePart r:id="${id}"/>`).join("")}</tableParts>`;
    const full = await text(sheetPath);
    put(sheetPath, full.replace(/<tableParts[\s\S]*?<\/tableParts>/, fixed));
  }

  /* ---- keep the sheet list of docProps/app.xml in step with the workbook ---- */
  if (app && sheetCreated) {
    const hp = /<vt:variant><vt:lpstr>Worksheets<\/vt:lpstr><\/vt:variant><vt:variant><vt:i4>(\d+)<\/vt:i4><\/vt:variant>/.exec(app);
    const tp = /<TitlesOfParts><vt:vector size="(\d+)" baseType="lpstr">([\s\S]*?)<\/vt:vector><\/TitlesOfParts>/.exec(app);
    if (hp && tp) {
      const appNew = app
        .replace(hp[0], hp[0].replace(/<vt:i4>\d+<\/vt:i4>/, `<vt:i4>${Number(hp[1]) + 1}</vt:i4>`))
        .replace(tp[0], `<TitlesOfParts><vt:vector size="${Number(tp[1]) + 1}" baseType="lpstr">${tp[2]}<vt:lpstr>${esc(sheetName)}</vt:lpstr></vt:vector></TitlesOfParts>`);
      put("docProps/app.xml", appNew);
    }
  }

  // a table part that no sheet points at any more (an earlier design of the KPI tables left one behind) is
  // still a part Excel reads: it goes, with its content-type override
  const referenced = new Set<string>();
  const resolve = (base: string, target: string) => {
    const parts = base.split("/").concat(target.split("/"));
    const out: string[] = [];
    for (const seg of parts) { if (!seg || seg === ".") continue; if (seg === "..") out.pop(); else out.push(seg); }
    return out.join("/");
  };
  for (const rp of Object.keys(zip.files).filter((q) => /^xl\/worksheets\/_rels\/.*\.rels$/.test(q))) {
    const sheetPart = "xl/worksheets/" + rp.slice("xl/worksheets/_rels/".length).replace(/\.rels$/, "");
    for (const m of (await text(rp)).matchAll(/Target="([^"]*tables\/table\d+\.xml)"/g)) referenced.add(resolve("xl/worksheets", m[1]));
  }
  for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
    if (referenced.has(p)) continue;
    zip.remove(p);
    ct = ct.replace(new RegExp(`<Override PartName="/${rx(p)}"[^>]*/>`), "");
    result.issues.push(`${p}: no sheet points at it any more, so it was removed`);
  }

  put("xl/workbook.xml", wb);
  put("xl/_rels/workbook.xml.rels", wbRels);
  put("[Content_Types].xml", ct);
  // the string table's count must be the number of cells that really point at it, or Excel repairs the workbook
  await FixSharedStrings(zip);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } }));
  return result;
}
