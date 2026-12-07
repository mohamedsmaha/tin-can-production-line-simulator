import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_BodyTransferConveyor_Breakdowns,
  Create_BodyTransferConveyor_Failures,
  Create_BodyTransferConveyor_OperatingModes,
  Create_BodyTransferConveyorCorrective_Maintenances,
  Create_BodyTransferConveyorPreventive_Maintenances,
  createBodyTransferConveyorSet,
  REPORT_ORDER,
  BodyTransferConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "BodyMakerData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const BodyTransferConveyorMachine: Machine<MeasurementsName> = {
  name: "BodyTransferConveyorData",
  measurements: BodyTransferConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_BodyTransferConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createBodyTransferConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_BodyTransferConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_BodyTransferConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_BodyTransferConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_BodyTransferConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-12", // ON
};
