import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_CanWasher_Breakdowns,
  Create_CanWasher_Failures,
  Create_CanWasher_OperatingModes,
  Create_CanWasherCorrective_Maintenances,
  Create_CanWasherPreventive_Maintenances,
  createCanWasherSet,
  REPORT_ORDER,
  CanWasher_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "TrimmedCanConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const CanWasherMachine: Machine<MeasurementsName> = {
  name: "CanWasherData",
  measurements: CanWasher_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_CanWasher_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createCanWasherSet(durationMinutes),
  CreateFailures: (scenarios) => Create_CanWasher_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_CanWasher_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_CanWasherCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_CanWasherPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-20", // ON
};
