import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_InternalSprayConveyor_Breakdowns,
  Create_InternalSprayConveyor_Failures,
  Create_InternalSprayConveyor_OperatingModes,
  Create_InternalSprayConveyorCorrective_Maintenances,
  Create_InternalSprayConveyorPreventive_Maintenances,
  createInternalSprayConveyorSet,
  REPORT_ORDER,
  InternalSprayConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "PinOvenDischargeConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const InternalSprayConveyorMachine: Machine<MeasurementsName> = {
  name: "InternalSprayConveyorData",
  measurements: InternalSprayConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_InternalSprayConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createInternalSprayConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_InternalSprayConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_InternalSprayConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_InternalSprayConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_InternalSprayConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-36", // ON
};
