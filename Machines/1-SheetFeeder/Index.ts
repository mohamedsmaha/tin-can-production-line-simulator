import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_SheetFeeder_Breakdowns,
  Create_SheetFeeder_Failures,
  Create_SheetFeeder_OperatingModes,
  Create_SheetFeederCorrective_Maintenances,
  Create_SheetFeederPreventive_Maintenances,
  createSheetFeederSet,
  REPORT_ORDER,
  SheetFeeder_Measurements,
} from "./Scenarios.ts";

/* Everything the generic engine needs to know about this machine */
export const SheetFeedingMachine: Machine<MeasurementsName> = {
  name: "SheetFeedingData",
  measurements: SheetFeeder_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_SheetFeeder_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createSheetFeederSet(durationMinutes),
  CreateFailures: (scenarios) => Create_SheetFeeder_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_SheetFeeder_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_SheetFeederCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_SheetFeederPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-2",
};
