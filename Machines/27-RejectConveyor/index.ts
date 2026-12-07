import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_RejectConveyor_Breakdowns,
  Create_RejectConveyor_Failures,
  Create_RejectConveyor_OperatingModes,
  Create_RejectConveyorCorrective_Maintenances,
  Create_RejectConveyorPreventive_Maintenances,
  createRejectConveyorSet,
  REPORT_ORDER,
  RejectConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "CanInspectionData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const RejectConveyorMachine: Machine<MeasurementsName> = {
  name: "RejectConveyorData",
  measurements: RejectConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_RejectConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createRejectConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_RejectConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_RejectConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_RejectConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_RejectConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-54", // ON
};
