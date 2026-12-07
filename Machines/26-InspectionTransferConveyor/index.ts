import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_InspectionTransferConveyor_Breakdowns,
  Create_InspectionTransferConveyor_Failures,
  Create_InspectionTransferConveyor_OperatingModes,
  Create_InspectionTransferConveyorCorrective_Maintenances,
  Create_InspectionTransferConveyorPreventive_Maintenances,
  createInspectionTransferConveyorSet,
  REPORT_ORDER,
  InspectionTransferConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "CanInspectionData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const InspectionTransferConveyorMachine: Machine<MeasurementsName> = {
  name: "InspectionTransferConveyorData",
  measurements: InspectionTransferConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_InspectionTransferConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createInspectionTransferConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_InspectionTransferConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_InspectionTransferConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_InspectionTransferConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_InspectionTransferConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-52", // ON
};
