import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_AccumulationConveyor_Breakdowns,
  Create_AccumulationConveyor_Failures,
  Create_AccumulationConveyor_OperatingModes,
  Create_AccumulationConveyorCorrective_Maintenances,
  Create_AccumulationConveyorPreventive_Maintenances,
  createAccumulationConveyorSet,
  REPORT_ORDER,
  AccumulationConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "InspectionTransferConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const AccumulationConveyorMachine: Machine<MeasurementsName> = {
  name: "AccumulationConveyorData",
  measurements: AccumulationConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_AccumulationConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createAccumulationConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_AccumulationConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_AccumulationConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_AccumulationConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_AccumulationConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-56", // ON
};
