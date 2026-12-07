import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_InternalLacquering_Breakdowns,
  Create_InternalLacquering_Failures,
  Create_InternalLacquering_OperatingModes,
  Create_InternalLacqueringCorrective_Maintenances,
  Create_InternalLacqueringPreventive_Maintenances,
  createInternalLacqueringSet,
  REPORT_ORDER,
  InternalLacquering_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "InternalSprayConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const InternalLacqueringMachine: Machine<MeasurementsName> = {
  name: "InternalLacqueringData",
  measurements: InternalLacquering_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_InternalLacquering_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createInternalLacqueringSet(durationMinutes),
  CreateFailures: (scenarios) => Create_InternalLacquering_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_InternalLacquering_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_InternalLacqueringCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_InternalLacqueringPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-38", // ON
};
