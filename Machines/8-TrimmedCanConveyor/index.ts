import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_TrimmedCanConveyor_Breakdowns,
  Create_TrimmedCanConveyor_Failures,
  Create_TrimmedCanConveyor_OperatingModes,
  Create_TrimmedCanConveyorCorrective_Maintenances,
  Create_TrimmedCanConveyorPreventive_Maintenances,
  createTrimmedCanConveyorSet,
  REPORT_ORDER,
  TrimmedCanConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "TrimmingData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const TrimmedCanConveyorMachine: Machine<MeasurementsName> = {
  name: "TrimmedCanConveyorData",
  measurements: TrimmedCanConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_TrimmedCanConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createTrimmedCanConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_TrimmedCanConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_TrimmedCanConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_TrimmedCanConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_TrimmedCanConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-16", // ON
};
