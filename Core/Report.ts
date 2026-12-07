import { writeFileSync } from "node:fs";
import { CalculateReport } from "./CalculateReport.ts";
import { sortByOrder } from "./Transformar.ts";
import type { ExternalContext, Machine, Scenario } from "./Types.ts";

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

const RUNS = 1;
const DECIMALS = 2;

type Stats = { min: number; avg: number; max: number };

type ScenarioStats<M extends string> = {
  label: string;
  title: string;
  mode: string;
  stats: Record<M, Stats>;
};

/* ------------------------------------------------------------------ */
/* Calculate Statistics                                                */
/* ------------------------------------------------------------------ */

function simulateStats<M extends string>(
  machine: Machine<M>,
  measurements: Machine<M>["measurements"],
  scenario: Scenario<M>,
  external: ExternalContext,
  runs = RUNS
): Record<M, Stats> {
  const acc = {} as Record<M, { min: number; max: number; sum: number }>;

  for (let i = 0; i < runs; i++) {
    const report = CalculateReport(scenario.Variables, measurements, scenario.operatingMode, undefined, external);

    // only the real measurements (skips the "OperatingMode" text field)
    for (const { measurement: name } of scenario.Variables) {
      const value = (report[name] as { value: number }).value;
      const current = acc[name];

      if (!current) {
        acc[name] = { min: value, max: value, sum: value };
      } else {
        current.min = Math.min(current.min, value);
        current.max = Math.max(current.max, value);
        current.sum += value;
      }
    }
  }

  const round = (value: number) => Number(value.toFixed(DECIMALS));
  const result = {} as Record<M, Stats>;

  for (const name of sortByOrder(machine.reportOrder, Object.keys(acc) as M[])) {
    const a = acc[name];
    result[name] = { min: round(a.min), avg: round(a.sum / runs), max: round(a.max) };
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Main Function: one HTML comparison table per machine                */
/* ------------------------------------------------------------------ */

export function PrintScenarioReport<M extends string>(
  machine: Machine<M>,
  durationMinutes = 60,
  /** only needed if this machine has "cross-machine" measurements: values of the other machines */
  external: ExternalContext = {}
): void {
  const scenarioSet = machine.CreateScenarios(durationMinutes);
  const allStats: ScenarioStats<M>[] = [];

  for (const scenario of scenarioSet.all) {
    allStats.push({
      label: scenario.Identity.id,
      title: scenario.Identity.name,
      mode: scenario.operatingMode,
      stats: simulateStats(machine, scenarioSet.measurements, scenario, external),
    });
  }

  const rows = Object.keys(allStats[0].stats) as M[];

  const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  const groups: { mode: string; count: number }[] = [];
  for (const scenario of allStats) {
    const last = groups[groups.length - 1];
    if (last && last.mode === scenario.mode) last.count++;
    else groups.push({ mode: scenario.mode, count: 1 });
  }

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(machine.name)} - Average Comparison</title>
<style>
body { font: 13px system-ui; margin: 16px; background: #fafafa; }
.wrap { overflow: auto; max-height: 85vh; border: 1px solid #ccc; background: white; }
table { border-collapse: separate; border-spacing: 0; }
th, td { padding: 5px 10px; border-bottom: 1px solid #eee;
border-right: 1px solid #f0f0f0; text-align: right; white-space: nowrap; }
thead th { position: sticky; top: 0; background: #1f3a5f; color: white; z-index: 2; }
thead tr:nth-child(2) th { top: 28px; background: #2f557f; }
th:first-child, td:first-child { position: sticky; left: 0;
background: #f4f6f9; text-align: left; font-weight: 600; }
thead th:first-child { z-index: 3; background: #1f3a5f; }
td.zero { color: #bbb; }
tbody tr:hover td { background: #fff8d6; }
</style>
</head>
<body>
<h2>${esc(machine.name)} - Average Comparison</h2>
<p>${scenarioSet.durationMinutes} min per report | ${RUNS} runs per scenario</p>
<div class="wrap">
<table>
<thead>
<tr>
<th rowspan="2">Measurement</th>
${groups.map((g) => `<th colspan="${g.count}">${esc(g.mode)}</th>`).join("")}
</tr>
<tr>
${allStats.map((c) => `<th title="${esc(c.title)}">${esc(c.label)}</th>`).join("")}
</tr>
</thead>
<tbody>
${rows
  .map(
    (m) => `
<tr>
<td>${esc(m)}</td>
${allStats
  .map((c) => {
    const v = c.stats[m].avg;
    return `<td${v === 0 ? ' class="zero"' : ""}>${v}</td>`;
  })
  .join("")}
</tr>
`
  )
  .join("\n")}
</tbody>
</table>
</div>
</body>
</html>`;

  const file = `report-${machine.name}.html`;
  writeFileSync(file, html);
  console.log(`\nSaved ${file} -> open it in your browser`);
}
