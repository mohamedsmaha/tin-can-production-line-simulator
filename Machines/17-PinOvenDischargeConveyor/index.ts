import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_PinOvenDischargeConveyor_Breakdowns,
  Create_PinOvenDischargeConveyor_Failures,
  Create_PinOvenDischargeConveyor_OperatingModes,
  Create_PinOvenDischargeConveyorCorrective_Maintenances,
  Create_PinOvenDischargeConveyorPreventive_Maintenances,
  createPinOvenDischargeConveyorSet,
  REPORT_ORDER,
  PinOvenDischargeConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "PinOvenData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const PinOvenDischargeConveyorMachine: Machine<MeasurementsName> = {
  name: "PinOvenDischargeConveyorData",
  measurements: PinOvenDischargeConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_PinOvenDischargeConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createPinOvenDischargeConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_PinOvenDischargeConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_PinOvenDischargeConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_PinOvenDischargeConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_PinOvenDischargeConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-34", // ON
};
