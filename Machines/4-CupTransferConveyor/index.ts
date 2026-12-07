import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_CupTransferConveyor_Breakdowns,
  Create_CupTransferConveyor_Failures,
  Create_CupTransferConveyor_OperatingModes,
  Create_CupTransferConveyorCorrective_Maintenances,
  Create_CupTransferConveyorPreventive_Maintenances,
  createCupTransferConveyorSet,
  REPORT_ORDER,
  CupTransferConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "CuppingPressData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const CupTransferConveyorMachine: Machine<MeasurementsName> = {
  name: "CupTransferConveyorData",
  measurements: CupTransferConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_CupTransferConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createCupTransferConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_CupTransferConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_CupTransferConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_CupTransferConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_CupTransferConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-8", // ON
};
