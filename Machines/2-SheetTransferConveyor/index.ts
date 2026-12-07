import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_SheetTransferConveyor_Breakdowns,
  Create_SheetTransferConveyor_Failures,
  Create_SheetTransferConveyor_OperatingModes,
  Create_SheetTransferConveyorCorrective_Maintenances,
  Create_SheetTransferConveyorPreventive_Maintenances,
  createSheetTransferConveyorSet,
  REPORT_ORDER,
  SheetTransferConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "SheetFeedingData" machine
 * (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const SheetTransferConveyorMachine: Machine<MeasurementsName> = {
  name: "SheetTransferConveyorData",
  measurements: SheetTransferConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_SheetTransferConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createSheetTransferConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_SheetTransferConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_SheetTransferConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_SheetTransferConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_SheetTransferConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-4", // ON
};
