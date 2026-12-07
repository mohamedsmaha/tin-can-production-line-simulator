import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_OvenInternalConveyor_Breakdowns,
  Create_OvenInternalConveyor_Failures,
  Create_OvenInternalConveyor_OperatingModes,
  Create_OvenInternalConveyorCorrective_Maintenances,
  Create_OvenInternalConveyorPreventive_Maintenances,
  createOvenInternalConveyorSet,
  REPORT_ORDER,
  OvenInternalConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "InternalLacqueringData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const OvenInternalConveyorMachine: Machine<MeasurementsName> = {
  name: "OvenInternalConveyorData",
  measurements: OvenInternalConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_OvenInternalConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createOvenInternalConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_OvenInternalConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_OvenInternalConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_OvenInternalConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_OvenInternalConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-44", // ON
};
