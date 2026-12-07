import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_IBODischargeConveyor_Breakdowns,
  Create_IBODischargeConveyor_Failures,
  Create_IBODischargeConveyor_OperatingModes,
  Create_IBODischargeConveyorCorrective_Maintenances,
  Create_IBODischargeConveyorPreventive_Maintenances,
  createIBODischargeConveyorSet,
  REPORT_ORDER,
  IBODischargeConveyor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this conveyor reads values of the "InsideBakeOvenData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const IBODischargeConveyorMachine: Machine<MeasurementsName> = {
  name: "IBODischargeConveyorData",
  measurements: IBODischargeConveyor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_IBODischargeConveyor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createIBODischargeConveyorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_IBODischargeConveyor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_IBODischargeConveyor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_IBODischargeConveyorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_IBODischargeConveyorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-42", // ON
};
