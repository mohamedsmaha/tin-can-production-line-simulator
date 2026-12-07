/* ================================================================== */
/* STRICT SCHEMA: his design, exactly.                                  */
/*                                                                      */
/* The user's workbook is written into a copy of his own .xlsm, and his  */
/* template's tables are not always his design: an old table is still    */
/* there, a table has columns the design no longer has, two columns are  */
/* in another order. In strict mode a table of the design is rebuilt to  */
/* his column list, in his order, with his spellings, and every table on */
/* the sheet that is not in the design is removed.                       */
/*                                                                      */
/* What is NOT thrown away: a column that survives keeps its own        */
/* <tableColumn> element (xr3:uid, dataDxfId, totalsRowFunction ...), so */
/* the data model, the column formatting and the totals row stay intact. */
/* Only its name and its position change. A column he added that the     */
/* template never had gets a plain, new <tableColumn>.                   */
/* ================================================================== */

/** same normalisation the writers match header names with (his two spellings of "maintenace" included) */
export const schemaName = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim().replace("maintenace", "maintenance");

export const xmlEsc = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const xmlUnesc = (v: string) => v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export const colToNum = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const numToCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

export type StrictPlan = {
  /** the columns of the table after the rebuild: his list, in his order */
  names: string[];
  width: number;
  /** for every new column, the column it takes its data/style from in the template table (null = the template never had it) */
  src: (number | null)[];
  /** template columns that are not in his design (they are removed) */
  removed: string[];
  /** his columns the template table did not have */
  added: string[];
  /** template columns that keep their place but are written with his spelling */
  respelled: { from: string; to: string }[];
  /** the rebuilt <tableColumns> block, surviving columns with all their own attributes */
  tableColumnsXml: string;
};

const tableColumnsOf = (tableXml: string) => [...tableXml.matchAll(/<tableColumn\b[\s\S]*?(?:\/>|<\/tableColumn>)/g)].map((m) => m[0]);

/** the table's own column elements, in the order they sit in the sheet */
export function TemplateColumns(tableXml: string): string[] {
  return tableColumnsOf(tableXml).map((x) => xmlUnesc(/<tableColumn\b[^>]*?\bname="([^"]*)"/.exec(x)?.[1] ?? ""));
}

/** name / ref of a table part */
export function TableHead(tableXml: string): { name: string; ref: string } | undefined {
  const m = /<table [^>]*?\bname="([^"]*)"[^>]*?\bref="([^"]*)"/.exec(tableXml);
  return m ? { name: xmlUnesc(m[1]), ref: m[2] } : undefined;
}

/**
 * Plan the rebuild of one table to exactly `desired` (his column list, his order, his spellings).
 * A surviving column is matched by name (never by position) and keeps its element and attributes.
 */
export function PlanStrictColumns(tableXml: string, desired: string[]): StrictPlan {
  const elements = tableColumnsOf(tableXml);
  const oldNames = TemplateColumns(tableXml);
  if (elements.length !== oldNames.length) throw new Error("tableColumns: element and name counts differ");
  let maxId = 0;
  for (const x of elements) maxId = Math.max(maxId, Number(/<tableColumn\b[^>]*?\bid="(\d+)"/.exec(x)?.[1] ?? 0));

  const used = new Array(elements.length).fill(false);
  const src: (number | null)[] = [];
  const out: string[] = [];
  const added: string[] = [];
  const respelled: { from: string; to: string }[] = [];

  desired.forEach((name) => {
    const want = schemaName(name);
    const j = oldNames.findIndex((n, k) => !used[k] && schemaName(n) === want);
    if (j < 0) {
      added.push(name);
      src.push(null);
      out.push(`<tableColumn id="${++maxId}" name="${xmlEsc(name)}"/>`);
      return;
    }
    used[j] = true;
    src.push(j);
    let el = elements[j];
    if (oldNames[j] !== name) {
      respelled.push({ from: oldNames[j], to: name });
      el = el.replace(/(<tableColumn\b[^>]*?\bname=")[^"]*(")/, `$1${xmlEsc(name)}$2`);
    }
    out.push(el);
  });

  const removed = oldNames.filter((_n, k) => !used[k]);
  return {
    names: desired.slice(),
    width: desired.length,
    src,
    removed,
    added,
    respelled,
    tableColumnsXml: `<tableColumns count="${desired.length}">${out.join("")}</tableColumns>`,
  };
}

/**
 * Where a table of his design can sit when his width does not fit at the place the template has it:
 * the same place if it fits, otherwise the nearest place (right first, then left) where the whole
 * block of his width is free. Nothing is ever written over another table, a merged title or a cell.
 */
export function NearestFreeStart(anchor: number, width: number, fits: (start: number) => boolean, maxShift = 200): number | undefined {
  if (fits(anchor)) return anchor;
  for (let d = 1; d <= maxShift; d++) {
    if (fits(anchor + d)) return anchor + d;
    if (anchor - d >= 1 && fits(anchor - d)) return anchor - d;
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Tables that his design does not have, on a sheet that is his: gone.  */
/* The table part, its relationship, its content type and its cells go   */
/* together, so the workbook never keeps an orphan part.                 */
/* ------------------------------------------------------------------ */
export type DropResult = {
  sheet: string;
  sheetRels: string;
  contentTypes: string;
  /** table name -> part path, the parts to delete from the package */
  deleted: { name: string; path: string }[];
  /** what was removed, with its range, for the report */
  removed: { name: string; ref: string; columns: string[] }[];
  /** tables of this sheet that were kept */
  kept: string[];
};

export function DropExtraTables(args: {
  sheet: string;
  sheetRels: string;
  contentTypes: string;
  /** every table of the workbook: name -> part */
  tables: Map<string, { path: string; xml: string }>;
  /** the cells of the sheet (column number -> cell xml), rows keyed by row number */
  rows: Map<number, { cells: Map<number, string> }>;
  /** the table names his design has on this sheet */
  keep: string[];
}): DropResult {
  let { sheet, sheetRels, contentTypes } = args;
  const own = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
  const deleted: DropResult["deleted"] = [];
  const removed: DropResult["removed"] = [];
  const kept: string[] = [];

  for (const [name, t] of args.tables) {
    if (!own.has(t.path)) continue; // a table of another sheet
    if (args.keep.some((k) => k === name)) { kept.push(name); continue; }
    const head = TableHead(t.xml);
    if (!head) continue;
    const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(head.ref);
    const cols = TemplateColumns(t.xml);
    if (m) {
      const c1 = colToNum(m[1]), c2 = colToNum(m[3]), r1 = Number(m[2]), r2 = Number(m[4]);
      // its cells go with it: the table is gone, its header and its rows are not left behind on the sheet
      for (const [r, row] of args.rows) if (r >= r1 && r <= r2) for (let c = c1; c <= c2; c++) row.cells.delete(c);
    }
    // the relationship the sheet has to the part
    const rel = [...sheetRels.matchAll(/<Relationship [^>]*?\/>/g)].map((x) => x[0])
      .find((x) => x.includes(`/tables/${t.path.split("/").pop()}"`));
    if (rel) {
      const rid = /Id="([^"]+)"/.exec(rel)![1];
      sheetRels = sheetRels.replace(rel, "");
      const partTag = `<tablePart r:id="${rid}"/>`;
      if (sheet.includes(partTag)) {
        sheet = sheet.replace(partTag, "");
        sheet = sheet.replace(/<tableParts count="(\d+)">([\s\S]*?)<\/tableParts>/, (_m, n: string, inner: string) => {
          const left = Number(n) - 1;
          return left > 0 ? `<tableParts count="${left}">${inner}</tableParts>` : "";
        });
      }
    }
    contentTypes = contentTypes.replace(new RegExp(`<Override PartName="/${t.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*/>`), "");
    deleted.push({ name, path: t.path });
    removed.push({ name, ref: head.ref, columns: cols });
  }
  return { sheet, sheetRels, contentTypes, deleted, removed, kept };
}

/* ------------------------------------------------------------------ */
/* A title left behind by a table his design no longer has.            */
/* The titles sit in a merged block just above the header row, one per  */
/* table. When the table is gone the block is removed with its text;    */
/* the title of a table that still exists is never touched.             */
/* ------------------------------------------------------------------ */
export type OrphanTitle = { ref: string; text: string };

export function DropOrphanTitles(args: {
  sheet: string;
  /** the column ranges of the tables that are still on the sheet */
  tables: { name: string; a: number; b: number }[];
  /** the column ranges of the tables his design removed */
  gone: { a: number; b: number }[];
  /** the header row of the tables */
  hdr: number;
  rows: Map<number, { cells: Map<number, string> }>;
  /** the workbook's shared strings, to read a title cell that stores an index instead of text */
  strings?: string[];
}): { sheet: string; removed: OrphanTitle[] } {
  let { sheet } = args;
  const removed: OrphanTitle[] = [];
  const block = /<mergeCells count="(\d+)">([\s\S]*?)<\/mergeCells>/.exec(sheet);
  if (!block) return { sheet, removed };
  const overlap = (a: number, b: number, x: number, y: number) => Math.max(0, Math.min(b, y) - Math.max(a, x) + 1);
  const keep: string[] = [];
  for (const m of block[2].matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)) {
    const [whole, ca, ra, cb, rb] = m;
    const a = colToNum(ca), b = colToNum(cb), r1 = Number(ra), r2 = Number(rb);
    // only the title band above the header row is his tables' business; anything else is his own layout
    const isTitle = r2 < args.hdr;
    const overKept = Math.max(0, ...args.tables.map((t) => overlap(a, b, t.a, t.b)));
    const overGone = Math.max(0, ...args.gone.map((t) => overlap(a, b, t.a, t.b)));
    // the title of a table that still exists stays exactly as it is, even when that table got narrower
    if (!isTitle || (overKept > 0 && overKept >= overGone)) { keep.push(whole); continue; }
    const top = args.rows.get(r1)?.cells.get(a) ?? "";
    const inline = /<t[^>]*>([\s\S]*?)<\/t>/.exec(top)?.[1];
    const shared = /\bt="s"/.test(top) ? args.strings?.[Number(/<v>(\d+)<\/v>/.exec(top)?.[1] ?? -1)] : undefined;
    const text = xmlUnesc(inline ?? shared ?? "");
    for (const [r, row] of args.rows) if (r >= r1 && r <= r2) for (let c = a; c <= b; c++) row.cells.delete(c);
    removed.push({ ref: `${ca}${ra}:${cb}${rb}`, text });
  }
  if (!removed.length) return { sheet, removed };
  const left = keep.length;
  sheet = left > 0
    ? sheet.replace(block[0], `<mergeCells count="${left}">${keep.join("")}</mergeCells>`)
    : sheet.replace(block[0], "");
  return { sheet, removed };
}

/* ------------------------------------------------------------------ */
/* Nothing in the workbook may keep pointing at a table that was        */
/* removed. The data model (Power Pivot) and the table's own defined     */
/* name still name it, and Excel repairs such a workbook by throwing     */
/* away whatever it cannot resolve - which is how sheets of his          */
/* disappeared. The table's defined name, its model table and every      */
/* model relationship that touches it go with the table.                 */
/* ------------------------------------------------------------------ */
export type PrunedRefs = { definedNames: string[]; modelTables: string[]; modelRelationships: string[] };

export function PruneTableRefs(workbook: string, names: string[]): { workbook: string; pruned: PrunedRefs } {
  let wb = workbook;
  const pruned: PrunedRefs = { definedNames: [], modelTables: [], modelRelationships: [] };
  for (const name of names) {
    const want = xmlEsc(name);
    for (const m of [...wb.matchAll(/<definedName\b[^>]*>([\s\S]*?)<\/definedName>/g)]) {
      const inner = m[1].trim();
      if (inner === `${want}[]` || inner === `${name}[]`) { wb = wb.replace(m[0], ""); pruned.definedNames.push(name); }
    }
    for (const m of [...wb.matchAll(/<x15:modelTable\b[^>]*\/>/g)]) {
      const nm = /\bname="([^"]*)"/.exec(m[0])?.[1];
      if (nm !== undefined && xmlUnesc(nm) === name) { wb = wb.replace(m[0], ""); pruned.modelTables.push(name); }
    }
    for (const m of [...wb.matchAll(/<x15:modelRelationship\b[^>]*\/>/g)]) {
      const from = xmlUnesc(/\bfromTable="([^"]*)"/.exec(m[0])?.[1] ?? "");
      const to = xmlUnesc(/\btoTable="([^"]*)"/.exec(m[0])?.[1] ?? "");
      if (from === name || to === name) { wb = wb.replace(m[0], ""); pruned.modelRelationships.push(name); }
    }
  }
  return { workbook: wb, pruned };
}

/** the same for the workbook's connections: the connection made for a table that is gone goes with it */
export function PruneConnectionRefs(connections: string, names: string[]): { connections: string; removed: string[] } {
  let xml = connections;
  const removed: string[] = [];
  for (const name of names) {
    for (const m of [...xml.matchAll(/<connection\b[^>]*>[\s\S]*?<\/connection>/g)]) {
      const own = new RegExp(`(sourceName="[^"]*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}1"|name="WorksheetConnection_[^"]*!${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}")`).test(m[0]);
      if (own) { xml = xml.replace(m[0], ""); removed.push(name); }
    }
  }
  return { connections: xml, removed };
}
