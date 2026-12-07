import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_ExternalCoating_Breakdowns,
  Create_ExternalCoating_Failures,
  Create_ExternalCoating_OperatingModes,
  Create_ExternalCoatingCorrective_Maintenances,
  Create_ExternalCoatingPreventive_Maintenances,
  createExternalCoatingSet,
  REPORT_ORDER,
  ExternalCoating_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "PrintingTransferConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const ExternalCoatingMachine: Machine<MeasurementsName> = {
  name: "ExternalCoatingData",
  measurements: ExternalCoating_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_ExternalCoating_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createExternalCoatingSet(durationMinutes),
  CreateFailures: (scenarios) => Create_ExternalCoating_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_ExternalCoating_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_ExternalCoatingCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_ExternalCoatingPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-28", // ON
};
