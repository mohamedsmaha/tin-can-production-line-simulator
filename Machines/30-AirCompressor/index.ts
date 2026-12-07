import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_AirCompressor_Breakdowns,
  Create_AirCompressor_Failures,
  Create_AirCompressor_OperatingModes,
  Create_AirCompressorCorrective_Maintenances,
  Create_AirCompressorPreventive_Maintenances,
  createAirCompressorSet,
  REPORT_ORDER,
  AirCompressor_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: reads the Compressed Air Consumption of the machines that use compressed air (see the `air` list in Scenarios.ts), so it MUST come AFTER all of them in the machines list.
 */
export const AirCompressorMachine: Machine<MeasurementsName> = {
  name: "AirCompressorData",
  measurements: AirCompressor_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_AirCompressor_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createAirCompressorSet(durationMinutes),
  CreateFailures: (scenarios) => Create_AirCompressor_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_AirCompressor_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_AirCompressorCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_AirCompressorPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-60", // ON
};
