import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_NeckerDischargeConveyor_Breakdowns,
  Create_NeckerDischargeConveyor_Failures,
  Create_NeckerDischargeConveyor_OperatingModes,
  Create_NeckerDischargeConveyorCorrective_Maintenances,
  Create_NeckerDischargeConveyorPreventive_Maintenances,
  createNeckerDischargeConveyorSet,
  REPORT_ORDER,
  NeckerDischargeConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "NeckerFlangerData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const NeckerDischargeConveyorMachine: Machine<MeasurementsName> = {
  name: "NeckerDischargeConveyorData",
  measurements: NeckerDischargeConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_NeckerDischargeConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createNeckerDischargeConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_NeckerDischargeConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_NeckerDischargeConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_NeckerDischargeConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_NeckerDischargeConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-48", // ON
};
