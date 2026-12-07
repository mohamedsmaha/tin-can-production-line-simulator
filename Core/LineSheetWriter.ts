import JSZip from "jszip";
import { readFileSync, writeFileSync } from "node:fs";
import type { SheetSpec, SheetCell } from "./LineSheets.ts";
import { FONT, HEADER_FILL, HEADER_BORDER_COLOR } from "./LineSheets.ts";

/* ================================================================== */
/* Writes the two sheets of the line ("Line Summary", "Line Analysis")  */
/* into the user's own workbook (output/replace1.xlsm), in place:       */
/*   - the sheet is EDITED, never rebuilt: its <sheetPr codeName> stays */
/*     (the VBA project has a module for it), and every other part of   */
/*     the workbook is left byte for byte as it was                    */
/*   - a sheet the workbook does not have is created at the END of the  */
/*     sheet order, so no existing sheet changes its position           */
/*   - the styles are the report's own: Arial 10, the navy header row,   */
/*     the Mode colours, the date format "yyyy-mm-dd hh:mm", the         */
/*     "#,##0" and "0%" number formats. They are APPENDED to the        */
/*     workbook's styles.xml (a style that is already there is reused,  */
/*     so a second run does not grow the file)                          */
/* ================================================================== */

const XML_HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n`;
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const numToCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const esc = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (v: string) => v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** the date serial Excel stores for a wall-clock Date (the same number the writer puts on Start/End) */
const serialOf = (d: Date) =>
  Number((Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) / 1000) / 86400 + 25569).toFixed(9));

/* ------------------------------------------------------------------ */
/* styles.xml: fonts, fills, borders, number formats and cell styles    */
/* that are appended to the workbook's own and reused when present      */
/* ------------------------------------------------------------------ */
type StyleNeed = { font: "body" | "header"; fill?: string; numFmt?: string };

function makeStyleBook(source: string) {
  const grab = (tag: string) => new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(source);
  const split = (body: string, tag: string) => [...body.matchAll(new RegExp(`<${tag}\\b[^>]*?(?:/>|>[\\s\\S]*?</${tag}>)`, "g"))].map((m) => m[0]);

  const fontsBlock = grab("fonts");
  const fillsBlock = grab("fills");
  const bordersBlock = grab("borders");
  const xfBlock = grab("cellXfs");
  const numFmtBlock = grab("numFmts");
  if (!fontsBlock || !fillsBlock || !bordersBlock || !xfBlock) throw new Error("styles.xml: fonts/fills/borders/cellXfs not found");

  const fonts = split(fontsBlock[1], "font");
  const fills = split(fillsBlock[1], "fill");
  const borders = split(bordersBlock[1], "border");
  const xfs = split(xfBlock[1], "xf");

  const add = (list: string[], xml: string) => {
    const i = list.indexOf(xml);
    if (i >= 0) return i;
    list.push(xml);
    return list.length - 1;
  };

  const fontXml = (kind: "body" | "header") =>
    kind === "header"
      ? `<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="${FONT}"/><family val="2"/></font>`
      : `<font><sz val="10"/><name val="${FONT}"/><family val="2"/></font>`;
  const fillXml = (argb: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${argb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const headerBorder = `<border><left/><right/><top/><bottom style="thin"><color rgb="${HEADER_BORDER_COLOR}"/></bottom><diagonal/></border>`;

  // number formats: the workbook's own first (164 = yyyy-mm-dd hh:mm), then the built-in ones, then a new one
  const known = new Map<string, number>();
  // only the <numFmts> block declares number formats; the <dxf> entries further down carry their own copies
  const normCode = (c: string) => c.replace(/\\/g, "");
  if (numFmtBlock) for (const m of numFmtBlock[1].matchAll(/<numFmt\b[^>]*?numFmtId="(\d+)"[^>]*?formatCode="([^"]*)"[^>]*\/>/g)) known.set(normCode(unesc(m[2])), Number(m[1]));
  const BUILTIN: Record<string, number> = { General: 0, "0": 1, "0.00": 2, "#,##0": 3, "#,##0.00": 4, "0%": 9 };
  let nextNumFmtId = Math.max(163, ...[...known.values()]) + 1;
  const numFmtsAdded: { id: number; code: string }[] = [];
  const numFmtId = (code: string | undefined) => {
    if (!code) return 0;
    const have = known.get(normCode(code));
    if (have !== undefined) return have;
    if (BUILTIN[code] !== undefined) return BUILTIN[code];
    const id = nextNumFmtId++;
    known.set(code, id);
    numFmtsAdded.push({ id, code });
    return id;
  };

  const xfId = (need: StyleNeed) => {
    const fontId = add(fonts, fontXml(need.font));
    const fillId = need.fill ? add(fills, fillXml(need.fill)) : 0;
    const borderId = need.font === "header" ? add(borders, headerBorder) : 0;
    const id = numFmtId(need.numFmt);
    const attrs =
      `<xf numFmtId="${id}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"` +
      (id ? ` applyNumberFormat="1"` : "") +
      (fontId ? ` applyFont="1"` : "") +
      (fillId ? ` applyFill="1"` : "") +
      (borderId ? ` applyBorder="1"` : "") +
      (need.font === "header" ? ` applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` : `/>`);
    return add(xfs, attrs);
  };

  const xml = () => {
    let out = source;
    out = out.replace(/(<fonts\b[^>]*?count=")\d+(")/, `$1${fonts.length}$2`).replace(/(<fonts\b[^>]*>)[\s\S]*?(<\/fonts>)/, `$1${fonts.join("")}$2`);
    out = out.replace(/(<fills\b[^>]*?count=")\d+(")/, `$1${fills.length}$2`).replace(/(<fills\b[^>]*>)[\s\S]*?(<\/fills>)/, `$1${fills.join("")}$2`);
    out = out.replace(/(<borders\b[^>]*?count=")\d+(")/, `$1${borders.length}$2`).replace(/(<borders\b[^>]*>)[\s\S]*?(<\/borders>)/, `$1${borders.join("")}$2`);
    out = out.replace(/(<cellXfs\b[^>]*?count=")\d+(")/, `$1${xfs.length}$2`).replace(/(<cellXfs\b[^>]*>)[\s\S]*?(<\/cellXfs>)/, `$1${xfs.join("")}$2`);
    if (numFmtsAdded.length) {
      const add1 = numFmtsAdded.map((n) => `<numFmt numFmtId="${n.id}" formatCode="${esc(n.code)}"/>`).join("");
      if (/<numFmts\b/.test(out)) {
        const declared = split(numFmtBlock![1], "numFmt").length;
        out = out.replace(/(<numFmts\b[^>]*?count=")\d+(")/, `$1${declared + numFmtsAdded.length}$2`).replace("</numFmts>", add1 + "</numFmts>");
      } else {
        out = out.replace(/(<styleSheet\b[^>]*>)/, `$1<numFmts count="${numFmtsAdded.length}">${add1}</numFmts>`);
      }
    }
    return out;
  };

  return { xfId, xml };
}

/* ------------------------------------------------------------------ */
/* the sheet itself                                                     */
/* ------------------------------------------------------------------ */
function sheetXml(spec: SheetSpec, styleOf: (need: StyleNeed) => number, sheetPr: string): string {
  const nCols = spec.columns.length;
  const lastRow = spec.rows.length + 1;
  const headerStyle = styleOf({ font: "header", fill: HEADER_FILL });
  const bodyStyle = styleOf({ font: "body" });

  const cellXml = (col: number, row: number, value: SheetCell, style: number, numFmt?: string): string => {
    const ref = `${numToCol(col)}${row}`;
    const s = style ? ` s="${style}"` : "";
    if (value === null || value === undefined || value === "") return `<c r="${ref}"${s}/>`;
    if (value instanceof Date) return `<c r="${ref}"${s}><v>${serialOf(value)}</v></c>`;
    if (typeof value === "number") return `<c r="${ref}"${s}><v>${Number.isFinite(value) ? value : 0}</v></c>`;
    void numFmt;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(String(value))}</t></is></c>`;
  };

  const cols = spec.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join("");
  const pane = `<pane xSplit="${spec.freeze.xSplit}" ySplit="${spec.freeze.ySplit}" topLeftCell="${numToCol(spec.freeze.xSplit + 1)}${spec.freeze.ySplit + 1}" activePane="bottomRight" state="frozen"/>`;

  const out: string[] = [];
  out.push(XML_HEAD);
  out.push(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL_NS}">`);
  if (sheetPr) out.push(sheetPr);
  out.push(`<dimension ref="A1:${numToCol(nCols)}${lastRow}"/>`);
  out.push(`<sheetViews><sheetView workbookViewId="0">${pane}<selection pane="bottomRight" activeCell="${numToCol(spec.freeze.xSplit + 1)}${spec.freeze.ySplit + 1}" sqref="${numToCol(spec.freeze.xSplit + 1)}${spec.freeze.ySplit + 1}"/></sheetView></sheetViews>`);
  out.push(`<sheetFormatPr defaultRowHeight="15"/>`);
  out.push(`<cols>${cols}</cols>`);
  out.push("<sheetData>");
  // the header cell carries the column's number format too, exactly as the report workbook has it
  out.push(`<row r="1" ht="${spec.headerHeight}" customHeight="1">${spec.columns.map((c, i) => cellXml(i + 1, 1, c.header, c.numFmt ? styleOf({ font: "header", fill: HEADER_FILL, numFmt: c.numFmt }) : headerStyle)).join("")}</row>`);
  for (const [i, row] of spec.rows.entries()) {
    const r = i + 2;
    const cells: string[] = [];
    for (const [j, col] of spec.columns.entries()) {
      const argb = row.fills?.[j + 1];
      const style = argb ? styleOf({ font: "body", fill: argb, numFmt: col.numFmt }) : col.numFmt ? styleOf({ font: "body", numFmt: col.numFmt }) : bodyStyle;
      cells.push(cellXml(j + 1, r, row.cells[j] ?? null, style, col.numFmt));
    }
    out.push(`<row r="${r}">${cells.join("")}</row>`);
  }
  out.push("</sheetData>");
  if (spec.autoFilter) out.push(`<autoFilter ref="A1:${numToCol(spec.autoFilter)}${lastRow}"/>`);
  out.push("</worksheet>");
  return out.join("");
}

export type LineSheetWriteResult = { file: string; sheets: { name: string; rows: number; columns: number; created: boolean }[]; bytes: number };

export async function WriteLineSheetsIntoWorkbook(file: string, specs: SheetSpec[]): Promise<LineSheetWriteResult> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const text = async (p: string) => await zip.file(p)!.async("string");
  const put = (p: string, data: string | Buffer) => zip.file(p, data, { createFolders: false });

  let wb = await text("xl/workbook.xml");
  let wbRels = await text("xl/_rels/workbook.xml.rels");
  let ct = await text("[Content_Types].xml");

  const book = makeStyleBook(await text("xl/styles.xml"));
  const result: LineSheetWriteResult = { file, sheets: [], bytes: 0 };

  for (const spec of specs) {
    const sheetTag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${esc(spec.name)}"`) || t.includes(`name="${spec.name}"`));
    let sheetPath: string;
    const created = !sheetTag;
    if (sheetTag) {
      const rid = /r:id="([^"]+)"/.exec(sheetTag)![1];
      const relTag = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
      sheetPath = "xl/" + /Target="([^"]+)"/.exec(relTag)![1].replace(/^\/?(xl\/)?/, "");
    } else {
      // the sheet goes to the END of the sheet order: no existing sheet changes its position
      const used = Object.keys(zip.files).map((p) => Number(/^xl\/worksheets\/sheet(\d+)\.xml$/.exec(p)?.[1] ?? 0));
      const no = Math.max(0, ...used) + 1;
      sheetPath = `xl/worksheets/sheet${no}.xml`;
      const sheetIds = [...wb.matchAll(/<sheet [^>]*? sheetId="(\d+)"/g)].map((m) => Number(m[1]));
      const rids = [...wbRels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
      const newRid = `rId${Math.max(0, ...rids) + 1}`;
      wb = wb.replace("</sheets>", `<sheet name="${esc(spec.name)}" sheetId="${Math.max(0, ...sheetIds) + 1}" r:id="${newRid}"/></sheets>`);
      wbRels = wbRels.replace("</Relationships>", `<Relationship Id="${newRid}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${no}.xml"/></Relationships>`);
      ct = ct.replace("</Types>", `<Override PartName="/xl/worksheets/sheet${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
    }
    // a sheet that is already there keeps its <sheetPr codeName="..."> (the VBA project has a module for that name)
    const old = zip.file(sheetPath) ? await text(sheetPath) : "";
    const sheetPr = /<sheetPr\b[^>]*\/>/.exec(old)?.[0] ?? (/<sheetPr\b[^>]*>[\s\S]*?<\/sheetPr>/.exec(old)?.[0] ?? "");
    put(sheetPath, sheetXml(spec, book.xfId, sheetPr));
    result.sheets.push({ name: spec.name, rows: spec.rows.length, columns: spec.columns.length, created });
  }

  put("xl/styles.xml", book.xml());
  put("xl/workbook.xml", wb);
  put("xl/_rels/workbook.xml.rels", wbRels);
  put("[Content_Types].xml", ct);

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  writeFileSync(file, buffer);
  result.bytes = buffer.length;
  return result;
}
