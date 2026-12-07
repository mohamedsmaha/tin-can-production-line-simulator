import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_GasSupply_Breakdowns,
  Create_GasSupply_Failures,
  Create_GasSupply_OperatingModes,
  Create_GasSupplyCorrective_Maintenances,
  Create_GasSupplyPreventive_Maintenances,
  createGasSupplySet,
  REPORT_ORDER,
  GasSupply_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: reads the Natural Gas Consumption of the pin oven and the inside bake oven, so it MUST come AFTER both.
 */
export const GasSupplyMachine: Machine<MeasurementsName> = {
  name: "GasSupplyData",
  measurements: GasSupply_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_GasSupply_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createGasSupplySet(durationMinutes),
  CreateFailures: (scenarios) => Create_GasSupply_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_GasSupply_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_GasSupplyCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_GasSupplyPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-68", // ON
};
