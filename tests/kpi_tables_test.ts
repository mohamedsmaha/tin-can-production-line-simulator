/* KPI tables test: ONE KPI table holding all 19 KPIs of the catalogue (the Group column says which side each one
 * belongs to), the parts of the 6 calculated KPIs in KPI_Parts, and their machine link in KPI_Parameters - the
 * sheet DataBase-KPI. Logic_KPI, Machine_KPI and Machine_Logic_KPI are gone: the 13 logic KPIs (Uptime included)
 * carry no parts at all, so they have no KPI_Parts and no KPI_Parameters row.
 * Run:  node tests/kpi_tables_test.ts */
import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { MACHINES } from "../main.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";
import { BuildKpiTables, KPI_SHEET } from "../Core/KpiTables.ts";
import { WriteKpiTablesIntoWorkbook } from "../Core/KpiWriter.ts";
import { KPIS, partId } from "../Machines/KpiDefinitions.ts";
import { BuildDatabaseTables } from "../Core/DatabaseTables.ts";
import { at } from "../Core/Paths.ts";

const TEMPLATE = at("Templates/TinCan-ready-with-macros.xlsm");
const MAIN_IDS = ["KPI014", "KPI015", "KPI016", "KPI017", "KPI018", "KPI019"];
const LOGIC_IDS = ["KPI001", "KPI002", "KPI003", "KPI004", "KPI005", "KPI006", "KPI007", "KPI008", "KPI009", "KPI010", "KPI011", "KPI012", "KPI013"];
const SHEET_ORDER = "KPI,KPI_Parts,KPI_Parameters";
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);
const cn = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const rect = (r: string) => { const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(r)!; return { c1: cn(m[1]), c2: cn(m[3]), r1: Number(m[2]), r2: Number(m[4]) }; };

const built = BuildKpiTables(MACHINES);
const t = (name: string) => built.tables.find((x) => x.name === name)!;
const KPI = t("KPI"), PARTS = t("KPI_Parts"), PARAMS = t("KPI_Parameters");
const ids = (tab: { rows: (string | number | boolean | null)[][] }) => tab.rows.map((r) => String(r[0]));
const machines = MACHINE_DATA.length;
const io = new Map(MACHINE_DATA.map((d) => [d.machine.id, d]));
const carrier = (id: string) => /conveyor|scrap handling/i.test(String(io.get(id)!.machine.type ?? ""));
const measures = (id: string, spec: string) => io.get(id)!.io.some((r) => r.specId === spec);

say(`machines ${machines}, catalogue ${KPIS.length} KPIs`);
check("the sheet has the three tables, in that order", built.tables.map((x) => x.name).join(",") === SHEET_ORDER, built.tables.map((x) => `${x.name} ${x.rows.length}`).join(", "));
check("Logic_KPI, Machine_KPI and Machine_Logic_KPI are gone from the code", !built.tables.some((x) => /^(Logic_KPI|Machine_(Logic_)?KPI)$/.test(x.name)), built.tables.map((x) => x.name).join(", "));
check("the 6 apply to all 35 machines", KPIS.filter((k) => k.group === "KPI").every((k) => k.applies === "all"), MAIN_IDS.join(", ") + " -> applies all");
check("KPI holds every KPI of the catalogue, in id order", ids(KPI).join(",") === KPIS.map((k) => k.id).join(",") && ids(KPI).length === KPIS.length, `${ids(KPI).length} rows: ${ids(KPI).join(", ")}`);
check("the KPI columns are the catalogue columns plus the Group column", KPI.columns.join("|") === "KPI ID|KPI Name|Category|Unit|Formula|Description|Aggregation|Group", KPI.columns.join(", "));
check("the three tables are the only ones the builder returns", built.tables.length === 3, `${built.tables.length} tables`);
check("KPI_Parameters is ID / Machine Operational ID / Part ID and nothing else", PARAMS.columns.join("|") === "ID|Machine Operational ID|Part ID", PARAMS.columns.join(", "));
check("every KPI appears exactly once in the one KPI table", (() => {
  const all = ids(KPI);
  const cat = KPIS.map((k) => k.id);
  return all.length === cat.length && new Set(all).size === all.length && cat.every((id) => all.includes(id));
})(), `${ids(KPI).length} rows for ${KPIS.length} KPIs`);
check("the Group column marks the 13 logic KPIs and the 6 calculated ones", (() => {
  const g = new Map(KPI.rows.map((r) => [String(r[0]), String(r[7])]));
  return LOGIC_IDS.every((id) => g.get(id) === "Logic") && MAIN_IDS.every((id) => g.get(id) === "KPI") && g.size === KPIS.length;
})(), [...new Set(KPI.rows.map((r) => String(r[7])))].join(", "));
check("the KPI rows carry the catalogue's own name, category, unit, formula, description, aggregation and group", KPI.rows.every((r) => {
  const k = KPIS.find((x) => x.id === r[0])!;
  return r[1] === k.name && r[2] === k.category && r[3] === k.unit && r[4] === k.formula && r[5] === k.description && r[6] === k.aggregation && r[7] === k.group;
}), `e.g. ${KPI.rows[0][0]} ${KPI.rows[0][1]} (${KPI.rows[0][7]}) / ${KPI.rows[KPI.rows.length - 1][0]} ${KPI.rows[KPI.rows.length - 1][1]} (${KPI.rows[KPI.rows.length - 1][7]})`);
check("KPI_Parts holds only parts of the 6", PARTS.rows.every((r) => MAIN_IDS.includes(String(r[1]))) && PARTS.rows.length > 0, `${PARTS.rows.length} parts for ${[...new Set(PARTS.rows.map((r) => r[1]))].length} KPIs`);
check("no part of a logic KPI is written anywhere", !PARTS.rows.some((r) => LOGIC_IDS.includes(String(r[1]))), "parts table only carries the 6");

// KPI_Parameters: the machine link is the Machine_Operational_IO row of the same machine and the same spec
const mo = new Map<string, { spec: string; machine: string }>();
const rowMachine = new Map<string, string>();
for (const r of BuildDatabaseTables(MACHINES).tables.find((x) => x.name === "Machine_Operational_IO")!.rows) {
  mo.set(String(r[0]), { spec: String(r[1]), machine: String(r[2]) });
  rowMachine.set(String(r[0]), String(r[2]));
}
const partSpec = new Map<string, { kpi: string; specs: string[] }>();
for (const r of PARTS.rows) {
  const k = KPIS.find((x) => x.id === String(r[1]))!;
  const p = k.parts.find((x) => partId(k.id, x.sequence) === String(r[0]));
  partSpec.set(String(r[0]), { kpi: k.id, specs: p?.specIds ?? [] });
}
const anyMeasured = (d: (typeof MACHINE_DATA)[number], specs: string[]) => specs.some((sp) => d.io.some((r) => r.specId === sp));
/** the Machine_Operational_IO row of a part on a machine: the first of its specs the machine measures */
const rowOf = (id: string, part: string) => {
  const d = io.get(id)!;
  const specs = partSpec.get(part)!.specs;
  for (const sp of specs) { const r = d.io.find((x) => x.specId === sp); if (r) return r; }
  return undefined;
};
/** rows expected: one per machine and part, minus the machines that do not measure a part that is only written
 *  where it is measured */
const expectedRows = (() => {
  let n = 0;
  for (const d of MACHINE_DATA) for (const k of KPIS.filter((x) => x.group === "KPI")) {
    for (const p of k.parts) if (!p.onlyWhereMeasured || anyMeasured(d, p.specIds)) n++;
  }
  return n;
})();
check("one row per part of every machine, except the parts written only where they are measured", PARAMS.rows.length === expectedRows, `${PARAMS.rows.length} rows = ${machines} x ${PARTS.rows.length} parts - ${machines * PARTS.rows.length - expectedRows} skipped`);
check("the ids run KP-0001, KP-0002 ... with no gap and no repeat", (() => {
  const v = ids(PARAMS);
  return new Set(v).size === v.length && v.every((x, i) => x === `KP-${String(i + 1).padStart(4, "0")}`);
})(), `${ids(PARAMS)[0]} .. ${ids(PARAMS)[ids(PARAMS).length - 1]}`);
check("every Part ID is a row of KPI_Parts", PARAMS.rows.every((r) => partSpec.has(String(r[2]))), `${PARAMS.rows.length} rows checked`);
check("every Machine Operational ID is a Machine_Operational_IO row with one of the part's own specs", PARAMS.rows.every((r) => {
  const id = String(r[1]);
  if (!id) return true;
  const row = mo.get(id);
  const p = partSpec.get(String(r[2]))!;
  return !!row && p.specs.includes(row.spec) && measures(row.machine, row.spec);
}), (() => {
  const bad = PARAMS.rows.filter((r) => {
    const id = String(r[1]);
    if (!id) return false;
    const row = mo.get(id);
    const p = partSpec.get(String(r[2]))!;
    return !row || !p.specs.includes(row.spec) || !measures(row.machine, row.spec);
  });
  return `${bad.length} rows with a wrong id`;
})());
check("the id is the first of the part's specs the machine measures (MS-15 wins over MS-66)", PARAMS.rows.every((r) => {
  const id = String(r[1]);
  if (!id) return true;
  const row = rowOf(rowMachine.get(id)!, String(r[2]));
  return !!row && row.id === id;
}), "checked every filled row against the machine that owns it");
check("a part with a spec the machine measures always gets that machine's own row", (() => {
  // every (machine, part) pair whose spec the machine measures
  let want = 0;
  for (const d of MACHINE_DATA) for (const k of KPIS.filter((x) => x.group === "KPI")) {
    for (const p of k.parts) if (anyMeasured(d, p.specIds)) want++;
  }
  const got = PARAMS.rows.filter((r) => String(r[1]) !== "").length;
  return got === want;
})(), `${PARAMS.rows.filter((r) => String(r[1]) !== "").length} rows filled, ${PARAMS.rows.filter((r) => String(r[1]) === "").length} empty`);
check("the empty ones are exactly the parts with no spec and the machines that do not measure the spec", (() => {
  let empty = 0;
  for (const d of MACHINE_DATA) for (const k of KPIS.filter((x) => x.group === "KPI")) {
    for (const p of k.parts) if (!anyMeasured(d, p.specIds) && !p.onlyWhereMeasured) empty++;
  }
  return PARAMS.rows.filter((r) => String(r[1]) === "").length === empty;
})(), `${PARAMS.rows.filter((r) => String(r[1]) === "").length} empty of ${PARAMS.rows.length}`);

// the two speed parts: MS-15 where the machine measures it, the Conveyor Speed row (MS-66) on the conveyors, and
// nothing at all on the 6 utility machines that measure no speed
const speedPart = (part: string) => PARAMS.rows.filter((r) => String(r[2]) === part);
const filledOf = (part: string) => speedPart(part).filter((r) => String(r[1]) !== "").length;
const speedMachines = MACHINE_DATA.filter((d) => d.io.some((r) => r.specId === "MS-15" || r.specId === "MS-66")).map((d) => d.machine.id);
const carriers = MACHINE_DATA.filter((d) => carrier(d.machine.id)).map((d) => d.machine.id);
const SPEED_PARTS = ["KPI014-P1", "KPI014-P2", "KPI019-P1"];
check("the rated speed of KPI014 is linked on every machine that measures a speed", filledOf("KPI014-P2") === speedMachines.length, `${filledOf("KPI014-P2")} of ${machines} machines, ${speedMachines.length} measure MS-15 or MS-66`);
check("the rated speed of KPI019 is linked on the same machines", filledOf("KPI019-P1") === speedMachines.length, `${filledOf("KPI019-P1")} filled`);
check("the actual speed of KPI014 is linked on the same machines", filledOf("KPI014-P1") === speedMachines.length, `${filledOf("KPI014-P1")} filled`);
check("the speed parts write no empty row at all, and the machines that measure no speed have no speed row", SPEED_PARTS.every((part) => speedPart(part).every((r) => String(r[1]) !== "") && speedPart(part).length === speedMachines.length), `${SPEED_PARTS.map((p) => `${p} ${speedPart(p).length}`).join(", ")}; no speed: ${MACHINE_DATA.filter((d) => !speedMachines.includes(d.machine.id)).map((d) => d.machine.id).join(", ")}`);
check("every conveyor links Actual and Rated Production Speed to its own Conveyor Speed row (MS-66)", carriers.every((mid) => {
  const ms66 = io.get(mid)!.io.find((r) => r.specId === "MS-66")?.id ?? "";
  return !!ms66 && SPEED_PARTS.every((part) => speedPart(part).some((r) => rowMachine.get(String(r[1])) === mid && String(r[1]) === ms66));
}), `${carriers.length} conveyors: ${carriers.join(", ")}`);
check("every machine that measures MS-15 links both speeds to its own MS-15 row", MACHINE_DATA.filter((d) => d.io.some((r) => r.specId === "MS-15")).every((d) => {
  const ms15 = d.io.find((r) => r.specId === "MS-15")!.id;
  return SPEED_PARTS.every((part) => speedPart(part).some((r) => rowMachine.get(String(r[1])) === d.machine.id && String(r[1]) === ms15));
}), `${MACHINE_DATA.filter((d) => d.io.some((r) => r.specId === "MS-15")).length} machines with MS-15`);
check("a machine with both MS-15 and MS-66 uses MS-15, not MS-66", MACHINE_DATA.filter((d) => d.io.some((r) => r.specId === "MS-15") && d.io.some((r) => r.specId === "MS-66")).every((d) => {
  const ms15 = d.io.find((r) => r.specId === "MS-15")!.id;
  return SPEED_PARTS.every((part) => speedPart(part).some((r) => rowMachine.get(String(r[1])) === d.machine.id && String(r[1]) === ms15));
}), `${MACHINE_DATA.filter((d) => d.io.some((r) => r.specId === "MS-15") && d.io.some((r) => r.specId === "MS-66")).map((d) => d.machine.id).join(", ")}`);


// KPI015 Quality Rate: the rejected production replaces the good production, so the formula carries the subtraction
check("KPI015 is Quality Rate = (Total - Rejected) / Total, with Rejected Production as P1", (() => {
  const k = KPIS.find((x) => x.id === "KPI015")!;
  const row = KPI.rows.find((r) => r[0] === "KPI015")!;
  const ps = PARTS.rows.filter((r) => r[1] === "KPI015").map((r) => `${r[0]} ${r[2]} ${r[3]}`);
  return k.parts.length === 2
    && k.parts[0].name === "Rejected Production" && k.parts[0].specIds.join(",") === "MS-3"
    && k.parts[1].name === "Total Production" && k.parts[1].specIds.join(",") === "MS-1"
    && ps.join(" | ") === "KPI015-P1 Rejected Production Numerator | KPI015-P2 Total Production Denominator"
    && String(row[4]).includes("(Total Production - Rejected Production) / Total Production")
    && String(row[5]).includes("minus the rejected production");
})(), `${KPI.rows.find((r) => r[0] === "KPI015")![4]}`);
check("KPI016 has only Total Production left and KPI019 only Rated Production Speed", (() => {
  const k16 = KPIS.find((x) => x.id === "KPI016")!, k19 = KPIS.find((x) => x.id === "KPI019")!;
  const p16 = PARTS.rows.filter((r) => r[1] === "KPI016").map((r) => `${r[0]} ${r[2]}`);
  const p19 = PARTS.rows.filter((r) => r[1] === "KPI019").map((r) => `${r[0]} ${r[2]}`);
  return k16.parts.length === 1 && k19.parts.length === 1
    && p16.join(" | ") === "KPI016-P1 Total Production"
    && p19.join(" | ") === "KPI019-P1 Rated Production Speed";
})(), `${PARTS.rows.filter((r) => r[1] === "KPI016").map((r) => r[2]).join(", ")} / ${PARTS.rows.filter((r) => r[1] === "KPI019").map((r) => r[2]).join(", ")}`);
check("Production Target (MS-5) and Breakdown Time (MS-28) are gone from the parts", !PARTS.rows.some((r) => /production target|breakdown time/i.test(String(r[2]))) && !KPIS.some((k) => k.parts.some((p) => /production target|breakdown time/i.test(p.name))), "no such part left");
check("their formula and description are untouched", (() => {
  const k16 = KPIS.find((x) => x.id === "KPI016")!, k19 = KPIS.find((x) => x.id === "KPI019")!;
  return k16.formula === "Production Achievement = Total Production / Production Target x 100"
    && k16.description === "Output reached against the production target."
    && k19.formula === "Production Loss = Breakdown Time x Rated Production Speed"
    && k19.description === "Units that were not produced because of breakdown time.";
})(), "KPI016 and KPI019 keep their wording");

check("Good Production (MS-2) is no longer a part of any KPI", !PARTS.rows.some((r) => /good production/i.test(String(r[2]))) && !KPIS.some((k) => k.parts.some((p) => /good production/i.test(p.name))), "no Good Production part left");

// Machine_Logic_KPI is deleted (user, 6:35am): no link table, and no MK- id anywhere in the three tables
check("no logic-KPI machine link table is built", !built.tables.some((x) => x.name === "Machine_Logic_KPI"), built.tables.map((x) => x.name).join(", "));
check("no MK- id survives in any table", built.tables.every((x) => !x.rows.some((r) => r.some((v) => typeof v === "string" && /^MK-\d+$/.test(v)))), "no MK- row");

// the workbook: three tables on row 5 of DataBase-KPI, Sabry, no widths, no number formats, no freeze, no gridlines
mkdirSync("output", { recursive: true });
const work = at("output/tpl_kpi.xlsm");
writeFileSync(work, readFileSync(TEMPLATE));
const written = await WriteKpiTablesIntoWorkbook(work, KPI_SHEET, built.tables);

const zip = await JSZip.loadAsync(readFileSync(work));
const wb = await zip.file("xl/workbook.xml")!.async("string");
const wbRels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((x) => x.includes(`name="${KPI_SHEET}"`))!;
const rid = /r:id="([^"]+)"/.exec(tag)![1];
const rel = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((x) => x.includes(`Id="${rid}"`))!;
const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
const sheet = await zip.file(sheetPath)!.async("string");
const sheetRels = await zip.file(sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels"))!.async("string");
const onSheet = new Set([...sheetRels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
const tabs = [];
for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
  if (!onSheet.has(p)) continue;
  const x = await zip.file(p)!.async("string");
  tabs.push({
    name: /<table [^>]*? name="([^"]+)"/.exec(x)![1],
    ref: /<table [^>]*? ref="([^"]+)"/.exec(x)![1],
    columns: [...x.matchAll(/<tableColumn [^>]*? name="([^"]*)"/g)].map((m) => m[1]),
    style: /<tableStyleInfo name="([^"]+)"/.exec(x)?.[1] ?? "",
  });
}
check("the workbook sheet has the three tables and nothing else", tabs.map((x) => x.name).join(",") === SHEET_ORDER, tabs.map((x) => `${x.name} ${x.ref}`).join(", "));
check("no Machine_KPI table part is left anywhere in the file", !Object.keys(zip.files).some((p) => /^xl\/tables\/table\d+\.xml$/.test(p)) || (await Promise.all(Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q)).map((q) => zip.file(q)!.async("string")))).every((x) => !/name="Machine_KPI"/.test(x)), "no part named Machine_KPI");
check("every table sits on the header row 5", tabs.every((x) => rect(x.ref).r1 === 5), [...new Set(tabs.map((x) => rect(x.ref).r1))].join(","));
check("every table uses the Sabry style", tabs.every((x) => x.style === "Sabry"), [...new Set(tabs.map((x) => x.style))].join(","));
check("the row counts are the built ones", tabs.every((x, i) => rect(x.ref).r2 - rect(x.ref).r1 === built.tables[i].rows.length), tabs.map((x, i) => `${x.name} ${rect(x.ref).r2 - rect(x.ref).r1}`).join(", "));
check("the columns of KPI_Parameters in the workbook are the three asked for", tabs.find((x) => x.name === "KPI_Parameters")!.columns.join("|") === "ID|Machine Operational ID|Part ID", tabs.find((x) => x.name === "KPI_Parameters")!.columns.join(", "));
check("no table overlaps another", tabs.every((a, i) => tabs.every((b, j) => i === j || (() => { const x = rect(a.ref), y = rect(b.ref); return x.c2 < y.c1 || y.c2 < x.c1; })())), "checked column by column");
// his sheet keeps its own column widths and its own view: the writer adds none and removes none
const tplSheetXml = await (async () => {
  const z = await JSZip.loadAsync(readFileSync(TEMPLATE));
  const wbT = await z.file("xl/workbook.xml")!.async("string");
  const relsT = await z.file("xl/_rels/workbook.xml.rels")!.async("string");
  const tagT = [...wbT.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((x) => x.includes(`name="${KPI_SHEET}"`))!;
  const ridT = /r:id="([^"]+)"/.exec(tagT)![1];
  const relT = [...relsT.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((x) => x.includes(`Id="${ridT}"`))!;
  return await z.file("xl/" + /Target="([^"]+)"/.exec(relT)![1].replace(/^\/?(xl\/)?/, ""))!.async("string");
})();
const block = (xml: string, name: string) => new RegExp(`<${name}[\\s\\S]*?</${name}>`).exec(xml)?.[0] ?? "";
check("the sheet keeps his column widths and his view, and the writer adds neither", block(sheet, "cols") === block(tplSheetXml, "cols") && block(sheet, "sheetViews") === block(tplSheetXml, "sheetViews") && !/<pane /.test(sheet), `<cols> same ${block(sheet, "cols") === block(tplSheetXml, "cols")}, sheetViews same ${block(sheet, "sheetViews") === block(tplSheetXml, "sheetViews")}, <pane> ${/<pane /.test(sheet)}`);
check("no number format is set by the writer on that sheet", !/numFmtId=/.test(sheet), "no cell carries a numFmt");
check("the writer reported the three tables", written.tables.length === 3, written.tables.map((x) => x.name).join(", "));
check("the run reports the two kinds of gap, and nothing else", built.issues.every((i) => /Machine Operational ID|no row is written/.test(i)), built.issues.length ? built.issues.join(" | ") : "no issues");
check("KPI018 writes a row only where the machine measures the scrap, so none of its rows is empty", (() => {
  const rows = PARAMS.rows.filter((r) => String(r[2]).startsWith("KPI018-"));
  return rows.length === 6 && rows.every((r) => String(r[1]) !== "");
})(), `${PARAMS.rows.filter((r) => String(r[2]).startsWith("KPI018-")).length} rows, ${PARAMS.rows.filter((r) => String(r[2]).startsWith("KPI018-") && String(r[1]) === "").length} empty`);
// Uptime is a logic KPI now, and the logic KPIs carry no parts row: its Operating Time part (KPI001-P1) is no
// longer written, so no part is left with a row on every machine
check("Operating Time is no longer a part of the calculated side", !PARTS.rows.some((r) => String(r[0]) === "KPI001-P1"), PARTS.rows.map((r) => String(r[0])).join(", "));
check("no part has a row on every machine any more", (() => {
  const every = PARTS.rows.filter((r) => PARAMS.rows.filter((x) => x[2] === r[0]).length === machines).map((r) => String(r[0]));
  return every.length === 0;
})(), PARTS.rows.filter((r) => PARAMS.rows.filter((x) => x[2] === r[0]).length === machines).map((r) => r[0]).join(", ") || "none");
check("KPI_Parameters has no empty Machine Operational ID at all", PARAMS.rows.every((r) => String(r[1]) !== ""), `${PARAMS.rows.filter((r) => String(r[1]) === "").length} empty of ${PARAMS.rows.length}`);
check("every part writes exactly the rows of the machines that measure it", PARTS.rows.every((r) => {
  const k = KPIS.find((x) => x.id === String(r[1]))!;
  const part = k.parts.find((x) => partId(k.id, x.sequence) === String(r[0]))!;
  const want = MACHINE_DATA.filter((d) => anyMeasured(d, part.specIds)).length;
  const got = PARAMS.rows.filter((x) => x[2] === r[0]).length;
  return got === want;
}), `${PARTS.rows.length} parts`);

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nKPI TABLES TEST PASSED");
process.exit(failed ? 1 : 0);
