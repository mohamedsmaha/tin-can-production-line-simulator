import type { DbTable } from "./DatabaseTables.ts";
import { MACHINE_DATA } from "../Machines/Registry.ts";
import { SPARE_PARTS, SPARE_PARTS_CORRECTIVE, SPARE_PARTS_PREVENTIVE } from "../Machines/SpareParts.ts";
import { serial } from "./ProductionTables.ts";
import type { LineSettings } from "../production_line_settings.ts";

/* ================================================================== */
/* The cost tables of the sheet "DataBase-Bills", built from the run.  */
/*   Labor_Costs_*           one row per corrective / preventive job   */
/*   External_Services_*     a share of those jobs, drawn from settings */
/*   Spare_Parts_Purchases   dated batches of every part the run used  */
/*   SpareParts_FIFO_*       what every job took, drawn FIFO out of    */
/*                           those batches: one row per (job, part,     */
/*                           batch), priced at the batch it came from   */
/* Every rate, share and range comes from settings.bills.              */
/* ================================================================== */

export const BILLS_SHEET = "DataBase-Bills";
export const FIFO_TABLES = ["SpareParts_FIFO_Corrective_Maintenance", "SpareParts_FIFO_Preventive_Maintenance"];

/** one maintenance job of the run: its row id, the mode it came from, and when it ran (ms) */
export type BillJob = { id: string; mode: string; start: number; end: number };

/** one part that one job consumed */
type Use = { job: string; kind: "CM" | "PM"; part: string; qty: number; at: number };

export type BillBuild = {
  tables: DbTable[];
  stats: { corrective: number; preventive: number; laborRows: number; externalRows: number; purchaseBatches: number; consumedParts: number; consumedQuantity: number; fifoCorrective: number; fifoPreventive: number };
  issues: string[];
};

/* the generator's own RNG (mulberry32): the same seed gives the same bills */
function rng(seed: number | null): () => number {
  let a = (seed ?? (Date.now() % 2147483647)) >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (p: string, n: number, w: number) => `${p}-${String(n).padStart(w, "0")}`;
const hoursOf = (ms: number) => Math.max(0, ms) / 3_600_000;
const DAY = 86_400_000;

/** the corrective maintenance (CM-xxx) that fixes every failure mode (F-xxx) */
function correctiveOf(): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of MACHINE_DATA) for (const f of d.failureModes) if (f.corrective) m.set(f.id, f.corrective.id);
  return m;
}

/** the parts one maintenance mode consumes, from the spare-parts source (the same rows as Spare_Parts_* tables) */
function partsByMode(): { cm: Map<string, { part: string; qty: number }[]>; pm: Map<string, { part: string; qty: number }[]> } {
  const cm = new Map<string, { part: string; qty: number }[]>();
  const pm = new Map<string, { part: string; qty: number }[]>();
  const add = (m: Map<string, { part: string; qty: number }[]>, k: string, v: { part: string; qty: number }) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(v);
  };
  for (const u of SPARE_PARTS_CORRECTIVE) add(cm, u.maintenanceId, { part: u.sparePartId, qty: u.quantity });
  for (const u of SPARE_PARTS_PREVENTIVE) add(pm, u.maintenanceId, { part: u.sparePartId, qty: u.quantity });
  return { cm, pm };
}

/** the parts any job consumes when the source maps none to its mode: a consumable is used on every job, so a
 *  maintenance record never runs without a spare part (chosen by the job's place in the run, not by the RNG) */
function fallbackParts(): string[] {
  return SPARE_PARTS.filter((p) => /consumable/i.test(p.category)).map((p) => p.id);
}

export function BuildBillTables(input: { corrective: BillJob[]; preventive: BillJob[]; settings: LineSettings }): BillBuild {
  const { corrective, preventive, settings } = input;
  const s = settings.bills;
  const issues: string[] = [];
  const r = rng(settings.randomSeed === null ? null : (settings.randomSeed ^ 0x5bf03635) >>> 0);

  const failureToCm = correctiveOf();
  const parts = partsByMode();

  const T = (name: string, columns: string[]): DbTable => ({ name, sheet: BILLS_SHEET, columns, rows: [] });
  const purchases = T("Spare_Parts_Purchases", ["ID", "Spare Part ID", "Quantity", "Unit Price", "Total Cost", "Supplier", "Invoice Number", "Date"]);
  const laborCm = T("Labor_Costs_Corrective_Maintenance", ["ID", "Production Corrective Maintenance ID", "Cost", "Note"]);
  const laborPm = T("Labor_Costs_Preventive_Maintenance", ["ID", "Production Preventive Maintenance ID", "Cost", "Note"]);
  const extCm = T("External_Services_Costs_Corrective_Maintenance", ["ID", "Production Corrective Maintenance ID", "Cost", "Note"]);
  const extPm = T("External_Services_Costs_Preventive_Maintenance", ["ID", "Production Preventive Maintenance ID", "Cost", "Note"]);
  const fifoCm = T("SpareParts_FIFO_Corrective_Maintenance", ["ID", "Production Corrective Maintenance", "Spare Part ID", "Quantity", "Unite Price", "Total Price"]);
  const fifoPm = T("SpareParts_FIFO_Preventive_Maintenance", ["ID", "Production Preventive Maintenance", "Spare Part ID", "Quantity", "Unite Price", "Total Price"]);

  /* every (job, part) the run consumed, in the order it happened */
  const uses: Use[] = [];
  let laborN = 0, extN = 0;
  const labor = (job: BillJob, table: DbTable, what: string) => {
    const h = hoursOf(job.end - job.start);
    const cost = Math.round(s.techniciansPerJob * h * s.laborRatePerHour);
    const note = `${s.techniciansPerJob} technician${s.techniciansPerJob > 1 ? "s" : ""} x ${h.toFixed(2)} h x ${s.laborRatePerHour} EGP/h (${what})`;
    table.rows.push([pad("LC", ++laborN, 3), job.id, cost, note]);
  };
  const external = (job: BillJob, table: DbTable) => {
    if (r() >= s.externalServiceShare) return;
    const cost = Math.round(s.externalServiceMinCost + r() * (s.externalServiceMaxCost - s.externalServiceMinCost));
    table.rows.push([pad("EC", ++extN, 3), job.id, cost, `outside vendor for ${job.id}`]);
  };

  /* every job carries all three costs: one labor row, one outside-vendor row, and at least one spare part. A job the
     source maps no part to still consumes a consumable, so no maintenance record comes out without a part. */
  const consumables = fallbackParts();
  const fallback = (i: number) => {
    if (!consumables.length) return [];
    return [{ part: consumables[i % consumables.length], qty: 1 + (i % 2) }];
  };
  for (const [i, job] of corrective.entries()) {
    labor(job, laborCm, "corrective");
    external(job, extCm);
    const cm = failureToCm.get(job.mode);
    if (!cm) issues.push(`${job.id}: failure mode ${job.mode} has no corrective maintenance in Names.ts, so its part is the job consumable`);
    const mapped = cm ? (parts.cm.get(cm) ?? []) : [];
    for (const u of mapped.length ? mapped : fallback(i)) uses.push({ job: job.id, kind: "CM", part: u.part, qty: u.qty, at: job.start });
  }
  for (const [i, job] of preventive.entries()) {
    labor(job, laborPm, "preventive");
    external(job, extPm);
    const mapped = parts.pm.get(job.mode) ?? [];
    for (const u of mapped.length ? mapped : fallback(i)) uses.push({ job: job.id, kind: "PM", part: u.part, qty: u.qty, at: job.start });
  }
  uses.sort((a, b) => a.at - b.at || a.job.localeCompare(b.job) || a.part.localeCompare(b.part));

  /* the dated purchase batches: every part that the run used is bought in `purchaseBatchesPerPart` batches, all of
     them before the first job that consumes it, enough together to cover the consumption */
  type Batch = { part: string; date: number; qty: number; price: number; invoice: string };
  const stock = new Map<string, Batch[]>();
  let batches = 0;
  for (const part of SPARE_PARTS) {
    const mine = uses.filter((u) => u.part === part.id);
    if (!mine.length) continue;
    const total = mine.reduce((n, u) => n + u.qty, 0);
    const first = Math.min(...mine.map((u) => u.at));
    const n = Math.max(1, Math.round(s.purchaseBatchesPerPart));
    const perBatch = Math.ceil((total / n) * (1 + s.purchaseExtraShare));
    const basePrice = Math.round(s.sparePartPriceMin + r() * (s.sparePartPriceMax - s.sparePartPriceMin));
    const list: Batch[] = [];
    for (let k = 0; k < n; k++) {
      // the batches are spread over the lead-time window; the oldest one is the furthest back
      const lead = s.purchaseLeadDaysMin + Math.round((k * (s.purchaseLeadDaysMax - s.purchaseLeadDaysMin)) / Math.max(1, n - 1));
      const date = first - lead * DAY;
      const price = Math.max(1, Math.round(basePrice * (1 + (r() * 2 - 1) * s.batchPriceSpread)));
      const supplier = s.suppliers[Math.floor(r() * s.suppliers.length)] ?? "";
      const invoice = `INV-${new Date(date).getUTCFullYear()}-${100 + ++batches}`;
      list.push({ part: part.id, date, qty: perBatch, price, invoice });
      purchases.rows.push([pad("PUR", batches, 3), part.id, perBatch, price, perBatch * price, supplier, invoice, Math.floor(serial(date))]);
    }
    list.sort((a, b) => a.date - b.date);
    stock.set(part.id, list);
  }

  /* FIFO: every job takes its parts out of the oldest batch that still has stock; a job that spans two batches gets
     one row per batch, each priced at its own batch */
  let fifoN = 0;
  for (const u of uses) {
    let need = u.qty;
    const list = stock.get(u.part) ?? [];
    for (const b of list) {
      if (need <= 0) break;
      if (b.qty <= 0) continue;
      const take = Math.min(need, b.qty);
      b.qty -= take;
      need -= take;
      const table = u.kind === "CM" ? fifoCm : fifoPm;
      table.rows.push([pad(u.kind === "CM" ? "FIFO-C" : "FIFO-P", ++fifoN, 3), u.job, u.part, take, b.price, take * b.price]);
    }
    if (need > 0) issues.push(`${u.job}: ${need} of ${u.part} consumed but not bought`);
  }
  // every maintenance record must come out of the replay with at least one part row
  const withParts = new Set([...fifoCm.rows, ...fifoPm.rows].map((row) => String(row[1])));
  for (const job of [...corrective, ...preventive]) if (!withParts.has(job.id)) issues.push(`${job.id}: no spare part row was written for it`);

  // the id counters are per table: give the preventive rows their own FIFO-P numbering
  const cmCount = fifoCm.rows.length;
  fifoPm.rows.forEach((row, i) => { row[0] = pad("FIFO-P", i + 1, 3); });
  fifoCm.rows.forEach((row, i) => { row[0] = pad("FIFO-C", i + 1, 3); });

  const tables = [purchases, laborCm, laborPm, extCm, extPm, fifoCm, fifoPm];
  return {
    tables,
    stats: {
      corrective: corrective.length,
      preventive: preventive.length,
      laborRows: laborN,
      externalRows: extN,
      purchaseBatches: batches,
      consumedParts: new Set(uses.map((u) => u.part)).size,
      consumedQuantity: uses.reduce((n, u) => n + u.qty, 0),
      fifoCorrective: cmCount,
      fifoPreventive: fifoPm.rows.length,
    },
    issues,
  };
}
