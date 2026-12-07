import { ScenarioCategory } from "./Types.ts";
import type { AnyMachine, FullReport } from "./Types.ts";
import { GetLineAnalysis, VerifyLineBalance } from "./Simulation.ts";

/* ================================================================== */
/* Automated validation of a FullReport                                */
/*                                                                     */
/* Runs AFTER the simulation and NEVER changes a record: it only       */
/* reports. Every issue carries the rule, the subject, the report ID,  */
/* what was expected, what was found, a severity and a suggestion.     */
/* ================================================================== */

export type ValidationIssue = {
  rule: string; // which validation rule fired
  subject: string; // machine / conveyor / buffer the issue belongs to
  reportId: number | "-"; // the period, or "-" for a whole-line (config) issue
  issue: string; // what is wrong, in words
  expected: string; // the condition that should hold
  actual: string; // what the data shows
  severity: "error" | "warning" | "info";
  suggestion: string; // what to look at / change
};

export type ValidationOptions = {
  /** the production flow network, in flow order (the same list SimulateLine ran with) */
  productionFlow: string[];
  /** the utility dependency network (name + dependents), for the utility rules */
  utilities?: { name: string; dependents: string[] }[];
  periodMinutes: number; // fallback length of a period; the real length is read from every report's start/end
  flowMeasurement?: string; // default "Total Production"
  passThrough?: string[]; // side belts (scrap / reject) that only forward the product count; their own running time follows the scrap / rejects
  flow?: { unitRatio?: Record<string, number> }; // the edge unit conversions SimulateLine ran with
  rejectedMeasurement?: string; // default "Rejected Production"
  grossMeasurement?: string; // default "Gross Production"
  speedMeasurement?: string; // default "Actual Production Speed"
  operatingTime?: string; // default "Operating Time"
  idleTime?: string; // default "Idle Time"
};

const NOT_RUNNING = new Set<string>([
  ScenarioCategory.Stopped, ScenarioCategory.Corrective, ScenarioCategory.Preventive,
]);

/** measurements that are allowed to be negative (anything else negative is flagged) */
const NEGATIVE_OK = new Set(["Dew Point", "Temperature"]);

export function ValidateLine(fullReport: FullReport, machines: AnyMachine[], options: ValidationOptions): ValidationIssue[] {
  const {
    productionFlow, utilities = [], periodMinutes: fallbackMinutes,
    flowMeasurement = "Total Production", rejectedMeasurement = "Rejected Production",
    grossMeasurement = "Gross Production", speedMeasurement = "Actual Production Speed",
    operatingTime = "Operating Time", idleTime = "Idle Time",
  } = options;

  const issues: ValidationIssue[] = [];
  const push = (rule: string, subject: string, reportId: number | "-", issue: string,
    expected: string, actual: string, severity: ValidationIssue["severity"], suggestion: string) =>
    issues.push({ rule, subject, reportId, issue, expected, actual, severity, suggestion });

  const ids = Object.keys(fullReport).map(Number).sort((a, b) => a - b);
  const machineNames = new Set(machines.map((x) => x.name));
  // the real length of every report, from its own timestamps (the grid can be variable)
  const minutesOf = (id: number) => {
    const p = fullReport[id];
    const mins = (p.End.getTime() - p.start.getTime()) / 60_000;
    return mins > 0 ? mins : fallbackMinutes;
  };
  const flowSet = new Set(productionFlow);
  const analysis = GetLineAnalysis(fullReport);

  /* ---- Utility network: utilities must not be product-flow nodes ---- */
  for (const u of utilities) {
    if (flowSet.has(u.name)) {
      push("Utility Validation", u.name, "-",
        "a utility is listed as a product-processing stage",
        "utilities live in the utility dependency network only",
        `"${u.name}" appears in the production flow`, "error",
        "remove it from productionFlow and keep it in the utilities list");
    }
    for (const dep of u.dependents) {
      if (!flowSet.has(dep)) {
        push("Utility Validation", u.name, "-",
          `dependent "${dep}" is not a production-flow machine`,
          "every dependent is a machine of the production flow",
          `"${dep}" is not in the production flow`, "error", "fix the utilities configuration");
      }
    }
  }

  for (const id of ids) {
    const m = minutesOf(id);
    const period = fullReport[id];
    if (!period) continue;

    for (const machine of machines) {
      const entry = period.Data[machine.name];
      if (!entry) continue;
      const d = entry.Data as Record<string, number>;
      const stopped = NOT_RUNNING.has(entry.Mode);
      const total = Number(d[flowMeasurement] ?? 0);
      const rejected = Number(d[rejectedMeasurement] ?? 0);
      const gross = grossMeasurement in d ? Number(d[grossMeasurement]) : total + rejected;
      const good = gross - rejected;
      const op = Number(d[operatingTime] ?? 0);
      const idle = Number(d[idleTime] ?? 0);
      const speed = Number(d[speedMeasurement] ?? 0);
      const isFlow = flowSet.has(machine.name);

      /* ---- Production Validation ---- */
      if (rejected > gross + 0.5) {
        push("Production Validation", machine.name, id,
          "rejected production is more than the gross production",
          "Rejected Production <= Gross Production",
          `rejected ${rejected} > gross ${gross}`, "error",
          "check the reject equation of this machine");
      }
      if (good < -0.5) {
        push("Production Validation", machine.name, id,
          "good production is negative",
          "Good Production = Gross - Rejected >= 0",
          `good = ${good}`, "error", "check the production / reject equations");
      }
      if (grossMeasurement in d && Math.abs(total - good) > 1.5) {
        push("Production Validation", machine.name, id,
          "Total Production does not match Gross - Rejected",
          "Total Production = Gross Production - Rejected Production (Total is the accepted output)",
          `total ${total} vs gross ${gross} - rejected ${rejected} = ${good}`, "error",
          "check what the production equation passes on");
      }
      if (stopped && total > 0) {
        push("Production Validation", machine.name, id,
          "a stopped machine reports production",
          "production = 0 while Stopped / Preventive / Corrective",
          `mode "${entry.Mode}" with ${flowMeasurement} = ${total}`, "error",
          "check the stopped / maintenance scenario of this machine");
      }
      // a documented pass-through (a side belt that only forwards the product count) is exempt
      // (a run of under 0.001 min may still round up to 1 can: 36 000 cans/h x 0.001 min = 0.6 can, so only more than 1 can is an error)
      if (op <= 0.001 && total > 1 && !(options.passThrough ?? []).includes(machine.name)) {
        push("Production Validation", machine.name, id,
          "production with zero operating time",
          "a machine can only produce while it runs",
          `${operatingTime} = 0 but ${flowMeasurement} = ${total}`, "error",
          "check the operating time equation");
      }
      if (speed > 0 && op > 0.05 && total > (speed * op) / 60 + Math.max(2, 0.1 * total)) {
        push("Production Validation", machine.name, id,
          "production is more than speed x operating time allows",
          `${flowMeasurement} <= ${speedMeasurement} x ${operatingTime} / 60`,
          `${total} > ${speed.toFixed(0)} x ${op.toFixed(1)} / 60 = ${((speed * op) / 60).toFixed(0)}`, "warning",
          "check the speed and production equations");
      }
      // pass-throughs are exempt: their forwarded "Total Production" follows the good-can flow,
      // while their "Rejected Production" is their own payload (collected rejects) - independent paths
      if (!stopped && total === 0 && rejected > 0 && !(options.passThrough ?? []).includes(machine.name)) {
        push("Production Validation", machine.name, id,
          "rejected production without any production",
          "rejects come out of produced product",
          `${flowMeasurement} = 0 but ${rejectedMeasurement} = ${rejected}`, "warning",
          "check the reject equation when there is no input");
      }
      if (stopped && speed > 0) {
        push("Production Validation", machine.name, id,
          "a stopped machine reports a running speed",
          `${speedMeasurement} = 0 while the machine is not running`,
          `mode "${entry.Mode}" with speed ${speed}`, "warning",
          "check the speed equation of the stopped / maintenance scenarios");
      }

      /* ---- Time Validation ---- */
      if (op < -0.01 || idle < -0.01 || op > m + 0.01 || idle > m + 0.01) {
        push("Time Validation", machine.name, id,
          "operating / idle time outside the period",
          `0 <= time <= ${m} min`,
          `operating ${op.toFixed(1)}, idle ${idle.toFixed(1)}`, "error",
          "check the time equations");
      }
      const setup = Number(d["Setup Time"] ?? 0);
      const changeover = Number(d["Changeover Time"] ?? 0);
      const known = op + idle;
      // two conventions are in use: most machines take setup / changeover OUT OF the idle time
      // (operating + idle = the period), a few book them separately (operating + idle + setup +
      // changeover = the period). Both are accepted.
      if (Math.abs(known - m) > 1.5 && Math.abs(known + setup + changeover - m) > 1.5) {
        push("Time Validation", machine.name, id,
          "operating + idle time does not add up to the period",
          `${operatingTime} + ${idleTime} = ${m} min (setup / changeover either inside or outside the idle time)`,
          `${op.toFixed(1)} + ${idle.toFixed(1)} = ${known.toFixed(1)} (setup ${setup.toFixed(1)}, changeover ${changeover.toFixed(1)})`, "warning",
          "check where the missing / extra minutes go");
      }
      if (setup + changeover > idle + 0.5 && Math.abs(known - m) <= 1.5) {
        push("Time Validation", machine.name, id,
          "setup + changeover take more than the idle time",
          "setup and changeover are taken FROM the idle time",
          `setup ${setup.toFixed(1)} + changeover ${changeover.toFixed(1)} > idle ${idle.toFixed(1)}`, "warning",
          "check the setup / changeover equations");
      }

      /* ---- Electrical Validation ---- */
      const power = Number(d["Active Power"] ?? NaN);
      const energy = Number(d["Active Energy"] ?? NaN);
      if (!Number.isNaN(power) && !Number.isNaN(energy) && op > 0.05) {
        // two conventions are in use: energy = power x operating hours, or energy = power x the
        // whole period (constant-load machines). Both are accepted.
        const expectedOp = (power * op) / 60;
        const expectedPeriod = (power * m) / 60;
        const tol = (e: number) => Math.max(0.5, 0.15 * Math.max(1, e));
        if (Math.abs(energy - expectedOp) > tol(expectedOp) && Math.abs(energy - expectedPeriod) > tol(expectedPeriod)) {
          push("Electrical Validation", machine.name, id,
            "energy does not match power x time",
            "Active Energy = Active Power x Operating Time / 60 (or x the whole period for constant loads)",
            `energy ${energy.toFixed(2)} vs ${power.toFixed(2)} kW x ${op.toFixed(1)} min / 60 = ${expectedOp.toFixed(2)} (whole period: ${expectedPeriod.toFixed(2)})`, "warning",
            "check the power / energy equations");
        }
      }
      if (!Number.isNaN(energy) && energy > 0.5 && op <= 0.001 && !stopped && Number(d["Utility Constrained Time"] ?? 0) <= 0) {
        push("Electrical Validation", machine.name, id,
          "energy consumption without operating time",
          "energy follows the running time (standby loads excepted)",
          `${operatingTime} = 0 but Active Energy = ${energy.toFixed(2)}`, "info",
          "if this is standby consumption it is fine, otherwise check the energy equation");
      }

      /* ---- out-of-range / negative readings (condition monitoring sanity) ---- */
      for (const [key, value] of Object.entries(d)) {
        if (typeof value !== "number" || Number.isNaN(value) || !Number.isFinite(value)) {
          push("Condition Validation", machine.name, id,
            `"${key}" is not a usable number`, "a finite number", String(value), "error",
            "check the equation of this measurement");
        } else if (value < 0 && !NEGATIVE_OK.has(key)) {
          push("Condition Validation", machine.name, id,
            `"${key}" is negative`, "a value >= 0", String(value), "warning",
            "check the equation of this measurement");
        }
      }

      /* ---- Utility Validation: only dependents may lose time to a utility ---- */
      if (isFlow && Number(d["Utility Constrained Time"] ?? 0) > 0) {
        const isDependent = utilities.some((u) => u.dependents.includes(machine.name));
        if (!isDependent) {
          push("Utility Validation", machine.name, id,
            "a machine lost time to a utility it does not depend on",
            "a utility affects only its dependents",
            `Utility Constrained Time = ${d["Utility Constrained Time"]}`, "error",
            "check the utilities configuration");
        }
      }
    }

    /* ---- Buffer Validation (from the line analysis of this period) ---- */
    const a = analysis?.periods.find((p) => p.id === id);
    if (a) {
      for (const b of a.buffers) {
        if (b.levelEnd < -0.5 || b.levelEnd > b.capacity + 0.5) {
          push("Buffer Validation", b.name, id,
            "buffer level outside its limits",
            `0 <= level <= capacity (${b.capacity})`,
            `level ${b.levelEnd}`, "error", "check the buffer settle logic");
        }
        const balance = b.levelStart + b.inflow - b.outflow - b.levelEnd;
        if (Math.abs(balance) > 1) {
          push("Buffer Validation", b.name, id,
            "buffer mass balance broken",
            "levelStart + inflow - outflow = levelEnd",
            `${b.levelStart} + ${b.inflow} - ${b.outflow} != ${b.levelEnd} (off by ${balance.toFixed(1)})`, "error",
            "check the buffer settle logic");
        }
        if (b.outflow > b.levelStart + b.inflow + 0.5) {
          push("Buffer Validation", b.name, id,
            "more left the buffer than was there",
            "outflow <= levelStart + inflow",
            `outflow ${b.outflow} > ${b.levelStart} + ${b.inflow}`, "error", "check the buffer settle logic");
        }
        if (b.outflow > b.requested + 0.5) {
          push("Buffer Validation", b.name, id,
            "the downstream machine took more than it asked for",
            "outflow <= requested",
            `outflow ${b.outflow} > requested ${b.requested}`, "error", "check the buffer settle logic");
        }
      }
    }
  }

  /* ---- Time Validation (line level): the grid respects the calendar day ---- */
  {
    const total = ids.reduce((sum, id) => sum + minutesOf(id), 0);
    for (const id of ids) {
      const p = fullReport[id];
      const end = p.End;
      // the end may be the first instant of the next day: 00:00, or 01:00 when the clock jumps over midnight (daylight saving)
      const endIsDayStart = end.getTime() === new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
      const crossesMidnight = endIsDayStart
        ? end.getTime() - p.start.getTime() > 25 * 60 * 60_000
        : end.toDateString() !== p.start.toDateString();
      if (crossesMidnight) {
        push("Time Validation", "Line", id,
          "a report crosses midnight",
          "no period spans two calendar days; the last period of a day ends at 00:00",
          `${p.start.toLocaleString("en-GB")} -> ${end.toLocaleString("en-GB")}`, "error",
          "cut the period grid at midnight");
      }
    }
    // only meaningful when the run covers whole days
    if (Math.abs(total / 1440 - Math.round(total / 1440)) < 1e-9 && Math.round(total / 1440) >= 1) {
      const perDay = new Map<string, number>();
      for (const id of ids) {
        const key = fullReport[id].start.toDateString();
        perDay.set(key, (perDay.get(key) ?? 0) + minutesOf(id));
      }
      // a run need not start at midnight: only days fully covered by the run are checked
      const runStart = fullReport[ids[0]].start.getTime();
      const runEnd = fullReport[ids[ids.length - 1]].End.getTime();
      for (const [day, mins] of perDay) {
        const dayStart = new Date(day).getTime();
        const dd = new Date(dayStart);
        const nextDayStart = new Date(dd.getFullYear(), dd.getMonth(), dd.getDate() + 1).getTime();
        if (dayStart < runStart || nextDayStart > runEnd) continue; // partial day at the edge
        const dayMinutes = (nextDayStart - dayStart) / 60_000; // 1440, or 1380 / 1500 on a daylight-saving day
        if (Math.abs(mins - dayMinutes) > 0.5) {
          push("Time Validation", "Line", "-",
            "a calendar day does not add up to exactly 24 hours",
            "the periods of every day sum to the length of that calendar day (1440 minutes, 1380 / 1500 on a daylight-saving day)",
            `${day}: ${mins} minutes`, "error",
            "check the period grid around midnight");
        }
      }
    }
  }

  /* ---- Flow Validation: nothing appears or disappears between two neighbours ---- */
  for (let k = 0; k < productionFlow.length - 1; k++) {
    const up = productionFlow[k];
    const down = productionFlow[k + 1];
    if (!machineNames.has(up) || !machineNames.has(down)) continue;
    const ratio = options.flow?.unitRatio?.[`${up} -> ${down}`] ?? 1;
    const check = VerifyLineBalance(fullReport, up, down, { tolerance: Math.max(1.5, 0.01 * ratioTolerance(fullReport, up)), unitRatio: ratio });
    for (const err of check.errors) {
      push("Flow Validation", `${up} -> ${down}`, "-", "product appeared or disappeared between two stages",
        "upstream = (downstream + scrap) / unit ratio + buffer change", err, "error",
        "check the production equations of both machines");
    }
  }

  return issues;
}

/* the largest recorded production of a machine, for proportional tolerances */
function ratioTolerance(fullReport: FullReport, machine: string): number {
  let max = 0;
  for (const key of Object.keys(fullReport)) {
    const v = Number(fullReport[Number(key)].Data[machine]?.Data?.["Total Production"] ?? 0);
    if (v > max) max = v;
  }
  return max;
}
