import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_NeckerFlanger_Breakdowns,
  Create_NeckerFlanger_Failures,
  Create_NeckerFlanger_OperatingModes,
  Create_NeckerFlangerCorrective_Maintenances,
  Create_NeckerFlangerPreventive_Maintenances,
  createNeckerFlangerSet,
  REPORT_ORDER,
  NeckerFlanger_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "IBODischargeConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const NeckerFlangerMachine: Machine<MeasurementsName> = {
  name: "NeckerFlangerData",
  measurements: NeckerFlanger_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_NeckerFlanger_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createNeckerFlangerSet(durationMinutes),
  CreateFailures: (scenarios) => Create_NeckerFlanger_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_NeckerFlanger_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_NeckerFlangerCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_NeckerFlangerPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-46", // ON
};
