import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_CoatingTransferConveyor_Breakdowns,
  Create_CoatingTransferConveyor_Failures,
  Create_CoatingTransferConveyor_OperatingModes,
  Create_CoatingTransferConveyorCorrective_Maintenances,
  Create_CoatingTransferConveyorPreventive_Maintenances,
  createCoatingTransferConveyorSet,
  REPORT_ORDER,
  CoatingTransferConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "ExternalCoatingData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const CoatingTransferConveyorMachine: Machine<MeasurementsName> = {
  name: "CoatingTransferConveyorData",
  measurements: CoatingTransferConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_CoatingTransferConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createCoatingTransferConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_CoatingTransferConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_CoatingTransferConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_CoatingTransferConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_CoatingTransferConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-30", // ON
};
