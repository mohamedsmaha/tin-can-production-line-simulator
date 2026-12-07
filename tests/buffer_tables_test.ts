/* Buffer tables test: Buffer_Master in the machine sheet, Buffer_Log in the production sheet.
 * Run:  node tests/buffer_tables_test.ts
 * Runs a short simulation on the user's template, writes both tables with the real writer and checks
 * the rows against the model and against the engine's own buffer analysis. */
import JSZip from "jszip";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { RunLine, MACHINES, BUFFERS, CONFIG, FindDatabaseTemplate } from "../main.ts";
import type { TimelineEvent } from "../Core/ProductionTables.ts";
import { GetLineAnalysis } from "../Core/Simulation.ts";
import { WriteProductionTables, WriteBufferTables } from "../Core/ProductionWriter.ts";
import { BufferRows, BufferStatus, MachineIds, BuildBufferMaster, BuildBufferLog, BUFFER_MASTER_SHEET, BUFFER_LOG_SHEET } from "../Core/BufferTables.ts";
import { BuildUnitSteps } from "../Core/ProductionTables.ts";
import { at } from "../Core/Paths.ts";

// the workbook the run itself writes into: whatever .xlsm his Templates folder holds
const TEMPLATE = FindDatabaseTemplate();
const PERIODS = 10;
let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);
const cn = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const numToCol = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const rect = (r: string) => { const m = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(r)!; return { c1: cn(m[1]), c2: cn(m[3]), r1: Number(m[2]), r2: Number(m[4]) }; };

type Tab = { name: string; ref: string; columns: string[] };
async function sheetInfo(file: string, sheet: string) {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const wbRels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const tag = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`name="${sheet}"`))!;
  const rid = /r:id="([^"]+)"/.exec(tag)![1];
  const rel = [...wbRels.matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))!;
  const sheetPath = "xl/" + /Target="([^"]+)"/.exec(rel)![1].replace(/^\/?(xl\/)?/, "");
  const relsPath = sheetPath.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
  const xml = await zip.file(sheetPath)!.async("string");
  const rels = await zip.file(relsPath)!.async("string");
  const sst = await zip.file("xl/sharedStrings.xml")!.async("string");
  const strings = [...sst.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((x) => x[1]).join(""));
  const onSheet = new Set([...rels.matchAll(/Target="\.\.\/tables\/(table\d+\.xml)"/g)].map((m) => `xl/tables/${m[1]}`));
  const tabs: Tab[] = [];
  for (const p of Object.keys(zip.files).filter((q) => /^xl\/tables\/table\d+\.xml$/.test(q))) {
    if (!onSheet.has(p)) continue;
    const x = await zip.file(p)!.async("string");
    tabs.push({ name: /<table [^>]*? name="([^"]+)"/.exec(x)![1], ref: /<table [^>]*? ref="([^"]+)"/.exec(x)![1], columns: [...x.matchAll(/<tableColumn [^>]*? name="([^"]*)"/g)].map((m) => m[1]) });
  }
  const merges = [...xml.matchAll(/<mergeCell ref="([A-Z]+\d+:[A-Z]+\d+)"\/>/g)].map((m) => rect(m[1]));
  const cell = (r: number, c: number): string | number | undefined => {
    const row = new RegExp(`<row r="${r}"[^>]*>([\\s\\S]*?)</row>`).exec(xml)?.[1];
    if (!row) return undefined;
    const col = numToCol(c);
    const m = new RegExp(`<c r="${col}${r}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`).exec(row);
    if (!m) return undefined;
    const attrs = m[1] ?? "", inner = m[2] ?? "";
    const v = /<v>([^<]*)<\/v>/.exec(inner);
    if (!v) { const t = /<t[^>]*>([^<]*)<\/t>/.exec(inner); return t ? t[1] : ""; }
    if (/t="s"/.test(attrs)) return strings[Number(v[1])];
    const n = Number(v[1]);
    return Number.isFinite(n) ? n : v[1];
  };
  const rowsOf = (t: Tab) => {
    const r = rect(t.ref); const out: (string | number | undefined)[][] = [];
    for (let row = r.r1 + 1; row <= r.r2; row++) out.push(Array.from({ length: r.c2 - r.c1 + 1 }, (_v, j) => cell(row, r.c1 + j)));
    return out;
  };
  return { tabs, merges, rowsOf, cell };
}


const report = RunLine({}, BUFFERS, PERIODS, 60);
const timeline: TimelineEvent[] = [];
mkdirSync("output", { recursive: true });
const work = at("output/tpl_buffers.xlsm");
writeFileSync(work, readFileSync(TEMPLATE));

// what the template already carries: the writer fills those columns and adds none
const before = await sheetInfo(work, BUFFER_MASTER_SHEET);
const masterInTpl = before.tabs.find((t) => t.name === "Buffer_Master");
// the columns the code builds (his design, 6:53am): Buffer_Master 6, Buffer_Log 8 with its own ID
const MASTER_COLS = BuildBufferMaster(BUFFERS, MACHINES).tables[0].columns;
const LOG_COLS = BuildBufferLog(report, BUFFERS).tables[0].columns;

const prodRes = await WriteProductionTables(report, timeline, CONFIG.start, MACHINES, work, BUFFERS);
const machineIds = MachineIds(MACHINES);
const masterRes = await WriteBufferTables(BUFFERS, work, MACHINES);
const model = BufferRows(BUFFERS, machineIds);
const periods = GetLineAnalysis(report)!.periods.length;

const logTab = prodRes!.tables.find((t) => t.name === "Buffer_Log")!;
const masterTab = masterRes!.tables.find((t) => t.name === "Buffer_Master")!;
say(`buffers in the model: ${model.length}; periods in this run: ${periods}`);
say(`Buffer_Master ${masterTab.ref} rows ${masterTab.rows}; Buffer_Log ${logTab.ref} rows ${logTab.rows}`);
check("the model has the buffers the tables are built from", model.length === BUFFERS.length, `${BUFFERS.length} buffers`);
check("Buffer_Master has one row per buffer", masterTab.rows === BUFFERS.length, `${masterTab.rows} rows, created=${(masterTab as any).created}`);
check("Buffer_Master is created only when the template has no such table", !!((masterTab as any).created) === !masterInTpl, masterInTpl ? "the template has it" : "the template has none, so it was created");
check("Buffer_Log has one row per buffer per period", logTab.rows === BUFFERS.length * periods, `${logTab.rows} rows = ${BUFFERS.length} x ${periods}`);

const m = await sheetInfo(work, BUFFER_MASTER_SHEET);
const l = await sheetInfo(work, BUFFER_LOG_SHEET);
const master = m.tabs.find((t) => t.name === "Buffer_Master")!;
const log = l.tabs.find((t) => t.name === "Buffer_Log")!;
const col = (t: Tab, name: string) => t.columns.findIndex((c) => c.trim().toLowerCase() === name.toLowerCase());
check("Buffer_Master has exactly the columns it is built with", !!master && master.columns.join("|") === MASTER_COLS.join("|"), master ? `${master.name} ${master.ref}: ${master.columns.join(", ")}` : "missing");
check("Buffer_Log is a real table with the writer's own columns", !!log && log.columns.join("|") === LOG_COLS.join("|"), log ? `${log.name} ${log.ref}: ${log.columns.join(", ")}` : "missing");

const masterRows = m.rowsOf(master);
const ids = masterRows.map((r) => String(r[0]));
check("one row per buffer, ids BUF-01 ... in flow order", ids.join(",") === model.map((b) => b.id).join(","), `${ids.length} rows: ${ids[0]} ... ${ids[ids.length - 1]}`);
const iCap = col(master, "Capacity"), iInit = col(master, "Initial Quantity"), iMin = col(master, "Minimum Level");
check("the master carries the model's own capacities and minimum levels",
  masterRows.every((r, i) => Number(r[iCap]) === model[i].capacity && Number(r[iMin]) === model[i].minimumLevel),
  `BUF-01: capacity ${masterRows[0][iCap]} | initial ${masterRows[0][iInit]} | min ${masterRows[0][iMin]}`);
check("the master has no duplicate buffer id", new Set(ids).size === ids.length, `${new Set(ids).size} distinct ids`);
check("Buffer_Master overlaps no other table and no merged range in the machine sheet", (() => {
  const r = rect(master.ref);
  const clash = m.tabs.filter((t) => t !== master).some((t) => { const b = rect(t.ref); return r.c1 <= b.c2 && b.c1 <= r.c2 && r.r1 <= b.r2 && b.r1 <= r.r2; });
  const mg = m.merges.some((x) => r.c1 <= x.c2 && x.c1 <= r.c2 && r.r1 <= x.r2 && x.r1 <= r.r2);
  return !clash && !mg;
})(), `${m.tabs.length} tables, ${m.merges.length} merged ranges in that sheet`);

const logRows = l.rowsOf(log);
const iId = col(log, "Buffer ID"), iIn = col(log, "Input"), iOut = col(log, "Output"), iLvl = col(log, "Current Level");
const iSpace = col(log, "Available Space"), iStat = col(log, "Buffer Status"), iStep = col(log, "Unite Step ID"), iLogId = col(log, "ID");
const cap = new Map(model.map((b) => [b.id, b]));
const perBuffer = new Map<string, number>();
const stepIds = new Set(BuildUnitSteps(report).list.map((u) => u.id));
let badStatus = 0, badSpace = 0, badLevel = 0, badInput = 0, unknown = 0, missingStart = 0;
const statusSeen = new Map<string, number>();
for (const r of logRows) {
  const id = String(r[iId]);
  const b = cap.get(id);
  if (!b) { unknown++; continue; }
  const input = Number(r[iIn]), output = Number(r[iOut]), level = Number(r[iLvl]), space = Number(r[iSpace]);
  if (!stepIds.has(String(r[iStep])) || String(r[iLogId]) === "") missingStart++;
  if (Math.abs(b.capacity - level - space) > 0.01) badSpace++;
  if (level < -0.01 || level > b.capacity + 0.01) badLevel++;
  if (!Number.isFinite(input) || !Number.isFinite(output)) badInput++;
  const s = String(r[iStat]);
  statusSeen.set(s, (statusSeen.get(s) ?? 0) + 1);
  const allowed = b.capacity === 0 ? ["Direct"] : ["Blocked", "Empty", "Full", "Low", "Normal"];
  if (!allowed.includes(s)) badStatus++;
  if (b.capacity > 0) {
    if (s === "Empty" && level > 0.5) badStatus++;
    if (s === "Full" && Math.abs(level - b.capacity) > 0.5) badStatus++;
    if (s === "Low" && !(0.5 < level && level < b.minimumLevel)) badStatus++;
    if (s === "Normal" && level < b.minimumLevel - 0.5) badStatus++;
  }
  perBuffer.set(id, (perBuffer.get(id) ?? 0) + 1);
}
check("every buffer appears exactly once in every period", perBuffer.size === BUFFERS.length && [...perBuffer.values()].every((n) => n === periods), `${perBuffer.size} buffers x ${periods} periods`);
check("every row has its own ID and a Unite Step ID that exists in Unit_Step", missingStart === 0, `${missingStart} rows without one`);
check("no unknown buffer id in the log", unknown === 0, `${unknown} rows`);
check("Available Space = capacity - Current Level on every row", badSpace === 0, `${badSpace} mismatches`);
check("every level inside 0..capacity", badLevel === 0, `${badLevel} out of range`);
check("every status follows the rule and the level", badStatus === 0, `statuses: ${[...statusSeen.entries()].map(([k, v]) => `${k} ${v}`).join(", ")}`);

// the log's numbers are the engine's own numbers, period by period
{
  const firstPeriod = GetLineAnalysis(report)!.periods[0];
  let match = 0;
  firstPeriod.buffers.forEach((bp, idx) => {
    const b = model.find((x) => `${x.upstream} -> ${x.downstream}` === bp.name) ?? model[idx];
    if (!b) return;
    const r = logRows.find((x) => String(x[iId]) === b.id);
    if (r && Math.abs(Number(r[iLvl]) - bp.levelEnd) < 0.01 && Math.abs(Number(r[iIn]) - bp.inflow) < 0.01 && Math.abs(Number(r[iOut]) - bp.outflow) < 0.01) match++;
  });
  check("the log's Input/Output/Level are the engine's own numbers", match === firstPeriod.buffers.length, `${match} of ${firstPeriod.buffers.length} buffers in the first period`);
}
check("the status function is the documented one",
  BufferStatus(0, 0, 0, 0) === "Direct" && BufferStatus(100, 100, 10, 7) === "Blocked" &&
  BufferStatus(0, 100, 10, 0) === "Empty" && BufferStatus(100, 100, 10, 0) === "Full" &&
  BufferStatus(5, 100, 10, 0) === "Low" && BufferStatus(50, 100, 10, 0) === "Normal",
  "Direct / Blocked / Empty / Full / Low / Normal");

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nBUFFER TABLES TEST PASSED");
process.exit(failed ? 1 : 0);
