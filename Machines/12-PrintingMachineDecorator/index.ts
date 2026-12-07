import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_Printing_Breakdowns,
  Create_Printing_Failures,
  Create_Printing_OperatingModes,
  Create_PrintingCorrective_Maintenances,
  Create_PrintingPreventive_Maintenances,
  createPrintingSet,
  REPORT_ORDER,
  Printing_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "WasherDischargeConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const PrintingMachine: Machine<MeasurementsName> = {
  name: "PrintingData",
  measurements: Printing_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_Printing_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createPrintingSet(durationMinutes),
  CreateFailures: (scenarios) => Create_Printing_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_Printing_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_PrintingCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_PrintingPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-24", // ON
};
