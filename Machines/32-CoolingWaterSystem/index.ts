import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_CoolingWater_Breakdowns,
  Create_CoolingWater_Failures,
  Create_CoolingWater_OperatingModes,
  Create_CoolingWaterCorrective_Maintenances,
  Create_CoolingWaterPreventive_Maintenances,
  createCoolingWaterSet,
  REPORT_ORDER,
  CoolingWater_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: reads the Active Power of the compressor, body maker, decorator and necker, so it MUST come AFTER all of them.
 */
export const CoolingWaterMachine: Machine<MeasurementsName> = {
  name: "CoolingWaterData",
  measurements: CoolingWater_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_CoolingWater_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createCoolingWaterSet(durationMinutes),
  CreateFailures: (scenarios) => Create_CoolingWater_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_CoolingWater_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_CoolingWaterCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_CoolingWaterPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-64", // ON
};
