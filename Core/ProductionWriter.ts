import JSZip from "jszip";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import type { AnyMachine, FullReport } from "./Types.ts";
import type { Cell, ProductionBuild, TimelineEvent } from "./ProductionTables.ts";
import type { BufferSpec } from "./Simulation.ts";
import { BuildBufferLog, BuildBufferMaster, BUFFER_LOG_SHEET, BUFFER_MASTER_SHEET } from "./BufferTables.ts";
import { BuildProductionTables, SHIFT_FORMULA, normName } from "./ProductionTables.ts";
import { at } from "./Paths.ts";
import { DropExtraTables, DropOrphanTitles, NearestFreeStart, PlanStrictColumns, PruneConnectionRefs, PruneTableRefs } from "./TableSchema.ts";
import { FixSharedStrings } from "./PackageFix.ts";

/* ================================================================== */
/* Writes the production tables into the sheet "DataBase - Production   */
/* Daily" of the (already written) output workbook. Same method as      */
/* WorkbookWriter: XML surgery on the copy, nothing else is touched.    */
/*  - the sheet XML is produced row by row in chunks (the full month is */
/*    ~584k rows, it is never one big string / one big object)           */
/*  - repeated texts go to the shared strings, the Shift column keeps    */
/*    the template's formula with a cached value (so the file opens      */
/*    without running the GetShift macro 584k times)                     */
/*  - columns added to a table take the free column right after it;     */
/*    the Hours table is not touched (it is the user's own)             */
/* ================================================================== */

const colToNum = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const numToCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const esc = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Row = { attrs: string; cells: Map<number, string> };
export type ProductionWriteResult = { file: string; bytes: number; sheetBytes: number; createdSheet?: string; tables: { name: string; rows: number; ref: string; created?: boolean }[]; removedColumns?: { table: string; column: string }[]; removedTables?: { name: string; ref: string; columns: string[] }[]; removedTitles?: { ref: string; text: string }[] };

export async function WriteProductionIntoWorkbook(file: string, sheetName: string, build: ProductionBuild, opts: { resetStrings?: boolean; strict?: boolean; keep?: string[] } = {}): Promise<ProductionWriteResult> {
  const resetStrings = opts.resetStrings ?? true;
  const strict = opts.strict === true;
  const zip = await JSZip.loadAsync(readFileSync(file));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const put = (p: string, data: string | Buffer) => zip.file(p, data, { createFolders: false });

  let wb = await text("xl/workbook.xml");
  let wbRels = await text("xl/_rels/workbook.xml.rels");
  let contentTypes = await text("[Content_Types].xml");
  // a template without the sheet is not an error: the sheet is created (any .xlsm works as a template)
  let sheetPath: string, relsPath: string, sheetFull: Buffer;
  let createdSheet: string | undefined;
  const sheetTag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${sheetName}"`));
  if (sheetTag) {
    const rid = /r:id="([^"]+)"/.exec(sheetTag)![1];
    const relTag = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
    sheetPath = "xl/" + /Target="([^"]+)"/.exec(relTag)![1].replace(/^\/?(xl\/)?/, "");
    relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
    // the sheet can be hundreds of MB when the output of a previous run is the template: keep the rows as a buffer and parse them one by one
    sheetFull = await zip.file(sheetPath)!.async("nodebuffer");
  } else {
    const sheetNos = Object.keys(zip.files).map((p) => Number(/^xl\/worksheets\/sheet(\d+)\.xml$/.exec(p)?.[1] ?? 0));
    const no = Math.max(0, ...sheetNos) + 1;
    const sheetIds = [...wb.matchAll(/<sheet [^>]*?sheetId="(\d+)"/g)].map((m) => Number(m[1]));
    const relIds = [...wbRels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
    const rid = `rId${Math.max(0, ...relIds) + 1}`;
    wbRels = wbRels.replace("</Relationships>", `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${no}.xml"/></Relationships>`);
    wb = wb.replace("</sheets>", `<sheet name="${esc(sheetName)}" sheetId="${Math.max(0, ...sheetIds) + 1}" r:id="${rid}"/></sheets>`);
    contentTypes = contentTypes.replace("</Types>", `<Override PartName="/xl/worksheets/sheet${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
    sheetPath = `xl/worksheets/sheet${no}.xml`;
    relsPath = `xl/worksheets/_rels/sheet${no}.xml.rels`;
    sheetFull = Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData></sheetData></worksheet>`, "utf8");
    createdSheet = sheetName;
  }
  const sdS = sheetFull.indexOf("<sheetData>"), sdE = sheetFull.lastIndexOf("</sheetData>");
  if (sdS < 0 || sdE < 0) throw new Error("sheetData not found");
  let sheet = sheetFull.subarray(0, sdS).toString("utf8") + "<sheetData></sheetData>" + sheetFull.subarray(sdE + "</sheetData>".length).toString("utf8");
  let sheetRels = zip.file(relsPath) ? await text(relsPath) : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;

  // shared strings: new texts are appended; a workbook without that part gets one
  if (!zip.file("xl/sharedStrings.xml")) {
    zip.file("xl/sharedStrings.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="0" uniqueCount="0"></sst>`);
    const relIds2 = [...wbRels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
    wbRels = wbRels.replace("</Relationships>", `<Relationship Id="rId${Math.max(0, ...relIds2) + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
    if (!/PartName="\/xl\/sharedStrings.xml"/.test(contentTypes)) contentTypes = contentTypes.replace("</Types>", `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`);
  }
  let sst = await text("xl/sharedStrings.xml");
  // texts written by a previous run (marked) belong to cells that are rewritten now: drop them so nothing piles up from run to run
  let prevRefs = 0;
  // the strings written by the previous RUN are dropped - once per run: the first pass of the run truncates,
  // a later pass (another sheet of the same workbook) only appends, otherwise it would cut the strings the
  // first pass just wrote and every reader would see wrong texts
  if (resetStrings) {
    const mk = /<!--prod-generated:(\d+):(\d+)-->/.exec(sst);
    if (mk) { prevRefs = Number(mk[2]); sst = sst.slice(0, mk.index) + "</sst>"; sst = sst.replace(/uniqueCount="\d+"/, `uniqueCount="${mk[1]}"`); }
  }
  const uniqueBase = Number(/uniqueCount="(\d+)"/.exec(sst)![1]);
  const sstNew = new Map<string, number>();
  let sstRefs = 0;
  const sstIndex = (s: string) => { let i = sstNew.get(s); if (i === undefined) { i = uniqueBase + sstNew.size; sstNew.set(s, i); } sstRefs++; return i; };

  // tables of the template
  const tableXml = new Map<string, { path: string; xml: string }>();
  let maxTableNo = 0, maxTableId = 0;
  for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
    const x = await text(p);
    maxTableNo = Math.max(maxTableNo, Number(/table(\d+)\.xml$/.exec(p)![1]));
    maxTableId = Math.max(maxTableId, Number(/<table [^>]*? id="(\d+)"/.exec(x)?.[1] ?? 0));
    const n = /<table [^>]*? name="([^"]+)"/.exec(x)?.[1]; if (n) tableXml.set(n, { path: p, xml: x });
  }

  // sheetData -> rows
  const sdStart = sheet.indexOf("<sheetData>"), sdEnd = sheet.indexOf("</sheetData>");
  const rows = new Map<number, Row>();
  {
    // the data area of the production tables is rewritten anyway: its old cells (the previous run's rows) are not even loaded
    const areas: [number, number, number][] = []; // c1, c2, header row
    for (const t of build.tables) {
      const x = tableXml.get(t.name)?.xml; const m = x && /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)\d+"/.exec(x);
      if (m) areas.push([colToNum(m[1]), colToNum(m[3]), Number(m[2])]);
    }
    const inArea = (c: number, r: number) => areas.some(([a, b, h]) => r > h + 1 && c >= a && c <= b);
    let pos = sdS + "<sheetData>".length;
    for (;;) {
      const i = sheetFull.indexOf("<row ", pos);
      if (i < 0 || i >= sdE) break;
      const tagEnd = sheetFull.indexOf(">", i);
      const selfClosed = sheetFull[tagEnd - 1] === 0x2f;
      const end = selfClosed ? tagEnd + 1 : sheetFull.indexOf("</row>", tagEnd) + 6;
      pos = end;
      const seg = sheetFull.toString("utf8", i, end);
      const m = /<row ([^>]*?)(\/>|>([\s\S]*?)<\/row>)/.exec(seg)!;
      const attrs = m[1]; const r = Number(/\br="(\d+)"/.exec(attrs)![1]);
      const keep = attrs.replace(/\br="\d+"/, "").replace(/\bspans="[^"]*"/, "").replace(/\bhidden="1"/, "").replace(/\s+/g, " ").trim();
      const cells = new Map<number, string>();
      for (const c of (m[3] ?? "").matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)) { const col = colToNum(c[1]); if (!inArea(col, r)) cells.set(col, c[0]); }
      if (cells.size || r <= 5) rows.set(r, { attrs: keep, cells }); // rows that only held old table data are not kept
    }
  }
  const rowOf = (r: number) => rows.get(r) ?? (rows.set(r, { attrs: "", cells: new Map() }), rows.get(r)!);
  const styleOfCell = (r: number, c: number) => /\bs="(\d+)"/.exec(rows.get(r)?.cells.get(c) ?? "")?.[1];

  const cellXml = (c: number, r: number, style: string | undefined, v: Cell, unique: boolean, formula?: string): string => {
    const ref = `${numToCol(c)}${r}`; const s = style ? ` s="${style}"` : "";
    if (v === null || v === "") return `<c r="${ref}"${s}/>`;
    if (typeof v === "number") return `<c r="${ref}"${s}><v>${Number.isFinite(v) ? v : 0}</v></c>`;
    if (typeof v === "object") return formula ? `<c r="${ref}"${s} t="str"><f>${formula}</f><v>${v.v}</v></c>` : `<c r="${ref}"${s} t="str"><v>${v.v}</v></c>`;
    if (unique) return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    return `<c r="${ref}"${s} t="s"><v>${sstIndex(esc(v))}</v></c>`;
  };

  // styles are resolved from the template's own styles.xml (style ids differ between templates)
  const stylesXml = await text("xl/styles.xml");
  // the user's own table style when the template defines it; a workbook without it gets a built-in one
  const tableStyle = /<tableStyle [^>]*name="Sabry"/.test(stylesXml) ? "Sabry" : "TableStyleMedium2";
  const fmtCodes = new Map<number, string>([...stylesXml.matchAll(/<numFmt numFmtId="(\d+)" formatCode="([^"]*)"/g)].map((m) => [Number(m[1]), m[2]]));
  const xfList = [...(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml)?.[1] ?? "").matchAll(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].map((m) => m[0]);
  const isDateTimeXf = (i: number) => {
    const id = Number(/numFmtId="(\d+)"/.exec(xfList[i] ?? "")?.[1] ?? 0);
    const code = (fmtCodes.get(id) ?? "").replace(/\\./g, "").replace(/"[^"]*"/g, "");
    return id === 22 || (/[dy]/i.test(code) && /h/i.test(code));
  };
  let dateTimeStyle: string | undefined;
  {
    // the datetime style is taken from a template column that holds a date (the IO table's Start, or the
    // operating modes' Start when the template's IO table no longer has that column)
    for (const tname of ["Production_Operational_IO", "Production_Operating_Modes"]) {
      const tb = tableXml.get(tname);
      if (!tb) continue;
      const m = /\bref="([A-Z]+)(\d+):/.exec(tb.xml.match(/<table [^>]*>/)![0]);
      if (!m) continue;
      const names0 = [...tb.xml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((x) => normName(x[1]));
      const idx = names0.indexOf("start");
      if (idx < 0) continue;
      const st = styleOfCell(Number(m[2]) + 1, colToNum(m[1]) + idx);
      if (st && isDateTimeXf(Number(st))) { dateTimeStyle = st; break; }
    }
    if (!dateTimeStyle) { const i = xfList.findIndex((_x, k) => isDateTimeXf(k) && !/fillId="[1-9]/.test(xfList[k])); if (i >= 0) dateTimeStyle = String(i); }
  }

  type Live = { name: string; c1: number; ncols: number; hdr: number; count: number; styles: (string | undefined)[]; formula: string; outMap: number[]; width: number; it: Generator<Cell[]> };
  const live: Live[] = [];
  const result: ProductionWriteResult = { file, bytes: 0, sheetBytes: 0, tables: [], removedColumns: [], removedTables: [], removedTitles: [] };

  /* -------------------------------------------------------------- */
  /* STRICT: a table on this sheet that his design does not have is   */
  /* removed, with its part, its relationship, its cells and its       */
  /* content type.                                                     */
  /* -------------------------------------------------------------- */
  if (strict && opts.keep) {
    const drop = DropExtraTables({ sheet, sheetRels, contentTypes, tables: tableXml, rows, keep: opts.keep });
    sheet = drop.sheet; sheetRels = drop.sheetRels; contentTypes = drop.contentTypes;
    for (const d of drop.deleted) { zip.remove(d.path); tableXml.delete(d.name); }
    for (const r of drop.removed) result.removedTables!.push({ name: r.name, ref: r.ref, columns: r.columns });
    if (drop.removed.length) {
      const prune = PruneTableRefs(wb, drop.removed.map((r) => r.name));
      wb = prune.workbook;
      for (const n of prune.pruned.definedNames) build.issues.push(`the table "${n}" is gone, so the workbook's name for it was removed too`);
      for (const n of prune.pruned.modelTables) build.issues.push(`the table "${n}" is gone, so its data-model table was removed too`);
      for (const n of prune.pruned.modelRelationships) build.issues.push(`the table "${n}" is gone, so the data-model links to it were removed too`);
      if (zip.file("xl/connections.xml")) {
        const conn = PruneConnectionRefs(await text("xl/connections.xml"), drop.removed.map((r) => r.name));
        if (conn.removed.length) put("xl/connections.xml", conn.connections);
        for (const n of conn.removed) build.issues.push(`the table "${n}" is gone, so the connection made for it was removed too`);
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
    const sstList = [...sst.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""));
    const titles = DropOrphanTitles({ sheet, tables: kept, gone, hdr: hdr || 5, rows, strings: sstList });
    sheet = titles.sheet;
    titles.removed.forEach((t) => { result.removedTitles!.push(t); build.issues.push(`the title ${t.ref}${t.text ? ` ("${t.text}")` : ""} sat above a table his design does not have, so it was removed`); });
  }

  if (createdSheet) result.createdSheet = createdSheet;
  let maxRow = 0; for (const k of rows.keys()) if (k > maxRow) maxRow = k;

  /* ------------------------------------------------------------------ */
  /* A table that the template does not have at all is CREATED here.      */
  /* Placement: to the RIGHT of everything the sheet uses, with two empty */
  /* columns between the new table and the last used column, on the same  */
  /* header row as the existing production tables. Rows grow with every   */
  /* run (10 days, 31 days), columns do not, so a column position is the  */
  /* one that cannot be run over by a later, longer run.                  */
  /* ------------------------------------------------------------------ */
  const usedCols = (() => {
    let m = 0;
    for (const t of build.tables) {
      const x = tableXml.get(t.name)?.xml;
      const r = x && /<table [^>]*? ref="[A-Z]+\d+:([A-Z]+)\d+"/.exec(x);
      if (r) m = Math.max(m, colToNum(r[1]));
    }
    for (const row of rows.values()) for (const c of row.cells.keys()) m = Math.max(m, c);
    for (const x of sheet.matchAll(/<mergeCell ref="[A-Z]+\d+:([A-Z]+)\d+"\/>/g)) m = Math.max(m, colToNum(x[1]));
    return m;
  })();
  let safeCol = usedCols + 2;
  const headerRow = (() => {
    const hs = build.tables.map((t) => {
      const x = tableXml.get(t.name)?.xml;
      const m = x && /<table [^>]*? ref="[A-Z]+(\d+):/.exec(x);
      return m ? Number(m[1]) : 0;
    }).filter((n) => n > 0);
    return hs.length ? Math.min(...hs) : 5;
  })();
  const created: { name: string; ref: string; columns: string[] }[] = [];
  const tableName = (raw: string) => { // Excel: no spaces, must not look like a cell reference, must be unique
    let n = raw.replace(/[^A-Za-z0-9_.\\]/g, "_");
    if (!/^[A-Za-z_\\]/.test(n)) n = "_" + n;
    if (/^[A-Za-z]{1,3}\d+$/.test(n)) n = "_" + n;
    let base = n, k = 2;
    while ([...tableXml.keys()].some((q) => q.toLowerCase() === n.toLowerCase())) n = `${base}_${k++}`;
    return n;
  };
  const createTable = (t: (typeof build.tables)[number]): { path: string; xml: string } => {
    const row = headerRow;
    const col = safeCol;
    const cols = t.columns;
    const ref = `${numToCol(col)}${row}:${numToCol(col + cols.length - 1)}${row + Math.max(t.count, 1)}`;
    const no = ++maxTableNo;
    const id = ++maxTableId;
    const name = tableName(t.name);
    const path = `xl/tables/table${no}.xml`;
    // the sheet relationship for the new table part
    const relIds = [...sheetRels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
    const rid = `rId${Math.max(0, ...relIds) + 1}`;
    sheetRels = sheetRels.replace("</Relationships>", `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table${no}.xml"/></Relationships>`);
    // the part must be declared in [Content_Types].xml
    contentTypes = contentTypes.replace("</Types>", `<Override PartName="/xl/tables/table${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>`);
    // and the sheet must point at it
    if (/<tableParts count="(\d+)">/.test(sheet)) {
      sheet = sheet.replace(/<tableParts count="(\d+)">([\s\S]*?)<\/tableParts>/, (_m, n: string, inner: string) => `<tableParts count="${Number(n) + 1}">${inner}<tablePart r:id="${rid}"/></tableParts>`);
    } else {
      const block = `<tableParts count="1"><tablePart r:id="${rid}"/></tableParts>`;
      sheet = /<extLst/.test(sheet) ? sheet.replace("<extLst", block + "<extLst") : sheet.replace("</worksheet>", block + "</worksheet>");
    }
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${esc(name)}" displayName="${esc(name)}" ref="${ref}" totalsRowShown="0">` +
      `<autoFilter ref="${ref}"/><tableColumns count="${cols.length}">` +
      cols.map((c, i) => `<tableColumn id="${i + 1}" name="${esc(c)}"/>`).join("") +
      `</tableColumns><tableStyleInfo name="${tableStyle}" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`;
    // the header row, in the same style the existing tables' headers use
    const hStyle = live[0] ? styleOfCell(live[0].hdr, live[0].c1) : undefined;
    cols.forEach((c, i) => rowOf(row).cells.set(col + i, cellXml(col + i, row, hStyle, c, true)));
    created.push({ name, ref, columns: cols });
    safeCol = col + cols.length + 2; // the next created table starts two columns further right
    if (row + Math.max(t.count, 1) > maxRow) maxRow = row + Math.max(t.count, 1);
    tableXml.set(t.name, { path, xml });
    return { path, xml };
  };

  for (const t of build.tables) {
    // a table the template does not have is created, not fatal; an existing one is filled by header name as before
    const made = tableXml.has(t.name) ? undefined : createTable(t);
    const tx = made ?? tableXml.get(t.name)!;
    const wasCreated = !!made;

    /* ---------------------------------------------------------------- */
    /* STRICT: the table is his design exactly, before a value is written */
    /* His columns, his order, his spellings; the columns of the template */
    /* that are not in his list are removed with their header and cells.  */
    /* A column that survives keeps its tableColumn element (uid,         */
    /* dataDxfId, calculatedColumnFormula ...) and only moves, and its    */
    /* data style follows it.                                            */
    /* ---------------------------------------------------------------- */
    if (strict && !wasCreated) {
      /* ---------------------------------------------------------------- */
      /* HIS DESIGN, EXACTLY: his columns, his order, his spellings.       */
      /* A column of the template that is not in his list is removed with  */
      /* its header and its cells; a column he has and the template has    */
      /* not is created; a column that survives keeps its own tableColumn  */
      /* element (uid, dataDxfId, calculatedColumnFormula ...) and only    */
      /* moves. His width may not fit where the template has the table:    */
      /* then it is placed at the nearest free place of that width, never  */
      /* over another table, a title or a cell.                           */
      /* ---------------------------------------------------------------- */
      const plan = PlanStrictColumns(tx.xml, t.columns);
      const head = /\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(tx.xml.match(/<table [^>]*>/)![0])!;
      const oldC1 = colToNum(head[1]), oldC2 = colToNum(head[3]), hdr = Number(head[2]), oldEnd = Number(head[4]);
      const oldWidth = oldC2 - oldC1 + 1;
      const rowsTo = hdr + t.count;
      const ownParts = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
      // only what sits on the same rows counts: the titles above the tables share their columns and are the user's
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
      if (start === undefined) throw new Error(`${t.name}: his ${plan.width} columns do not fit on ${sheetName} without writing over another table, a title or a cell`);
      // the style of every column follows its column, not the position
      const dataStyles = plan.src.map((s, j) => styleOfCell(hdr + 1, oldC1 + (s ?? Math.min(j, oldWidth - 1))));
      const headStyles = plan.src.map((s, j) => styleOfCell(hdr, oldC1 + (s ?? 0)) ?? styleOfCell(hdr, oldC1));
      // the place the table leaves is cleared: no old column, no old header, no old row stays behind
      for (const [r, row] of rows) if (r >= hdr) for (let c = oldC1; c <= oldC2; c++) row.cells.delete(c);
      if (start !== oldC1) build.issues.push(`${t.name}: his ${plan.width} columns do not fit at ${numToCol(oldC1)}, so the table sits at ${numToCol(start)}..${numToCol(start + plan.width - 1)}; the title above it is untouched`);
      const c1 = start, newC2 = start + plan.width - 1;
      const hrow = rowOf(hdr);
      plan.names.forEach((nm, j) => hrow.cells.set(c1 + j, cellXml(c1 + j, hdr, headStyles[j], nm, true)));
      const srow = rowOf(hdr + 1);
      plan.names.forEach((_nm, j) => srow.cells.set(c1 + j, cellXml(c1 + j, hdr + 1, dataStyles[j], null, true)));
      tx.xml = tx.xml.replace(/<tableColumns\b[\s\S]*?<\/tableColumns>/, plan.tableColumnsXml)
        .replace(/(<table [^>]*? )ref="[^"]*"/, `$1ref="${numToCol(c1)}${hdr}:${numToCol(newC2)}${oldEnd}"`)
        .replace(/(<autoFilter ref=")[^"]*"/, `$1${numToCol(c1)}${hdr}:${numToCol(newC2)}${oldEnd}"`);
      plan.removed.forEach((c) => result.removedColumns!.push({ table: t.name, column: c }));
      plan.added.forEach((c) => build.issues.push(`${t.name}: his design has the column "${c}" and the template table did not, so it was added`));
    }
    const ref = /\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(tx.xml.match(/<table [^>]*>/)![0])!;
    const c1 = colToNum(ref[1]), c2 = colToNum(ref[3]), hdr = Number(ref[2]);
    if (/totalsRowCount="1"/.test(tx.xml)) throw new Error(`table ${t.name} has a totals row`);
    // a renamed column of our own table: rename it here, in place, instead of appending a second column
    const renames = OWN_RENAMES[t.name];
    if (renames && !wasCreated) {
      const have = [...tx.xml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => m[1]);
      let x = tx.xml;
      let touched = false;
      for (const [from, to] of Object.entries(renames)) {
        if (have.some((n) => normName(n) === normName(to))) continue; // already has the new name
        const j = have.findIndex((n) => normName(n) === normName(from));
        if (j < 0) continue;
        x = x.replace(`name="${esc(from)}"`, `name="${esc(to)}"`);
        const c = c1 + j;
        rowOf(hdr).cells.set(c, cellXml(c, hdr, styleOfCell(hdr, c), to, true));
        have[j] = to;
        touched = true;
      }
      if (touched) tx.xml = x;
    }
    // the columns the template table has, matched to the builder's columns by header name (State / Hour ID already there: filled in place)
    const names = [...tx.xml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
    const oldCols = c2 - c1 + 1;
    if (names.length !== oldCols) throw new Error(`table ${t.name}: ${names.length} column definitions but the range is ${oldCols} columns wide`);
    const canon = t.columns.map(normName);
    const fillSet = t.fill ? new Set(t.fill) : undefined;
    const outMap = names.map((n) => { const k = canon.indexOf(normName(n)); return k >= 0 && fillSet && !fillSet.has(canon[k]) ? -1 : k; });
    let missing = t.columns.filter((_c, i) => !names.some((n) => normName(n) === canon[i]));
    // a table the template owns the column list of: nothing is ever appended to it
    if (t.noAppend) missing = [];
    const unknown = names.filter((_n, j) => outMap[j] < 0);
    const dup = names.filter((n, j) => names.findIndex((m) => normName(m) === normName(n)) !== j);
    if (dup.length) throw new Error(`table ${t.name}: duplicate column names in the template: ${dup.join(", ")}`);
    // columns the template does not have are appended right after the table: those cells must be empty,
    // and they must not fall inside another table's range or a merged range even when that range is empty
    const reservedCols = (() => {
      const s = new Set<number>();
      // only the tables of THIS sheet: the workbook has tables on other sheets too, and their columns mean nothing here
      const ownParts = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
      for (const [n, t2] of tableXml) {
        if (n === t.name || !ownParts.has(t2.path)) continue;
        const m = /<table [^>]*? ref="([A-Z]+)\d+:([A-Z]+)\d+"/.exec(t2.xml);
        if (m) for (let c = colToNum(m[1]); c <= colToNum(m[2]); c++) s.add(c);
      }
      for (const m of sheet.matchAll(/<mergeCell ref="([A-Z]+)\d+:([A-Z]+)\d+"\/>/g)) for (let c = colToNum(m[1]); c <= colToNum(m[2]); c++) s.add(c);
      return s;
    })();
    const canAppend = (list: string[]) => list.every((_n, j) => {
      const c = c2 + 1 + j;
      if (reservedCols.has(c)) return false;
      for (const [r, row] of rows) if (r >= hdr && /<v>|<is>/.test(row.cells.get(c) ?? "")) return false;
      return true;
    });
    // a missing column is never fatal, and it is never written over anything:
    //  - all of them fit in the free cells right after the table -> they are appended to the table itself
    //  - one of them does not fit (another table or content sits there) -> they ALL go to a companion table
    //    on the right of the sheet, on the same rows, joined by the table's first column (see below)
    const skipped: string[] = [];
    let companionCols: string[] = [];
    // a companion table from an earlier run that is not needed any more (he added the column to his table
    // in the meantime, or it fits now): its generated rows are cleared so no stale copy of the data stays
    const staleCompanion = (() => {
      const nm = `${t.name}_Extra`;
      const old = tableXml.get(nm);
      if (!old || (missing.length && !canAppend(missing))) return undefined;
      const m = /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(old.xml);
      if (!m) return undefined;
      const c1 = colToNum(m[1]), c2 = colToNum(m[3]), h2 = Number(m[2]);
      for (const [r, row] of rows) if (r > h2) for (let c = c1; c <= c2; c++) row.cells.delete(c);
      return { name: nm, ref: `${m[1]}${m[2]}:${m[3]}${m[4]}`, columns: [...old.xml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((x) => x[1]) };
    })();
    // no companion tables (no new schema): append the columns that fit in the free cells next to the table, report the rest
    if (missing.length && !canAppend(missing)) {
      let k = 0; while (k < missing.length && canAppend(missing.slice(0, k + 1))) k++;
      skipped.push(...missing.slice(k)); missing = missing.slice(0, k);
    }
    const ncols = oldCols + missing.length;
    const all = names.concat(missing);
    const textStyle = styleOfCell(hdr + 1, c1);
    const resolve = (v: string | undefined) => (v === "@datetime" ? dateTimeStyle : v === "@text" ? textStyle : v);
    const styles = all.map((n, j) => resolve(t.styleOverride?.[normName(n)]) ?? (j < oldCols ? styleOfCell(hdr + 1, c1 + j) : undefined) ?? resolve(t.defaultStyle[normName(n)]) ?? (j >= oldCols ? textStyle : undefined));
    for (const [r, row] of rows) if (r > hdr) for (let c = c1; c < c1 + ncols; c++) row.cells.delete(c);
    outMap.push(...missing.map((m) => t.columns.indexOf(m)));
    const formula = /<calculatedColumnFormula>([\s\S]*?)<\/calculatedColumnFormula>/.exec(tx.xml)?.[1] ?? "";
    const hStyle = styleOfCell(hdr, c2);
    missing.forEach((name, j) => rowOf(hdr).cells.set(c2 + 1 + j, cellXml(c2 + 1 + j, hdr, hStyle, name, true)));
    const end = hdr + Math.max(t.count, 1);
    const newRef = `${ref[1]}${hdr}:${numToCol(c1 + ncols - 1)}${end}`;
    let x = tx.xml;
    x = x.replace(/(<table [^>]*? )ref="[^"]*"/, `$1ref="${newRef}"`);
    x = x.replace(/<autoFilter ref="[^"]*"([^>]*?)(\/>|>[\s\S]*?<\/autoFilter>)/, `<autoFilter ref="${newRef}"$1/>`);
    if (missing.length) {
      let nid = Math.max(...[...x.matchAll(/<tableColumn id="(\d+)"/g)].map((m) => Number(m[1])));
      x = x.replace("</tableColumns>", missing.map((n) => `<tableColumn id="${++nid}" name="${esc(n)}"/>`).join("") + "</tableColumns>").replace(/<tableColumns count="\d+"/, `<tableColumns count="${ncols}"`);
    }
    tx.xml = x;
    if (hdr + t.count > maxRow) maxRow = hdr + t.count;
    live.push({ name: t.name, c1, ncols, hdr, count: t.count, styles, formula, outMap, width: t.columns.length, it: t.rows() });

    /* ---------------------------------------------------------------- */
    /* Columns that had no room next to the table: a COMPANION table.     */
    /* Same header row and the same rows as the table (row 6 of one is    */
    /* row 6 of the other), first column = the table's own first column   */
    /* (the ID), then the missing columns in the builder's order. It is   */
    /* placed to the right of everything the sheet uses, so nothing of    */
    /* the user's is moved or overwritten. A companion that a previous    */
    /* run created is reused, not created again.                          */
    /* ---------------------------------------------------------------- */
    let companion: { name: string; ref: string; columns: string[] } | undefined;
    if (companionCols.length) {
      const wanted = `${t.name}_Extra`;
      const cols = [names[0], ...companionCols];
      const have = tableXml.get(wanted);
      const haveCols = have ? [...have.xml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => m[1]) : [];
      const reusable = !!have && cols.every((c) => haveCols.some((h) => normName(h) === normName(c)));
      const spec: any = { name: wanted, columns: cols, count: t.count };
      const made = reusable ? undefined : createTable(spec);
      const cxml = (made ?? have)!.xml;
      const cref = /<table [^>]*? ref="([A-Z]+)(\d+):([A-Z]+)\d+"/.exec(cxml)!;
      const cc1 = colToNum(cref[1]), chdr = Number(cref[2]);
      const cnames = [...cxml.matchAll(/<tableColumn [^>]*?name="([^"]*)"/g)].map((m) => m[1]);
      const cstyles = cnames.map((n) => resolve(t.defaultStyle[normName(n)]) ?? styleOfCell(chdr + 1, cc1) ?? textStyle);
      // the previous run's cells in this block are dropped, exactly like the main tables' data area
      for (const [r, row] of rows) if (r > chdr) for (let c = cc1; c < cc1 + cnames.length; c++) row.cells.delete(c);
      live.push({ name: spec.name, c1: cc1, ncols: cnames.length, hdr: chdr, count: t.count, styles: cstyles,
        formula: "", outMap: cnames.map((n) => t.columns.findIndex((b) => normName(b) === normName(n))),
        width: t.columns.length, it: t.rows() });
      companion = { name: spec.name, ref: `${cref[1]}${cref[2]}:${cref[3]}${chdr + Math.max(t.count, 1)}`, columns: cnames };
    }
    result.tables.push({ name: t.name, rows: t.count, ref: newRef, appended: missing, notFilled: unknown, skipped, created: wasCreated, companion, staleCompanion } as any);
  }

  // the table Hours is the user's own table in the template: it is never created, changed or checked here (Hour ID values are H-00..H-23)

  // a merged range below the headers of the PRODUCTION sheet (J120:M121) would sit on top of the new rows.
  // No other sheet is ever touched like this: its merged cells are the user's layout.
  if (sheetName === PRODUCTION_SHEET) sheet = sheet.replace(/<mergeCells count="\d+">([\s\S]*?)<\/mergeCells>/, (_m, inner: string) => {
    const keep = [...inner.matchAll(/<mergeCell ref="([A-Z]+)(\d+):[A-Z]+\d+"\/>/g)].filter((m) => Number(m[2]) <= 5).map((m) => m[0]);
    // Excel repairs a mergeCells element that lists no range: the element goes with the last range
    return keep.length ? `<mergeCells count="${keep.length}">${keep.join("")}</mergeCells>` : "";
  });

  // sheetData, row by row, in chunks
  const chunks: Buffer[] = [];
  let buf: string[] = [], size = 0;
  const flush = () => { if (buf.length) { chunks.push(Buffer.from(buf.join(""), "utf8")); buf = []; size = 0; } };
  const push = (s: string) => { buf.push(s); size += s.length; if (size > 4_000_000) flush(); };
  push("<sheetData>");
  for (let r = 1; r <= maxRow; r++) {
    const row = rows.get(r);
    let cells = row?.cells;
    let extra: Map<number, string> | undefined;
    for (const t of live) {
      if (r <= t.hdr || r > t.hdr + t.count) continue;
      const v = t.it.next().value as Cell[];
      if (v.length !== t.width) throw new Error(`${t.name}: row ${r} has ${v.length} values, expected ${t.width}`);
      extra ??= new Map();
      for (let j = 0; j < t.ncols; j++) { const k = t.outMap[j]; extra.set(t.c1 + j, cellXml(t.c1 + j, r, t.styles[j], k < 0 ? null : v[k], k === 0, t.formula)); }
    }
    if (!cells && !extra) continue;
    const all = extra ? new Map([...(cells ?? []), ...extra]) : cells!;
    const attrs = row?.attrs ? " " + row.attrs : "";
    push(`<row r="${r}"${attrs}>${[...all.keys()].sort((a, b) => a - b).map((k) => all.get(k)).join("")}</row>`);
  }
  push("</sheetData>");
  flush();
  for (const t of live) if (!t.it.next().done) throw new Error(`${t.name}: more rows than announced`);
  const head = Buffer.from(sheet.slice(0, sdStart).replace(/<dimension ref="A1:([A-Z]+)\d+"\/>/, `<dimension ref="A1:$1${maxRow}"/>`), "utf8");
  const tail = Buffer.from(sheet.slice(sdEnd + "</sheetData>".length), "utf8");
  const sheetBuf = Buffer.concat([head, ...chunks, tail]);
  chunks.length = 0;

  // shared strings
  const add = [...sstNew.keys()].map((s) => `<si><t xml:space="preserve">${s}</t></si>`).join("");
  const count = Number(/\bcount="(\d+)"/.exec(sst)![1]);
  sst = sst.replace(/\bcount="\d+"/, `count="${count - prevRefs + sstRefs}"`).replace(/uniqueCount="\d+"/, `uniqueCount="${uniqueBase + sstNew.size}"`).replace("</sst>", (resetStrings ? `<!--prod-generated:${uniqueBase}:${sstRefs}-->` : "") + add + "</sst>");

  put(sheetPath, sheetBuf);
  put(relsPath, sheetRels);
  put("xl/sharedStrings.xml", sst);
  put("[Content_Types].xml", contentTypes);
  put("xl/workbook.xml", wb);
  put("xl/_rels/workbook.xml.rels", wbRels);
  for (const { path, xml } of tableXml.values()) put(path, xml);
  // the string table's count is the number of cells that really point at it, not the sum of two runs
  await FixSharedStrings(zip);

  const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 4 } });
  writeFileSync(file, out);
  result.bytes = out.length;
  result.sheetBytes = sheetBuf.length;
  return result;
}

const PRODUCTION_SHEET = "DataBase - Production Daily";

/**
 * Columns of OUR OWN generated tables that were renamed after the fact.
 * The table is not rebuilt: its tableColumn and its header cell are renamed in place, so a workbook that
 * still holds the old name (written by an earlier run) keeps its rows and gains no duplicate column.
 * Nothing here ever touches a table the user owns.
 */
const OWN_RENAMES: Record<string, Record<string, string>> = {
  
};

/** builds the production tables from this run and writes them into the output workbook (rewritten in place) */
/** Buffer_Master into the machine sheet (the Buffer_Log is written with the production tables, in the same pass) */
export async function WriteBufferTables(buffers: BufferSpec[], workbookFile: string, machines: AnyMachine[]): Promise<ProductionWriteResult | undefined> {
  if (!existsSync(workbookFile)) return undefined;
  const master = BuildBufferMaster(buffers, machines);
  const res = await WriteProductionIntoWorkbook(workbookFile, BUFFER_MASTER_SHEET, master as any, { resetStrings: false, strict: true });
  const made = res.tables.filter((t) => t.created).map((t) => `${t.name}: the template has no such table, so it was created at ${t.ref}`);
  if (res.createdSheet) made.push(`the template has no sheet "${res.createdSheet}", so it was created`);
  if (made.length || master.issues.length) {
    const file = at("output/production_issues.json");
    const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    writeFileSync(file, JSON.stringify({ ...old, issues: [...(old.issues ?? []), ...master.issues, ...made], buffers: { ...(old.buffers ?? {}), master: master.stats } }, null, 2));
  }
  return res;
}

export async function WriteProductionTables(report: FullReport, timeline: TimelineEvent[], simStart: Date, machines: AnyMachine[], workbookFile: string, buffers: BufferSpec[] = [], opts: { strict?: boolean } = {}): Promise<(ProductionWriteResult & { build: ProductionBuild }) | undefined> {
  if (!existsSync(workbookFile)) return undefined;
  const build = BuildProductionTables(report, timeline, simStart, machines);
  // the buffer log is written in the same pass: the production sheet is parsed and rewritten once
  if (buffers.length) {
    const log = BuildBufferLog(report, buffers);
    build.tables.push(...log.tables);
    build.issues.push(...log.issues);
    (build.stats as any).buffers = log.stats;
  }
  mkdirSync(at("output"), { recursive: true });
  writeFileSync(at("output/production_issues.json"), JSON.stringify({ stats: build.stats, issues: build.issues }, null, 2));
  const result = await WriteProductionIntoWorkbook(workbookFile, PRODUCTION_SHEET, build, opts.strict ? { strict: true, keep: build.tables.map((t) => t.name) } : {});
  // a column the template does not have and that had no free column next to the table: the run is fine, the column is just missing
  const notes = result.tables.flatMap((t: any) => (t.skipped ?? []).map((c: string) =>
    `${t.name}: the template has no column "${c}" and no free column next to the table, so it was not written - add a column named "${c}" inside that table and it is filled in place on the next run`));
  const made = result.tables.filter((t) => t.created).map((t) => `${t.name}: the template has no such table, so it was created in the production sheet at ${t.ref} (${t.columns ?? ""})`.replace(" ()", ""));
  // a companion table from an earlier run that is no longer needed: its rows were cleared
  const stale = result.tables.filter((t: any) => t.staleCompanion).map((t: any) =>
    `${t.name}: the table has the column(s) now, so the companion table ${t.staleCompanion.name} (${t.staleCompanion.ref}) is no longer written - its generated rows were cleared, the table itself can be deleted`);
  // a column the template does not have and that had no free cell next to the table: it was created in a companion table
  const companions = result.tables.filter((t: any) => t.companion).map((t: any) =>
    `${t.name}: the template has no column(s) ${t.companion.columns.slice(1).map((c: string) => `"${c}"`).join(", ")} and the cell next to the table is not empty, so they were created in the table ${t.companion.name} at ${t.companion.ref} - the same rows as ${t.name}, joined by ${t.companion.columns[0]}`);
  if (result.createdSheet) made.push(`the template has no sheet "${result.createdSheet}", so it was created in the workbook`);
  if (notes.length || made.length || companions.length || stale.length) writeFileSync(at("output/production_issues.json"), JSON.stringify({ stats: build.stats, issues: [...build.issues, ...notes, ...companions, ...made, ...stale], created: result.tables.filter((t) => t.created), companions: result.tables.filter((t: any) => t.companion).map((t: any) => t.companion) }, null, 2));
  // the build travels with the result: the cost tables on DataBase-Bills are built from its maintenance jobs
  return { ...result, build };
}
