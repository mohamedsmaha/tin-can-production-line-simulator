import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_Palletizer_Breakdowns,
  Create_Palletizer_Failures,
  Create_Palletizer_OperatingModes,
  Create_PalletizerCorrective_Maintenances,
  Create_PalletizerPreventive_Maintenances,
  createPalletizerSet,
  REPORT_ORDER,
  Palletizer_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "AccumulationConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const PalletizerMachine: Machine<MeasurementsName> = {
  name: "PalletizerData",
  measurements: Palletizer_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_Palletizer_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createPalletizerSet(durationMinutes),
  CreateFailures: (scenarios) => Create_Palletizer_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_Palletizer_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_PalletizerCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_PalletizerPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-58", // ON
};
