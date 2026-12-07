import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_PrintingTransferConveyor_Breakdowns,
  Create_PrintingTransferConveyor_Failures,
  Create_PrintingTransferConveyor_OperatingModes,
  Create_PrintingTransferConveyorCorrective_Maintenances,
  Create_PrintingTransferConveyorPreventive_Maintenances,
  createPrintingTransferConveyorSet,
  REPORT_ORDER,
  PrintingTransferConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "PrintingData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const PrintingTransferConveyorMachine: Machine<MeasurementsName> = {
  name: "PrintingTransferConveyorData",
  measurements: PrintingTransferConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_PrintingTransferConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createPrintingTransferConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_PrintingTransferConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_PrintingTransferConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_PrintingTransferConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_PrintingTransferConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-26", // ON
};
