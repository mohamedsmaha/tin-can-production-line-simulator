import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_Trimming_Breakdowns,
  Create_Trimming_Failures,
  Create_Trimming_OperatingModes,
  Create_TrimmingCorrective_Maintenances,
  Create_TrimmingPreventive_Maintenances,
  createTrimmingSet,
  REPORT_ORDER,
  Trimming_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "BodyTransferConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const TrimmingMachine: Machine<MeasurementsName> = {
  name: "TrimmingData",
  measurements: Trimming_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_Trimming_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createTrimmingSet(durationMinutes),
  CreateFailures: (scenarios) => Create_Trimming_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_Trimming_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_TrimmingCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_TrimmingPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-14", // ON
};
