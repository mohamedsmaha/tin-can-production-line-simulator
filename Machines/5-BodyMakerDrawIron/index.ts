import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_BodyMaker_Breakdowns,
  Create_BodyMaker_Failures,
  Create_BodyMaker_OperatingModes,
  Create_BodyMakerCorrective_Maintenances,
  Create_BodyMakerPreventive_Maintenances,
  createBodyMakerSet,
  REPORT_ORDER,
  BodyMaker_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "CupTransferConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const BodyMakerMachine: Machine<MeasurementsName> = {
  name: "BodyMakerData",
  measurements: BodyMaker_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_BodyMaker_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createBodyMakerSet(durationMinutes),
  CreateFailures: (scenarios) => Create_BodyMaker_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_BodyMaker_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_BodyMakerCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_BodyMakerPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-10", // ON
};
