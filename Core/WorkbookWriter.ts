import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { DbTable } from "./DatabaseTables.ts";
import { DropExtraTables, DropOrphanTitles, NearestFreeStart, PlanStrictColumns, PruneConnectionRefs, PruneTableRefs } from "./TableSchema.ts";
import { FixSharedStrings } from "./PackageFix.ts";

/* ================================================================== */
/* Writes tables INTO a copy of the user's workbook (.xlsm) without    */
/* going through an Excel library: only the worksheet XML and the table */
/* definitions that change are touched. Everything else (macros,        */
/* pivot tables, slicers, the data model, formatting, other sheets)     */
/* stays byte for byte as it is in the template. The template file      */
/* itself is only read, never changed.                                  */
/*                                                                      */
/* The template does not have to be prepared for the code: a sheet the  */
/* workbook does not have is created, and so is a table it does not     */
/* have (header row + a real Excel table part, in the same Sabry style  */
/* as the user's own tables). A template is never a reason to stop the  */
/* run, whatever .xlsm is in Templates/.                                */
/* ================================================================== */

const colToNum = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const numToCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const esc = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Row = { attrs: string; cells: Map<number, string> };

function cellXml(ref: string, style: string | undefined, value: string | number | null): string {
  const s = style ? ` s="${style}"` : "";
  if (value === null || value === undefined || value === "") return `<c r="${ref}"${s}/>`;
  if (typeof value === "number") return `<c r="${ref}"${s}><v>${Number.isFinite(value) ? value : 0}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
}

export type WriteResult = {
  file: string;
  tables: { name: string; rows: number; ref: string; created?: boolean }[];
  issues: string[];
  /** strict mode: template columns his design does not have (removed) */
  removedColumns: { table: string; column: string }[];
  /** strict mode: tables on this sheet his design does not have (removed) */
  removedTables: { name: string; ref: string; columns: string[] }[];
  /** strict mode: titles that sat above a removed table (removed with it) */
  removedTitles: { ref: string; text: string }[];
};
const nrm = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();

const XML_HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n`;
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const EMPTY_RELS = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;

export async function WriteTablesIntoWorkbook(templatePath: string, outputPath: string, sheetName: string, tables: DbTable[], opts: { strict?: boolean; keep?: string[] } = {}): Promise<WriteResult> {
  const strict = opts.strict === true;
  const zip = await JSZip.loadAsync(readFileSync(templatePath));
  const text = async (p: string) => await zip.file(p)!.async("string");
  // the user's own table style when the template defines it; a workbook without it gets a built-in one
  const tableStyle = /<tableStyle [^>]*name="Sabry"/.test(await text("xl/styles.xml")) ? "Sabry" : "TableStyleMedium2";

  let wb = await text("xl/workbook.xml");
  let rels = await text("xl/_rels/workbook.xml.rels");
  let contentTypes = await text("[Content_Types].xml");

  // sheet name -> part path. A template without that sheet is not an error: the sheet is created below.
  let sheetPath: string, sheetRelsPath: string, sheet: string, sheetRels: string;
  const sheetTag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${sheetName}"`));
  if (sheetTag) {
    const rid = /r:id="([^"]+)"/.exec(sheetTag)![1];
    const relTag = [...rels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
    sheetPath = "xl/" + /Target="([^"]+)"/.exec(relTag)![1].replace(/^\/?(xl\/)?/, "");
    sheetRelsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
    sheet = await text(sheetPath);
    sheetRels = zip.file(sheetRelsPath) ? await text(sheetRelsPath) : EMPTY_RELS;
  } else {
    const sheetNos = Object.keys(zip.files).map((p) => Number(/^xl\/worksheets\/sheet(\d+)\.xml$/.exec(p)?.[1] ?? 0));
    const no = Math.max(0, ...sheetNos) + 1;
    const sheetIds = [...wb.matchAll(/<sheet [^>]*?sheetId="(\d+)"/g)].map((m) => Number(m[1]));
    const relIds = [...rels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
    const rid = `rId${Math.max(0, ...relIds) + 1}`;
    rels = rels.replace("</Relationships>", `<Relationship Id="${rid}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${no}.xml"/></Relationships>`);
    wb = wb.replace("</sheets>", `<sheet name="${esc(sheetName)}" sheetId="${Math.max(0, ...sheetIds) + 1}" r:id="${rid}"/></sheets>`);
    contentTypes = contentTypes.replace("</Types>", `<Override PartName="/xl/worksheets/sheet${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
    sheetPath = `xl/worksheets/sheet${no}.xml`;
    sheetRelsPath = `xl/worksheets/_rels/sheet${no}.xml.rels`;
    sheet = `${XML_HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL_NS}"><sheetData></sheetData></worksheet>`;
    sheetRels = EMPTY_RELS;
  }

  // table name -> part path
  const tablePaths = Object.keys(zip.files).filter((p) => /^xl\/tables\/table\d+\.xml$/.test(p));
  const tableXml = new Map<string, { path: string; xml: string }>();
  let maxTableNo = 0, maxTableId = 0;
  for (const p of tablePaths) {
    const x = await text(p);
    maxTableNo = Math.max(maxTableNo, Number(/table(\d+)\.xml$/.exec(p)![1]));
    maxTableId = Math.max(maxTableId, Number(/<table [^>]*? id="(\d+)"/.exec(x)?.[1] ?? 0));
    const n = /<table [^>]*? name="([^"]+)"/.exec(x)?.[1];
    if (n) tableXml.set(n, { path: p, xml: x });
  }

  // sheetData -> rows
  const sdStart = sheet.indexOf("<sheetData>"), sdEnd = sheet.indexOf("</sheetData>");
  if (sdStart < 0 || sdEnd < 0) throw new Error(`sheet "${sheetName}": sheetData not found`);
  const sd = sheet.slice(sdStart + 11, sdEnd);
  const rows = new Map<number, Row>();
  for (const m of sd.matchAll(/<row ([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g)) {
    const attrs = m[1]; const r = Number(/\br="(\d+)"/.exec(attrs)![1]);
    const keep = attrs.replace(/\br="\d+"/, "").replace(/\bspans="[^"]*"/, "").replace(/\bhidden="1"/, "").replace(/\s+/g, " ").trim();
    const cells = new Map<number, string>();
    for (const c of (m[3] ?? "").matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)) cells.set(colToNum(c[1]), c[0]);
    rows.set(r, { attrs: keep, cells });
  }

  const result: WriteResult = { file: outputPath, tables: [], issues: [], removedColumns: [], removedTables: [], removedTitles: [] };

  /* -------------------------------------------------------------- */
  /* STRICT: a table on this sheet that his design does not have is   */
  /* removed, with its part, its relationship, its cells and its       */
  /* content type.                                                     */
  /* -------------------------------------------------------------- */
  if (strict && opts.keep) {
    // the titles sit in cells that may hold a shared-string index; the words are only needed for the report
    const sstList = zip.file("xl/sharedStrings.xml")
      ? [...(await text("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""))
      : [];
    const drop = DropExtraTables({ sheet, sheetRels, contentTypes, tables: tableXml, rows, keep: opts.keep });
    sheet = drop.sheet; sheetRels = drop.sheetRels; contentTypes = drop.contentTypes;
    for (const d of drop.deleted) { zip.remove(d.path); tableXml.delete(d.name); }
    for (const r of drop.removed) result.removedTables.push({ name: r.name, ref: r.ref, columns: r.columns });
    // nothing in the workbook may keep pointing at a table that is gone: his data model and the table's own
    // defined name still name it, and Excel repairs such a workbook by throwing away what it cannot resolve
    if (drop.removed.length) {
      const prune = PruneTableRefs(wb, drop.removed.map((r) => r.name));
      wb = prune.workbook;
      for (const n of prune.pruned.definedNames) result.issues.push(`the table "${n}" is gone, so the workbook's name for it was removed too`);
      for (const n of prune.pruned.modelTables) result.issues.push(`the table "${n}" is gone, so its data-model table was removed too`);
      for (const n of prune.pruned.modelRelationships) result.issues.push(`the table "${n}" is gone, so the data-model links to it were removed too`);
      if (zip.file("xl/connections.xml")) {
        const conn = PruneConnectionRefs(await text("xl/connections.xml"), drop.removed.map((r) => r.name));
        if (conn.removed.length) zip.file("xl/connections.xml", conn.connections, { createFolders: false });
        for (const n of conn.removed) result.issues.push(`the table "${n}" is gone, so the connection made for it was removed too`);
      }
    }
    // the title above a table his design removed goes with it (the titles of the tables that stay are untouched)
    const parts = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
    const kept: { name: string; a: number; b: number }[] = [];
    let hdr = 0;
    for (const [nm, o] of tableXml) {
      if (!parts.has(o.path)) continue;
      const m = /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(o.xml);
      if (!m) continue;
      kept.push({ name: nm, a: colToNum(m[1]), b: colToNum(m[3]) });
      hdr = hdr ? Math.min(hdr, Number(m[2])) : Number(m[2]);
    }
    const gone = drop.removed.map((r) => /^([A-Z]+)\d+:([A-Z]+)\d+$/.exec(r.ref)!).map((m) => ({ a: colToNum(m[1]), b: colToNum(m[2]) }));
    const titles = DropOrphanTitles({ sheet, tables: kept, gone, hdr: hdr || 5, rows, strings: sstList });
    sheet = titles.sheet;
    titles.removed.forEach((t) => { result.removedTitles.push(t); result.issues.push(`the title ${t.ref}${t.text ? ` ("${t.text}")` : ""} sat above a table his design does not have, so it was removed`); });
  }

  if (!sheetTag) result.issues.push(`${sheetName}: the template has no such sheet, so it was created`);

  // a table the template does not have is created next to the others, never fatal: any .xlsm works as a template
  const headerRow = (() => {
    const hs = tables.map((t) => {
      const x = tableXml.get(t.name)?.xml;
      const m = x && /<table [^>]*? ref="[A-Z]+(\d+):/.exec(x);
      return m ? Number(m[1]) : 0;
    }).filter((n) => n > 0);
    return hs.length ? Math.min(...hs) : 5;
  })();
  let usedCol = 0;
  for (const row of rows.values()) for (const c of row.cells.keys()) if (c > usedCol) usedCol = c;
  let safeCol = usedCol + 2;
  const tableName = (raw: string) => { // Excel: no spaces, must not look like a cell reference, must be unique
    let n = raw.replace(/[^A-Za-z0-9_.\\]/g, "_");
    if (!/^[A-Za-z_\\]/.test(n)) n = "_" + n;
    if (/^[A-Za-z]{1,3}\d+$/.test(n)) n = "_" + n;
    let base = n, k = 2;
    while ([...tableXml.keys()].some((q) => q.toLowerCase() === n.toLowerCase())) n = `${base}_${k++}`;
    return n;
  };
  const createTable = (t: DbTable): { path: string; xml: string } => {
    const row = headerRow, col = safeCol, cols = t.columns;
    const ref = `${numToCol(col)}${row}:${numToCol(col + cols.length - 1)}${row + Math.max(t.rows.length, 1)}`;
    const no = ++maxTableNo, id = ++maxTableId;
    const name = tableName(t.name);
    const relIds = [...sheetRels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
    const rid = `rId${Math.max(0, ...relIds) + 1}`;
    sheetRels = sheetRels.replace("</Relationships>", `<Relationship Id="${rid}" Type="${REL_NS}/table" Target="../tables/table${no}.xml"/></Relationships>`);
    contentTypes = contentTypes.replace("</Types>", `<Override PartName="/xl/tables/table${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>`);
    if (/<tableParts count="(\d+)">/.test(sheet)) {
      sheet = sheet.replace(/<tableParts count="(\d+)">([\s\S]*?)<\/tableParts>/, (_m, n: string, inner: string) => `<tableParts count="${Number(n) + 1}">${inner}<tablePart r:id="${rid}"/></tableParts>`);
    } else {
      const block = `<tableParts count="1"><tablePart r:id="${rid}"/></tableParts>`;
      sheet = /<extLst/.test(sheet) ? sheet.replace("<extLst", block + "<extLst") : sheet.replace("</worksheet>", block + "</worksheet>");
    }
    const xml = `${XML_HEAD}<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${esc(name)}" displayName="${esc(name)}" ref="${ref}" totalsRowShown="0">` +
      `<autoFilter ref="${ref}"/><tableColumns count="${cols.length}">` +
      cols.map((c, i) => `<tableColumn id="${i + 1}" name="${esc(c)}"/>`).join("") +
      `</tableColumns><tableStyleInfo name="${tableStyle}" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`;
    // the header row, in the same style the template's own tables use for their headers
    const hStyle = /\bs="(\d+)"/.exec(rows.get(headerRow)?.cells.get([...rows.get(headerRow)!.cells.keys()][0] ?? 0) ?? "")?.[1];
    const hrow = rows.get(row) ?? (rows.set(row, { attrs: "", cells: new Map() }), rows.get(row)!);
    cols.forEach((c, i) => hrow.cells.set(col + i, cellXml(`${numToCol(col + i)}${row}`, hStyle, c)));
    safeCol = col + cols.length + 2; // the next created table starts two columns further right
    const made = { path: `xl/tables/table${no}.xml`, xml };
    tableXml.set(t.name, made);
    result.issues.push(`${t.name}: the template has no such table, so it was created at ${ref}`);
    return made;
  };

  // the table parts that belong to this sheet (a workbook has tables on other sheets too, and they are not his schema here)
  const ownParts = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));

  for (const t of tables) {
    const existing = tableXml.get(t.name);
    const tx = existing ?? createTable(t);
    const wasCreated = !existing;

    /* ---------------------------------------------------------------- */
    /* STRICT: the table is his design exactly, before a value is written */
    /* His columns, his order, his spellings. A column of the template    */
    /* that is not in his list is removed with its header and its cells;  */
    /* a column he has and the template has not is created; a column      */
    /* that survives keeps its own tableColumn element (uid, dataDxfId,   */
    /* totalsRowFunction ...) and only moves. The style of every column   */
    /* follows the column, not the position.                              */
    /* ---------------------------------------------------------------- */
    if (strict && !wasCreated) {
      /* ---------------------------------------------------------------- */
      /* HIS DESIGN, EXACTLY: his columns, his order, his spellings.       */
      /* A column of the template that is not in his list is removed with  */
      /* its header and its cells; a column he has and the template has    */
      /* not is created; a column that survives keeps its own tableColumn  */
      /* element (uid, dataDxfId, calculatedColumnFormula, totals ...) and */
      /* only moves. His width may not fit where the template has the      */
      /* table: then it is placed at the nearest free place of that width, */
      /* never over another table, a title or a cell.                      */
      /* ---------------------------------------------------------------- */
      const plan = PlanStrictColumns(tx.xml, t.columns);
      const head = /\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(tx.xml.match(/<table [^>]*>/)![0])!;
      const oldC1 = colToNum(head[1]), oldC2 = colToNum(head[3]), hdr = Number(head[2]), oldEnd = Number(head[4]);
      const oldWidth = oldC2 - oldC1 + 1;
      const totals = /totalsRowCount="1"/.test(tx.xml);
      const rowsTo = Math.max(oldEnd, hdr + t.rows.length);
      const others = [...tableXml.entries()].filter(([nm, o]) => nm !== t.name && ownParts.has(o.path))
        .map(([nm, o]) => ({ nm, m: /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(o.xml) }))
        .filter(({ m }) => !!m)
        .map(({ nm, m }) => ({ nm, a: colToNum(m![1]), b: colToNum(m![3]), r1: Number(m![2]), r2: Number(m![4]) }));
      const merges = [...sheet.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)]
        .map((m) => ({ a: colToNum(m[1]), b: colToNum(m[3]), r1: Number(m[2]), r2: Number(m[4]) }));
      const fits = (start: number) => {
        const end = start + plan.width - 1;
        if (others.some((o) => o.a <= end && start <= o.b && o.r1 <= rowsTo && hdr <= o.r2)) return false;
        if (merges.some((o) => o.a <= end && start <= o.b && o.r1 <= rowsTo && hdr <= o.r2)) return false;
        for (const [r, row] of rows) {
          if (r < hdr) continue;
          for (let c = start; c <= end; c++) {
            if (c >= oldC1 && c <= oldC2) continue; // this table's own cells: rewritten anyway, and the place it leaves is cleared
            if (row.cells.has(c)) return false;
          }
        }
        return true;
      };
      const start = NearestFreeStart(oldC1, plan.width, fits);
      if (start === undefined) {
        result.issues.push(`${t.name}: his ${plan.width} columns do not fit on this sheet without writing over another table, a title or a cell, so it was not rewritten`);
        continue;
      }
      // the style of every column follows its column, not the position
      const styleAt = (r: number, c: number) => /\bs="(\d+)"/.exec(rows.get(r)?.cells.get(c) ?? "")?.[1];
      const dataStyles = plan.src.map((s, j) => styleAt(hdr + 1, oldC1 + (s ?? Math.min(j, oldWidth - 1))));
      const headStyles = plan.src.map((s, j) => styleAt(hdr, oldC1 + (s ?? 0)) ?? styleAt(hdr, oldC1));
      const totalCells = totals ? plan.src.map((s) => (s === null ? undefined : rows.get(oldEnd)?.cells.get(oldC1 + s))) : [];
      // the place the table leaves is cleared: no old column, no old header, no old row stays behind
      for (const [r, row] of rows) if (r >= hdr) for (let c = oldC1; c <= oldC2; c++) row.cells.delete(c);
      if (start !== oldC1) result.issues.push(`${t.name}: his ${plan.width} columns do not fit at ${numToCol(oldC1)}, so the table sits at ${numToCol(start)}..${numToCol(start + plan.width - 1)}; the title above it is untouched`);
      const c1 = start, newC2 = start + plan.width - 1;
      // his header names, in his order, in each column's own header style
      const hrow = rows.get(hdr) ?? (rows.set(hdr, { attrs: "", cells: new Map() }), rows.get(hdr)!);
      plan.names.forEach((nm, j) => hrow.cells.set(c1 + j, cellXml(`${numToCol(c1 + j)}${hdr}`, headStyles[j], nm)));
      const srow = rows.get(hdr + 1) ?? (rows.set(hdr + 1, { attrs: "", cells: new Map() }), rows.get(hdr + 1)!);
      plan.names.forEach((_nm, j) => srow.cells.set(c1 + j, cellXml(`${numToCol(c1 + j)}${hdr + 1}`, dataStyles[j], null)));
      // the totals row of a table that has one moves with its columns
      if (totals && rows.has(oldEnd)) {
        const trow = rows.get(oldEnd)!;
        totalCells.forEach((cx, j) => { if (cx) trow.cells.set(c1 + j, cx.replace(/<c r="[A-Z]+\d+"/, `<c r="${numToCol(c1 + j)}${oldEnd}"`)); });
      }
      tx.xml = tx.xml.replace(/<tableColumns\b[\s\S]*?<\/tableColumns>/, plan.tableColumnsXml)
        .replace(/(<table [^>]*? )ref="[^"]*"/, `$1ref="${numToCol(c1)}${hdr}:${numToCol(newC2)}${oldEnd}"`)
        .replace(/(<autoFilter ref=")[^"]*"/, `$1${numToCol(c1)}${hdr}:${numToCol(newC2)}${oldEnd}"`);
      plan.removed.forEach((c) => result.removedColumns.push({ table: t.name, column: c }));
      plan.added.forEach((c) => result.issues.push(`${t.name}: his design has the column "${c}" and the template table did not, so it was added`));
      plan.respelled.forEach((r) => result.issues.push(`${t.name}: the column "${r.from}" of the template is written "${r.to}", as he spells it`));
    }
    const ref = /\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(tx.xml.match(/<table [^>]*>/)![0])!;
    const c1 = colToNum(ref[1]);
    let c2 = colToNum(ref[3]);
    const hdr = Number(ref[2]), oldEnd = Number(ref[4]);
    const totals = /totalsRowCount="1"/.test(tx.xml);
    // columns are matched BY NAME, never by position. A code column the template table does not have is added to
    // the table on its right when those cells are free; a template column the code has no data for stays empty.
    let names = [...tx.xml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
    if (names.length !== c2 - c1 + 1) throw new Error(`table ${t.name}: ${names.length} column definitions but the range is ${c2 - c1 + 1} columns wide`);
    const add = t.columns.filter((c) => !names.some((n) => nrm(n) === nrm(c)));
    if (add.length) {
      const free = Array.from({ length: add.length }, (_, i) => c2 + 1 + i).every((c) => [...rows.values()].every((r) => !r.cells.has(c)));
      if (free) {
        let nid = Math.max(0, ...[...tx.xml.matchAll(/<tableColumn id="(\d+)"/g)].map((m) => Number(m[1])));
        tx.xml = tx.xml
          .replace("</tableColumns>", add.map((n) => `<tableColumn id="${++nid}" name="${esc(n)}"/>`).join("") + "</tableColumns>")
          .replace(/<tableColumns count="\d+"/, `<tableColumns count="${names.length + add.length}"`)
          .replace(/(<table [^>]*? ref="[A-Z]+\d+:[A-Z]+)\d+"/, `$1${numToCol(c2 + add.length)}"`)
          .replace(/(<autoFilter ref="[A-Z]+\d+:[A-Z]+)\d+"/, `$1${numToCol(c2 + add.length)}"`);
        const hrow = rows.get(hdr) ?? (rows.set(hdr, { attrs: "", cells: new Map() }), rows.get(hdr)!);
        const hStyle = /\bs="(\d+)"/.exec(hrow.cells.get(c1) ?? "")?.[1];
        add.forEach((n, i) => hrow.cells.set(c2 + 1 + i, cellXml(`${numToCol(c2 + 1 + i)}${hdr}`, hStyle, n)));
        result.issues.push(`${t.name}: the template has no column ${add.map((c) => `"${c}"`).join(", ")}, so ${add.length > 1 ? "they were" : "it was"} added to the table at ${numToCol(c2 + 1)}${hdr}`);
        c2 += add.length;
        names = [...names, ...add];
      } else {
        for (const c of add) result.issues.push(`${t.name}: the template has no column "${c}" and the cells right of the table are not free, so it was not written`);
      }
    }
    const pick = names.map((n) => t.columns.findIndex((c) => nrm(c) === nrm(n)));
    names.forEach((n, j) => { if (pick[j] < 0) result.issues.push(`${t.name}: the template column "${n}" has no data source in the code, left empty`); });

    const styleOf = (c: number) => /\bs="(\d+)"/.exec(rows.get(hdr + 1)?.cells.get(c) ?? "")?.[1];
    const styles = Array.from({ length: c2 - c1 + 1 }, (_, i) => styleOf(c1 + i));
    const totalCells = totals ? Array.from({ length: c2 - c1 + 1 }, (_, i) => rows.get(oldEnd)?.cells.get(c1 + i)) : [];
    // clear the old data (and totals) area
    for (const [r, row] of rows) if (r > hdr) for (let c = c1; c <= c2; c++) row.cells.delete(c);
    // write the new rows
    const n = t.rows.length;
    t.rows.forEach((vals, i) => {
      const r = hdr + 1 + i;
      const row = rows.get(r) ?? (rows.set(r, { attrs: "", cells: new Map() }), rows.get(r)!);
      pick.forEach((k, j) => row.cells.set(c1 + j, cellXml(`${numToCol(c1 + j)}${r}`, styles[j], k < 0 ? null : vals[k])));
    });
    let newEnd = hdr + n;
    if (totals) {
      const r = hdr + n + 1; newEnd = r;
      const row = rows.get(r) ?? (rows.set(r, { attrs: "", cells: new Map() }), rows.get(r)!);
      totalCells.forEach((cx, j) => { if (cx) row.cells.set(c1 + j, cx.replace(/<c r="[A-Z]+\d+"/, `<c r="${numToCol(c1 + j)}${r}"`).replace(/(<f>SUBTOTAL\(103,[^<]*<\/f><v>)[^<]*(<\/v>)/, `$1${n}$2`)); });
    }
    const newRef = `${ref[1]}${hdr}:${numToCol(c2)}${newEnd}`;
    const afRef = `${ref[1]}${hdr}:${numToCol(c2)}${totals ? newEnd - 1 : newEnd}`;
    let x = tx.xml;
    x = x.replace(/(<table [^>]*? )ref="[^"]*"/, `$1ref="${newRef}"`);
    x = x.replace(/<autoFilter ref="[^"]*"([^>]*?)(\/>|>[\s\S]*?<\/autoFilter>)/, `<autoFilter ref="${afRef}"$1/>`); // a saved filter would hide rows of the old data
    tx.xml = x;
    result.tables.push({ name: t.name, rows: n, ref: newRef, created: wasCreated });
  }

  // rebuild sheetData
  const out: string[] = [];
  for (const r of [...rows.keys()].sort((a, b) => a - b)) {
    const row = rows.get(r)!;
    const cells = [...row.cells.keys()].sort((a, b) => a - b).map((k) => row.cells.get(k)!).join("");
    out.push(`<row r="${r}"${row.attrs ? " " + row.attrs : ""}>${cells}</row>`);
  }
  sheet = sheet.slice(0, sdStart) + "<sheetData>" + out.join("") + sheet.slice(sdEnd);
  const maxRow = Math.max(1, ...rows.keys());
  sheet = sheet.replace(/<dimension ref="A1:([A-Z]+)\d+"\/>/, `<dimension ref="A1:$1${maxRow}"/>`);
  zip.file(sheetPath, sheet, { createFolders: false });
  zip.file(sheetRelsPath, sheetRels, { createFolders: false });
  for (const { path, xml } of tableXml.values()) zip.file(path, xml, { createFolders: false });

  // the formula chain lists cells that moved: drop it, Excel rebuilds it;
  if (zip.file("xl/calcChain.xml")) {
    zip.remove("xl/calcChain.xml");
    rels = rels.replace(/<Relationship [^>]*calcChain[^>]*\/>/, "");
    contentTypes = contentTypes.replace(/<Override [^>]*calcChain[^>]*\/>/, "");
  }
  zip.file("[Content_Types].xml", contentTypes, { createFolders: false });
  zip.file("xl/_rels/workbook.xml.rels", rels, { createFolders: false });
  const wbNew = wb; // cached values are written (Shift ids, totals), so no full recalculation on open: it would run the GetShift macro for every row
  zip.file("xl/workbook.xml", wbNew, { createFolders: false });

  // the string table's count follows the cells that point at it, not the cells that used to
  await FixSharedStrings(zip);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } }));
  return result;
}
