/* Machine-independent data: the KPI catalogue, how each KPI is calculated, and which machines it applies to.
   Written to the Excel tables KPI, KPI_Parts and KPI_Parameters on the sheet DataBase-KPI: every KPI of the
   catalogue is a row of KPI, and its group says which side it belongs to. The parameters are the ids of Machines/Specifications.ts (MS-x), most specific first: a part is
   linked to the row of the first specification the machine actually measures, and a part with no measurement at
   all is written with an empty Machine Operational ID, so the gap is visible in the table instead of being
   invented here. */

export type KpiRole = "Numerator" | "Denominator" | "Factor" | "Base";

/** which machines a KPI is calculated on:
 *  all       every machine of the line (time and maintenance KPIs: every machine has Operating Time)
 *  rated     the machines that have a rated speed (Actual Production Speed, MS-15) - production KPIs need it
 *  quality   the process machines that measure Rejected Production (MS-3) - not the conveyors that only count
 *  scrap     the process machines that measure Scrap Quantity (MS-10) */
export type KpiApplies = "all" | "rated" | "quality" | "scrap";

/** the side a KPI belongs to, written to the Group column of the KPI table: "KPI" (the calculated production and
 *  quality KPIs, the only ones with parts in KPI_Parts / KPI_Parameters) or "Logic" (the KPIs of the logic side -
 *  uptime, downtime, maintenance, availability, OEE - which sit in the same table and carry no parts) */
export type KpiGroup = "KPI" | "Logic";

/** the specifications that can carry a part, in order of preference: the Machine Operational ID of the part is
 *  the Machine_Operational_IO row of the first one the machine measures. Empty when no measurement exists yet.
 *  onlyWhereMeasured: the part gets a KPI_Parameters row only on the machines that measure it, instead of a row on
 *  every machine with an empty Machine Operational ID. Every part is written that way, so KPI_Parameters holds no
 *  empty cell (user, 5:22am, 5:29am and 5:32am). */
export type KpiPartDefinition = { name: string; role: KpiRole; sequence: number; specIds: string[]; onlyWhereMeasured?: boolean };
export type KpiDefinition = {
  id: string;
  name: string;
  category: "Production" | "Maintenance" | "Quality";
  unit: string;
  formula: string;
  description: string;
  aggregation: "Sum" | "Average" | "Ratio" | "Count";
  applies: KpiApplies;
  group: KpiGroup;
  parts: KpiPartDefinition[];
};

export const KPIS: KpiDefinition[] = [
  // Uptime is a logic KPI, not one of the calculated ones (user, 6:34am: "حطيت ال uptime فى ال logic")
  { id: "KPI001", name: "Uptime", category: "Production", unit: "Hour", aggregation: "Sum", applies: "all", group: "Logic",
    formula: "Uptime = Sum of Operating Time",
    description: "Total time the machine was running during the period.",
    parts: [{ name: "Operating Time", role: "Base", sequence: 1, specIds: ["MS-16"] }] },

  { id: "KPI002", name: "Downtime", category: "Production", unit: "Hour", aggregation: "Sum", applies: "all", group: "Logic",
    formula: "Downtime = Sum of Downtime",
    description: "Total time the machine was not producing inside the planned production time.",
    parts: [{ name: "Downtime", role: "Base", sequence: 1, specIds: ["MS-27"] }] },

  { id: "KPI003", name: "Equipment Availability", category: "Maintenance", unit: "%", aggregation: "Ratio", applies: "all", group: "Logic",
    formula: "MTBF / (MTBF + MTTR) x 100",
    description: "Share of the time the machine stays available between failures.",
    parts: [
      { name: "MTBF", role: "Numerator", sequence: 1, specIds: ["MS-51"] },
      { name: "MTTR", role: "Denominator", sequence: 2, specIds: ["MS-52"] },
    ] },

  { id: "KPI004", name: "MTTR", category: "Maintenance", unit: "Hour", aggregation: "Average", applies: "all", group: "Logic",
    formula: "MTTR = Corrective Maintenance Hours / Number of Breakdowns",
    description: "Average time needed to repair one breakdown.",
    parts: [
      { name: "Corrective Maintenance Hours", role: "Numerator", sequence: 1, specIds: ["MS-55"] },
      { name: "Number of Breakdowns", role: "Denominator", sequence: 2, specIds: ["MS-50"] },
    ] },

  { id: "KPI005", name: "MTBF", category: "Maintenance", unit: "Hour", aggregation: "Average", applies: "all", group: "Logic",
    formula: "MTBF = Operating Time / Number of Breakdowns",
    description: "Average operating time between two breakdowns.",
    parts: [
      { name: "Operating Time", role: "Numerator", sequence: 1, specIds: ["MS-16"] },
      { name: "Number of Breakdowns", role: "Denominator", sequence: 2, specIds: ["MS-50"] },
    ] },

  { id: "KPI006", name: "MTTF", category: "Maintenance", unit: "Hour", aggregation: "Average", applies: "all", group: "Logic",
    formula: "MTTF = Operating Time / Number of Failures",
    description: "Average operating time until a failure occurs, degradations included.",
    parts: [
      { name: "Operating Time", role: "Numerator", sequence: 1, specIds: ["MS-16"] },
      { name: "Number of Failures", role: "Denominator", sequence: 2, specIds: [] },
    ] },

  { id: "KPI007", name: "Breakdown Frequency", category: "Maintenance", unit: "Count", aggregation: "Count", applies: "all", group: "Logic",
    formula: "Breakdown Frequency = Number of Breakdowns / Operating Time",
    description: "Breakdowns per operating hour.",
    parts: [
      { name: "Number of Breakdowns", role: "Numerator", sequence: 1, specIds: ["MS-50"] },
      { name: "Operating Time", role: "Denominator", sequence: 2, specIds: ["MS-16"] },
    ] },

  { id: "KPI008", name: "Mean Response Time", category: "Maintenance", unit: "Hour", aggregation: "Average", applies: "all", group: "Logic",
    formula: "Mean Response Time = Sum of Response Time / Number of Breakdowns",
    description: "Average time from the failure to the start of maintenance.",
    parts: [
      { name: "Response Time", role: "Numerator", sequence: 1, specIds: [] },
      { name: "Number of Breakdowns", role: "Denominator", sequence: 2, specIds: ["MS-50"] },
    ] },

  { id: "KPI009", name: "Preventive Maintenance Compliance", category: "Maintenance", unit: "%", aggregation: "Ratio", applies: "all", group: "Logic",
    formula: "PM Compliance = Preventive Maintenance Hours / Scheduled Preventive Maintenance Hours x 100",
    description: "Share of the scheduled preventive maintenance that was actually done.",
    parts: [
      { name: "Preventive Maintenance Hours", role: "Numerator", sequence: 1, specIds: ["MS-54"] },
      { name: "Scheduled Preventive Maintenance Hours", role: "Denominator", sequence: 2, specIds: [] },
    ] },

  { id: "KPI010", name: "Planned vs Unplanned Maintenance Ratio", category: "Maintenance", unit: "%", aggregation: "Ratio", applies: "all", group: "Logic",
    formula: "Planned vs Unplanned = Preventive Maintenance Hours / Corrective Maintenance Hours x 100",
    description: "Planned maintenance hours against unplanned repair hours.",
    parts: [
      { name: "Preventive Maintenance Hours", role: "Numerator", sequence: 1, specIds: ["MS-54"] },
      { name: "Corrective Maintenance Hours", role: "Denominator", sequence: 2, specIds: ["MS-55"] },
    ] },

  { id: "KPI011", name: "Maintenance Backlog", category: "Maintenance", unit: "Hour", aggregation: "Sum", applies: "all", group: "Logic",
    formula: "Maintenance Backlog = Sum of Open Maintenance Hours",
    description: "Maintenance work still open at the end of the period.",
    parts: [{ name: "Open Maintenance Hours", role: "Base", sequence: 1, specIds: ["MS-58"] }] },

  { id: "KPI012", name: "OEE", category: "Production", unit: "%", aggregation: "Ratio", applies: "quality", group: "Logic",
    formula: "OEE = Availability x Performance Efficiency x Quality Rate / 10000",
    description: "Overall equipment effectiveness of the machine.",
    parts: [
      { name: "Availability", role: "Factor", sequence: 1, specIds: ["MS-31"] },
      { name: "Performance Efficiency", role: "Factor", sequence: 2, specIds: ["MS-19"] },
      { name: "Quality Rate", role: "Factor", sequence: 3, specIds: [] },
    ] },

  { id: "KPI013", name: "Availability", category: "Production", unit: "%", aggregation: "Ratio", applies: "all", group: "Logic",
    formula: "Availability = Available Time / Planned Production Time x 100",
    description: "Share of the planned production time the machine was available.",
    parts: [
      { name: "Available Time", role: "Numerator", sequence: 1, specIds: ["MS-26"] },
      { name: "Planned Production Time", role: "Denominator", sequence: 2, specIds: ["MS-25"] },
    ] },

  { id: "KPI014", name: "Performance Efficiency", category: "Production", unit: "%", aggregation: "Ratio", applies: "all", group: "KPI",
    formula: "Performance Efficiency = Actual Production Speed / Rated Production Speed x 100",
    description: "Speed reached against the rated speed of the machine.",
    parts: [
      { name: "Actual Production Speed", role: "Numerator", sequence: 1, specIds: ["MS-15", "MS-66"], onlyWhereMeasured: true }, // a conveyor measures its Conveyor Speed instead of MS-15
      // the rated speed is the Normal value of the same Actual Production Speed row (MS-15); a conveyor has no
      // MS-15, so its Rated Speed is its Conveyor Speed row (MS-66)
      { name: "Rated Production Speed", role: "Denominator", sequence: 2, specIds: ["MS-15", "MS-66"], onlyWhereMeasured: true },
    ] },

  { id: "KPI015", name: "Quality Rate", category: "Production", unit: "%", aggregation: "Ratio", applies: "all", group: "KPI",
    formula: "Quality Rate = (Total Production - Rejected Production) / Total Production x 100",
    description: "Share of the produced units that are good: the total production minus the rejected production.",
    parts: [
      { name: "Rejected Production", role: "Numerator", sequence: 1, specIds: ["MS-3"], onlyWhereMeasured: true },
      { name: "Total Production", role: "Denominator", sequence: 2, specIds: ["MS-1"], onlyWhereMeasured: true },
    ] },

  { id: "KPI016", name: "Production Achievement", category: "Production", unit: "%", aggregation: "Ratio", applies: "all", group: "KPI",
    formula: "Production Achievement = Total Production / Production Target x 100",
    description: "Output reached against the production target.",
    // the Production Target (MS-5) is no longer a part: it is not measured on the machine, so the KPI is calculated
    // from its own figures outside this table (user, 5:22am)
    parts: [
      { name: "Total Production", role: "Numerator", sequence: 1, specIds: ["MS-1"], onlyWhereMeasured: true },
    ] },

  { id: "KPI017", name: "Rejection Rate", category: "Quality", unit: "%", aggregation: "Ratio", applies: "all", group: "KPI",
    formula: "Rejection Rate = Rejected Production / Total Production x 100",
    description: "Share of the produced units that were rejected.",
    parts: [
      { name: "Rejected Production", role: "Numerator", sequence: 1, specIds: ["MS-3"], onlyWhereMeasured: true },
      { name: "Total Production", role: "Denominator", sequence: 2, specIds: ["MS-1"], onlyWhereMeasured: true },
    ] },

  { id: "KPI018", name: "Scrap Rate", category: "Quality", unit: "%", aggregation: "Ratio", applies: "all", group: "KPI",
    formula: "Scrap Rate = Scrap Quantity / Raw Material Consumption x 100",
    description: "Share of the material lost as scrap.",
    parts: [
      // these two get a row only where the machine measures them, with no empty row (user, 5:22am)
      { name: "Scrap Quantity", role: "Numerator", sequence: 1, specIds: ["MS-10"], onlyWhereMeasured: true },
      { name: "Raw Material Consumption", role: "Denominator", sequence: 2, specIds: ["MS-8"], onlyWhereMeasured: true },
    ] },

  { id: "KPI019", name: "Production Loss Due to Breakdowns", category: "Production", unit: "Can", aggregation: "Sum", applies: "all", group: "KPI",
    formula: "Production Loss = Breakdown Time x Rated Production Speed",
    description: "Units that were not produced because of breakdown time.",
    // Breakdown Time (MS-28) is no longer a part: it is not measured on the machine, so the KPI is calculated from
    // its own figures outside this table (user, 5:22am)
    parts: [
      { name: "Rated Production Speed", role: "Factor", sequence: 1, specIds: ["MS-15", "MS-66"], onlyWhereMeasured: true }, // as KPI014: MS-15, or MS-66 on a conveyor
    ] },
];

/** the part id of a KPI part: KPI005-P1, KPI005-P2 ... */
export const partId = (kpiId: string, sequence: number) => `${kpiId}-P${sequence}`;
