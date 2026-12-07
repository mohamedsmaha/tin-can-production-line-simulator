import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_ScrapConveyor_Breakdowns,
  Create_ScrapConveyor_Failures,
  Create_ScrapConveyor_OperatingModes,
  Create_ScrapConveyorCorrective_Maintenances,
  Create_ScrapConveyorPreventive_Maintenances,
  createScrapConveyorSet,
  REPORT_ORDER,
  ScrapConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "TrimmingData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const ScrapConveyorMachine: Machine<MeasurementsName> = {
  name: "ScrapConveyorData",
  measurements: ScrapConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_ScrapConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createScrapConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_ScrapConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_ScrapConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_ScrapConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_ScrapConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-18", // ON
};
