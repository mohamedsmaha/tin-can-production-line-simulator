import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_AirDryerFilters_Breakdowns,
  Create_AirDryerFilters_Failures,
  Create_AirDryerFilters_OperatingModes,
  Create_AirDryerFiltersCorrective_Maintenances,
  Create_AirDryerFiltersPreventive_Maintenances,
  createAirDryerFiltersSet,
  REPORT_ORDER,
  AirDryerFilters_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: reads the Air Flow Rate, Pressure and Operating Time of AirCompressorData, so it MUST come AFTER it.
 */
export const AirDryerFiltersMachine: Machine<MeasurementsName> = {
  name: "AirDryerFiltersData",
  measurements: AirDryerFilters_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_AirDryerFilters_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createAirDryerFiltersSet(durationMinutes),
  CreateFailures: (scenarios) => Create_AirDryerFilters_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_AirDryerFilters_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_AirDryerFiltersCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_AirDryerFiltersPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-62", // ON
};
