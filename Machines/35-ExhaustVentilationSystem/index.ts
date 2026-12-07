import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_ExhaustVentilation_Breakdowns,
  Create_ExhaustVentilation_Failures,
  Create_ExhaustVentilation_OperatingModes,
  Create_ExhaustVentilationCorrective_Maintenances,
  Create_ExhaustVentilationPreventive_Maintenances,
  createExhaustVentilationSet,
  REPORT_ORDER,
  ExhaustVentilation_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: reads the gas of the two ovens and the lacquer of the two coating machines, so it MUST come AFTER all four.
 */
export const ExhaustVentilationMachine: Machine<MeasurementsName> = {
  name: "ExhaustVentilationData",
  measurements: ExhaustVentilation_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_ExhaustVentilation_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createExhaustVentilationSet(durationMinutes),
  CreateFailures: (scenarios) => Create_ExhaustVentilation_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_ExhaustVentilation_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_ExhaustVentilationCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_ExhaustVentilationPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-70", // ON
};
