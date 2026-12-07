import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_PinOven_Breakdowns,
  Create_PinOven_Failures,
  Create_PinOven_OperatingModes,
  Create_PinOvenCorrective_Maintenances,
  Create_PinOvenPreventive_Maintenances,
  createPinOvenSet,
  REPORT_ORDER,
  PinOven_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "CoatingTransferConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const PinOvenMachine: Machine<MeasurementsName> = {
  name: "PinOvenData",
  measurements: PinOven_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_PinOven_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createPinOvenSet(durationMinutes),
  CreateFailures: (scenarios) => Create_PinOven_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_PinOven_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_PinOvenCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_PinOvenPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-32", // ON
};
