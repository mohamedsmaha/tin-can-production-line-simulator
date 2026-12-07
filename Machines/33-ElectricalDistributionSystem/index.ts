import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_ElectricalDistribution_Breakdowns,
  Create_ElectricalDistribution_Failures,
  Create_ElectricalDistribution_OperatingModes,
  Create_ElectricalDistributionCorrective_Maintenances,
  Create_ElectricalDistributionPreventive_Maintenances,
  createElectricalDistributionSet,
  REPORT_ORDER,
  ElectricalDistribution_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: reads the Active Power and Power Factor of ALL the machines of the line (M-1 .. M-32), so it MUST come AFTER all of them.
 */
export const ElectricalDistributionMachine: Machine<MeasurementsName> = {
  name: "ElectricalDistributionData",
  measurements: ElectricalDistribution_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_ElectricalDistribution_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createElectricalDistributionSet(durationMinutes),
  CreateFailures: (scenarios) => Create_ElectricalDistribution_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_ElectricalDistribution_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_ElectricalDistributionCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_ElectricalDistributionPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-66", // ON
};
