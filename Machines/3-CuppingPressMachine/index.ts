import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_CuppingPress_Breakdowns,
  Create_CuppingPress_Failures,
  Create_CuppingPress_OperatingModes,
  Create_CuppingPressCorrective_Maintenances,
  Create_CuppingPressPreventive_Maintenances,
  createCuppingPressSet,
  REPORT_ORDER,
  CuppingPress_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "SheetTransferConveyorData" machine
 * (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list
 * (order: SheetFeedingData -> SheetTransferConveyorData -> CuppingPressData).
 */
export const CuppingPressMachine: Machine<MeasurementsName> = {
  name: "CuppingPressData",
  measurements: CuppingPress_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_CuppingPress_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createCuppingPressSet(durationMinutes),
  CreateFailures: (scenarios) => Create_CuppingPress_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_CuppingPress_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_CuppingPressCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_CuppingPressPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-6", // ON
};
