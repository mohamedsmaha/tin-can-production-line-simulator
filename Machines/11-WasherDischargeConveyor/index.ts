import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_WasherDischargeConveyor_Breakdowns,
  Create_WasherDischargeConveyor_Failures,
  Create_WasherDischargeConveyor_OperatingModes,
  Create_WasherDischargeConveyorCorrective_Maintenances,
  Create_WasherDischargeConveyorPreventive_Maintenances,
  createWasherDischargeConveyorSet,
  REPORT_ORDER,
  WasherDischargeConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "CanWasherData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const WasherDischargeConveyorMachine: Machine<MeasurementsName> = {
  name: "WasherDischargeConveyorData",
  measurements: WasherDischargeConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_WasherDischargeConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createWasherDischargeConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_WasherDischargeConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_WasherDischargeConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_WasherDischargeConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_WasherDischargeConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-22", // ON
};
