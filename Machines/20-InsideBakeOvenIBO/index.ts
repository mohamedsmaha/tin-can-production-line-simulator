import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_InsideBakeOven_Breakdowns,
  Create_InsideBakeOven_Failures,
  Create_InsideBakeOven_OperatingModes,
  Create_InsideBakeOvenCorrective_Maintenances,
  Create_InsideBakeOvenPreventive_Maintenances,
  createInsideBakeOvenSet,
  REPORT_ORDER,
  InsideBakeOven_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "InternalLacqueringData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const InsideBakeOvenMachine: Machine<MeasurementsName> = {
  name: "InsideBakeOvenData",
  measurements: InsideBakeOven_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_InsideBakeOven_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createInsideBakeOvenSet(durationMinutes),
  CreateFailures: (scenarios) => Create_InsideBakeOven_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_InsideBakeOven_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_InsideBakeOvenCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_InsideBakeOvenPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-40", // ON
};
