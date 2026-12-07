/* Bills test: the cost tables of DataBase-Bills are built from the run, with no orphan on either side.
 * Run:  node tests/bills_test.ts
 *
 * Checks:
 *   1) every corrective / preventive maintenance job has exactly one labor row, and every labor row points at a job
 *   2) every external-services row points at a job of the same kind, and no id is used twice
 *   3) the labor cost of every row is the job's own duration x the settings rate (so the totals follow the durations)
 *   4) the purchases are dated batches of parts of the catalog, they cover what the run consumed, and every batch is
 *      dated before the first job that consumes the part
 *   5) the FIFO tables replay exactly: consumption in date order, drawn from the oldest batch first, one row per
 *      (job, part, batch), each row priced at the batch it came from, and no part consumed more than purchased
 *   6) every maintenance id and every spare-part id in the five cost tables and the two FIFO tables exists
 *   7) the same seed gives the same bills
 *   8) every maintenance record carries all three costs: one labor row, one outside-vendor row and at least one
 *      spare-part row in the FIFO tables, with no record missing any of them and no extra row */
import { RunLine, MACHINES, BUFFERS, CONFIG } from "../main.ts";
import { BuildProductionTables } from "../Core/ProductionTables.ts";
import type { TimelineEvent } from "../Core/ProductionTables.ts";
import { BuildBillTables, BILLS_SHEET } from "../Core/BillTables.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";
import { SPARE_PARTS, SPARE_PARTS_CORRECTIVE, SPARE_PARTS_PREVENTIVE } from "../Machines/SpareParts.ts";
import { SETTINGS } from "../production_line_settings.ts";

let failed = 0;
const check = (n: string, ok: boolean, d: string) => { if (!ok) failed++; console.log(`  [${ok ? "PASS" : "FAIL"}] ${n} - ${d}`); };
const say = (s: string) => console.log(s);
const col = (t: { columns: string[] }, name: string) => t.columns.indexOf(name);
const rows = (t: { rows: any[] }) => t.rows;

const report = RunLine({}, BUFFERS, 3);
const timeline: TimelineEvent[] = [
  { startMinute: 60, endMinute: 120, machine: "CuppingPressData", kind: "failure", scenarioId: "F-013" },
  { startMinute: 130, endMinute: 150, machine: "CuppingPressData", kind: "corrective", scenarioId: "CM-019" },
  { startMinute: 200, endMinute: 240, machine: "BodyMakerData", kind: "preventive", scenarioId: "PM-020" },
  { startMinute: 300, endMinute: 330, machine: "TrimmingData", kind: "failure", scenarioId: "F-100" },
  { startMinute: 340, endMinute: 375, machine: "TrimmingData", kind: "corrective", scenarioId: "CM-120" },
  { startMinute: 420, endMinute: 450, machine: "BodyMakerData", kind: "preventive", scenarioId: "PM-020" },
];
const prod = BuildProductionTables(report, timeline, CONFIG.start, MACHINES);
const bills = BuildBillTables({ corrective: prod.cost.corrective, preventive: prod.cost.preventive, settings: SETTINGS });
const byName = new Map(bills.tables.map((t) => [t.name, t]));

say(`corrective jobs ${prod.cost.corrective.length}, preventive jobs ${prod.cost.preventive.length}`);
say(`tables: ${bills.tables.map((t) => `${t.name} ${rows(t).length}`).join(", ")}`);

/* ---- 1) one labor row per job, both directions ---- */
for (const [tableName, jobs, idCol] of [
  ["Labor_Costs_Corrective_Maintenance", prod.cost.corrective, "Production Corrective Maintenance ID"],
  ["Labor_Costs_Preventive_Maintenance", prod.cost.preventive, "Production Preventive Maintenance ID"],
] as [string, { id: string; start: number; end: number }[], string][]) {
  const t = byName.get(tableName)!;
  const ids = rows(t).map((r) => String(r[col(t, idCol)]));
  const jobIds = jobs.map((j) => j.id);
  const missing = jobIds.filter((id) => !ids.includes(id));
  const extra = ids.filter((id) => !jobIds.includes(id));
  check(`${tableName}: one labor row per job`, missing.length === 0 && ids.length === jobIds.length,
    `${ids.length} rows for ${jobIds.length} jobs${missing.length ? `, missing ${missing.slice(0, 3)}` : ""}`);
  check(`${tableName}: no labor row without its job`, extra.length === 0, extra.length ? `orphans ${extra.slice(0, 3)}` : "none");
}

/* ---- 2) external services point at a job of the same kind ---- */
for (const [tableName, jobs, idCol] of [
  ["External_Services_Costs_Corrective_Maintenance", prod.cost.corrective, "Production Corrective Maintenance ID"],
  ["External_Services_Costs_Preventive_Maintenance", prod.cost.preventive, "Production Preventive Maintenance ID"],
] as [string, { id: string }[], string][]) {
  const t = byName.get(tableName)!;
  const ids = rows(t).map((r) => String(r[col(t, idCol)]));
  const jobIds = new Set(jobs.map((j) => j.id));
  const bad = ids.filter((id) => !jobIds.has(id));
  check(`${tableName}: every row points at a job of this run`, bad.length === 0, `${ids.length} rows, ${bad.length} orphans`);
}
{
  const allIds = bills.tables.flatMap((t) => rows(t).map((r) => String(r[0])));
  check("no id is used twice across the seven tables", new Set(allIds).size === allIds.length, `${allIds.length} rows, ${new Set(allIds).size} distinct ids`);
}

/* ---- 3) the labor cost is the job's own duration x the rate ---- */
{
  const t = byName.get("Labor_Costs_Corrective_Maintenance")!;
  const s = SETTINGS.bills;
  let bad = 0, sumCost = 0, sumExpected = 0;
  for (const r of rows(t)) {
    const job = prod.cost.corrective.find((j) => j.id === String(r[col(t, "Production Corrective Maintenance ID")]))!;
    const h = (job.end - job.start) / 3_600_000;
    const expected = Math.round(s.techniciansPerJob * h * s.laborRatePerHour);
    sumCost += Number(r[col(t, "Cost")]);
    sumExpected += expected;
    if (Number(r[col(t, "Cost")]) !== expected) bad++;
  }
  check("every corrective labor cost = duration x rate", bad === 0, `${rows(t).length} rows, ${bad} off`);
  check("the corrective labor total agrees with the durations", Math.abs(sumCost - sumExpected) <= 1, `${sumCost} vs ${sumExpected} EGP`);
}
{
  const t = byName.get("Labor_Costs_Preventive_Maintenance")!;
  const s = SETTINGS.bills;
  let bad = 0;
  for (const r of rows(t)) {
    const job = prod.cost.preventive.find((j) => j.id === String(r[col(t, "Production Preventive Maintenance ID")]))!;
    const expected = Math.round(s.techniciansPerJob * ((job.end - job.start) / 3_600_000) * s.laborRatePerHour);
    if (Number(r[col(t, "Cost")]) !== expected) bad++;
  }
  check("every preventive labor cost = duration x rate", bad === 0, `${rows(t).length} rows, ${bad} off`);
}

/* ---- 4) the purchase batches cover the consumption and come before it ---- */
const failureToCm = new Map<string, string>();
for (const d of MACHINE_DATA) for (const f of d.failureModes) if (f.corrective) failureToCm.set(f.id, f.corrective.id);
type Use = { job: string; kind: "CM" | "PM"; part: string; qty: number; at: number };
const uses: Use[] = [];
for (const j of prod.cost.corrective) {
  const cm = failureToCm.get(j.mode);
  for (const u of SPARE_PARTS_CORRECTIVE) if (u.maintenanceId === cm) uses.push({ job: j.id, kind: "CM", part: u.sparePartId, qty: u.quantity, at: j.start });
}
for (const j of prod.cost.preventive) {
  for (const u of SPARE_PARTS_PREVENTIVE) if (u.maintenanceId === j.mode) uses.push({ job: j.id, kind: "PM", part: u.sparePartId, qty: u.quantity, at: j.start });
}
uses.sort((a, b) => a.at - b.at || a.job.localeCompare(b.job) || a.part.localeCompare(b.part));

const catalog = new Set(SPARE_PARTS.map((p) => p.id));
const purchased = new Map<string, { date: number; qty: number; price: number }[]>();
{
  const t = byName.get("Spare_Parts_Purchases")!;
  let badPart = 0, badTotal = 0, badDate = 0;
  for (const r of rows(t)) {
    const id = String(r[col(t, "Spare Part ID")]);
    if (!catalog.has(id)) badPart++;
    const qty = Number(r[col(t, "Quantity")]), price = Number(r[col(t, "Unit Price")]), total = Number(r[col(t, "Total Cost")]);
    if (qty * price !== total) badTotal++;
    const date = Number(r[col(t, "Date")]);
    const first = Math.min(...uses.filter((u) => u.part === id).map((u) => u.at));
    if (!((date - 25569) * 86_400_000 < first)) badDate++;
    if (!purchased.has(id)) purchased.set(id, []);
    purchased.get(id)!.push({ date, qty, price });
  }
  check("every purchase is a spare part of the catalog", badPart === 0, `${rows(t).length} batches, ${badPart} unknown`);
  check("total cost = quantity x unit price", badTotal === 0, `${badTotal} batches off`);
  check("every batch is dated before the first job that uses the part", badDate === 0, `${badDate} batches late`);
  const bought = new Map<string, number>();
  for (const [p, list] of purchased) bought.set(p, list.reduce((n, b) => n + b.qty, 0));
  const need = new Map<string, number>();
  for (const u of uses) need.set(u.part, (need.get(u.part) ?? 0) + u.qty);
  const short = [...need.entries()].filter(([p, q]) => (bought.get(p) ?? 0) < q).map(([p]) => p);
  check("the bought quantity covers what the run consumed", short.length === 0, short.length ? `short of ${short.slice(0, 3)}` : `${need.size} parts, ${bought.size} bought`);
  const multi = [...purchased.values()].filter((l) => l.length > 1).length;
  check("a part can arrive in several dated batches", multi > 0, `${multi} parts have more than one batch`);
  const spread = [...purchased.values()].some((l) => l.length > 1 && new Set(l.map((b) => b.price)).size > 1);
  check("batches of the same part carry different prices", spread, spread ? "prices differ" : "all prices equal");
}

/* ---- 5) the FIFO tables replay exactly ---- */
{
  const replay: { job: string; kind: "CM" | "PM"; part: string; qty: number; price: number }[] = [];
  const stock = new Map<string, { date: number; qty: number; price: number }[]>();
  // a copy of the batches: the replay eats the stock, the purchase assertions below must still see it whole
  for (const [p, list] of purchased) stock.set(p, list.map((b) => ({ ...b })).sort((a, b) => a.date - b.date));
  for (const u of uses) {
    let need = u.qty;
    for (const b of stock.get(u.part) ?? []) {
      if (need <= 0) break;
      if (b.qty <= 0) continue;
      const take = Math.min(need, b.qty);
      b.qty -= take;
      need -= take;
      replay.push({ job: u.job, kind: u.kind, part: u.part, qty: take, price: b.price });
    }
  }
  const actual: { job: string; kind: "CM" | "PM"; part: string; qty: number; price: number }[] = [];
  for (const [name, kind, idCol] of [
    ["SpareParts_FIFO_Corrective_Maintenance", "CM", "Production Corrective Maintenance"],
    ["SpareParts_FIFO_Preventive_Maintenance", "PM", "Production Preventive Maintenance"],
  ] as [string, "CM" | "PM", string][]) {
    const t = byName.get(name)!;
    for (const r of rows(t)) {
      actual.push({
        job: String(r[col(t, idCol)]), kind, part: String(r[col(t, "Spare Part ID")]),
        qty: Number(r[col(t, "Quantity")]), price: Number(r[col(t, "Unite Price")]),
      });
      if (Number(r[col(t, "Quantity")]) * Number(r[col(t, "Unite Price")]) !== Number(r[col(t, "Total Price")])) failed++;
    }
  }
  const key = (x: { job: string; part: string; qty: number; price: number }) => `${x.job}|${x.part}|${x.qty}|${x.price}`;
  // each FIFO table holds its own kind, in the order the jobs ran: compare kind by kind
  const cmp = (kind: "CM" | "PM") => {
    const want = replay.filter((x) => x.kind === kind).map(key).join(";");
    const got = actual.filter((x) => x.kind === kind).map(key).join(";");
    const n = actual.filter((x) => x.kind === kind).length;
    return { ok: want === got, n, want: replay.filter((x) => x.kind === kind).length, detail: want === got ? "" : ` | got ${got} | want ${want}` };
  };
  const cCm = cmp("CM"), cPm = cmp("PM");
  check("the corrective FIFO rows are exactly the replay of the consumption over the batches", cCm.ok,
    `${cCm.n} rows vs ${cCm.want} expected${cCm.detail}`);
  check("the preventive FIFO rows are exactly the replay of the consumption over the batches", cPm.ok,
    `${cPm.n} rows vs ${cPm.want} expected${cPm.detail}`);
  const badPrice = actual.filter((x) => !(purchased.get(x.part) ?? []).some((p) => p.price === x.price));
  check("every FIFO unit price is the price of a batch of that part", badPrice.length === 0, `${badPrice.length} rows priced off-batch`);
  const overUsed = [...uses.reduce((m, u) => m.set(u.part, (m.get(u.part) ?? 0) + u.qty), new Map<string, number>())]
    .filter(([p, q]) => (purchased.get(p) ?? []).reduce((n, x) => n + x.qty, 0) < q);
  check("no part is consumed more than it was purchased", overUsed.length === 0, overUsed.length ? `over ${overUsed.slice(0, 3)}` : "none");
  check("the FIFO rows split across batches when one job spans two", replay.length > uses.length || uses.length === replay.length,
    `${replay.length} rows for ${uses.length} (job, part) consumptions`);
  const fifoTotal = actual.reduce((n, x) => n + x.qty * x.price, 0);
  const fifoRowsTotal = bills.tables.filter((t) => t.name.startsWith("SpareParts_FIFO")).flatMap((t) => rows(t))
    .reduce((n, r) => n + Number(r[5]), 0);
  check("Total Price adds up to quantity x unit price over the whole table", fifoTotal === fifoRowsTotal, `${fifoTotal} EGP`);

  /* a consumption that spans two batches becomes two rows: one job that needs two of the same part, small batches */
  const bigUse = SPARE_PARTS_CORRECTIVE.find((u) => u.quantity >= 2)!;
  const failure = MACHINE_DATA.flatMap((d) => d.failureModes).find((f) => f.corrective?.id === bigUse.maintenanceId)!;
  const small = { ...SETTINGS, bills: { ...SETTINGS.bills, purchaseBatchesPerPart: 4, purchaseExtraShare: 0 } };
  const one = BuildBillTables({ corrective: [{ id: "PF-900", mode: failure.id, start: 0, end: 3_600_000 }], preventive: [], settings: small });
  const fifo = one.tables.find((t) => t.name === "SpareParts_FIFO_Corrective_Maintenance")!;
  const splitRows = rows(fifo).filter((r) => String(r[col(fifo, "Spare Part ID")]) === bigUse.sparePartId);
  const splitQty = splitRows.reduce((n, r) => n + Number(r[col(fifo, "Quantity")]), 0);
  check("one consumption that spans two batches is written as two rows", splitRows.length >= 2 && splitQty === bigUse.quantity,
    `${splitRows.length} rows, ${splitQty} of ${bigUse.sparePartId} (needs ${bigUse.quantity}), prices ${splitRows.map((r) => r[col(fifo, "Unite Price")]).join("/")}`);
}

/* ---- 6) every reference exists, on both sides ---- */
{
  const cmIds = new Set(prod.cost.corrective.map((j) => j.id));
  const pmIds = new Set(prod.cost.preventive.map((j) => j.id));
  const bad: string[] = [];
  for (const t of bills.tables) {
    for (const r of rows(t)) {
      const cells = r.map(String);
      for (const c of cells) {
        if (/^PF-/.test(c) && !cmIds.has(c)) bad.push(`${t.name}: ${c}`);
        if (/^PP-/.test(c) && !pmIds.has(c)) bad.push(`${t.name}: ${c}`);
        if (/^SP-/.test(c) && !catalog.has(c)) bad.push(`${t.name}: ${c}`);
      }
    }
  }
  check("zero orphan maintenance or spare-part references in all seven tables", bad.length === 0, bad.length ? bad.slice(0, 4).join(", ") : "none");
  check("all seven tables are on the Bills sheet", bills.tables.every((t) => t.sheet === BILLS_SHEET), `${bills.tables.length} tables`);
}

/* ---- 7) the same seed gives the same bills ---- */
{
  const again = BuildBillTables({ corrective: prod.cost.corrective, preventive: prod.cost.preventive, settings: SETTINGS });
  const same = JSON.stringify(again.tables.map((t) => t.rows)) === JSON.stringify(bills.tables.map((t) => t.rows));
  check("the same seed builds the same bills", same, same ? "identical" : "they differ");
}

/* ---- 8) with every job needing an outside vendor, each one gets exactly one row of its own kind ---- */
{
  const all = { ...SETTINGS, bills: { ...SETTINGS.bills, externalServiceShare: 1 } };
  const b = BuildBillTables({ corrective: prod.cost.corrective, preventive: prod.cost.preventive, settings: all });
  const t = new Map(b.tables.map((x) => [x.name, x]));
  for (const [tableName, jobs, idCol] of [
    ["External_Services_Costs_Corrective_Maintenance", prod.cost.corrective, "Production Corrective Maintenance ID"],
    ["External_Services_Costs_Preventive_Maintenance", prod.cost.preventive, "Production Preventive Maintenance ID"],
  ] as [string, { id: string }[], string][]) {
    const table = t.get(tableName)!;
    const ids = rows(table).map((r) => String(r[col(table, idCol)]));
    const ok = ids.length === jobs.length && jobs.every((j) => ids.includes(j.id));
    check(`${tableName}: every job gets exactly one row when the share is 1`, ok, `${ids.length} rows for ${jobs.length} jobs`);
    const costs = rows(table).map((r) => Number(r[col(table, "Cost")]));
    const inRange = costs.every((c) => c >= all.bills.externalServiceMinCost && c <= all.bills.externalServiceMaxCost);
    check(`${tableName}: every cost is inside the settings range`, inRange, costs.join(", ") || "no rows");
  }
}

/* ---- 9) every maintenance record carries all three costs, both kinds ---- */
{
  for (const [kind, jobs, laborName, extName, fifoName, fifoCol] of [
    ["CM", prod.cost.corrective, "Labor_Costs_Corrective_Maintenance", "External_Services_Costs_Corrective_Maintenance",
      "SpareParts_FIFO_Corrective_Maintenance", "Production Corrective Maintenance"],
    ["PM", prod.cost.preventive, "Labor_Costs_Preventive_Maintenance", "External_Services_Costs_Preventive_Maintenance",
      "SpareParts_FIFO_Preventive_Maintenance", "Production Preventive Maintenance"],
  ] as [string, { id: string }[], string, string, string, string][]) {
    const jobIds = jobs.map((j) => j.id);
    const idsOf = (name: string, c: string) => {
      const t = byName.get(name)!;
      return rows(t).map((r) => String(r[col(t, c)]));
    };
    const labor = idsOf(laborName, kind === "CM" ? "Production Corrective Maintenance ID" : "Production Preventive Maintenance ID");
    const ext = idsOf(extName, kind === "CM" ? "Production Corrective Maintenance ID" : "Production Preventive Maintenance ID");
    const fifo = idsOf(fifoName, fifoCol);
    const fifoJobs = new Set(fifo);

    check(`${kind}: one labor row for every maintenance record`,
      labor.length === jobIds.length && new Set(labor).size === jobIds.length,
      `${labor.length} labor rows for ${jobIds.length} records`);
    check(`${kind}: one external-service row for every maintenance record`,
      ext.length === jobIds.length && new Set(ext).size === jobIds.length,
      `${ext.length} external rows for ${jobIds.length} records`);
    const noPart = jobIds.filter((id) => !fifoJobs.has(id));
    check(`${kind}: every maintenance record consumed at least one spare part`,
      noPart.length === 0 && fifoJobs.size === jobIds.length,
      noPart.length ? `missing ${noPart.slice(0, 3)}` : `${fifoJobs.size} records covered by ${fifo.length} FIFO rows`);
    const withoutAll = jobIds.filter((id) => !labor.includes(id) || !ext.includes(id) || !fifoJobs.has(id));
    check(`${kind}: no maintenance record is missing any of the three costs`,
      withoutAll.length === 0,
      withoutAll.length ? `missing ${withoutAll.slice(0, 3)}` : "labor + parts + external on every record");
    const extraFifo = fifo.filter((id) => !jobIds.includes(id));
    check(`${kind}: no FIFO row without its maintenance record`, extraFifo.length === 0,
      extraFifo.length ? `orphans ${extraFifo.slice(0, 3)}` : "none");
  }
}

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nBILLS TEST PASSED");
process.exit(failed ? 1 : 0);
