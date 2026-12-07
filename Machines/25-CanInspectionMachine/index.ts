import type { Machine } from "../../Core/Types.ts";
import type { MeasurementsName } from "./Names.ts";
import {
  Create_CanInspection_Breakdowns,
  Create_CanInspection_Failures,
  Create_CanInspection_OperatingModes,
  Create_CanInspectionCorrective_Maintenances,
  Create_CanInspectionPreventive_Maintenances,
  createCanInspectionSet,
  REPORT_ORDER,
  CanInspection_Measurements,
} from "./Scenarios.ts";

/*
 * Everything the generic engine needs to know about this machine.
 *
 * DEPENDENCY: this machine reads values of the "NeckerDischargeConveyorData" machine (see PREVIOUS_MACHINE in Scenarios.ts), so it MUST come AFTER it in the machines list.
 */
export const CanInspectionMachine: Machine<MeasurementsName> = {
  name: "CanInspectionData",
  measurements: CanInspection_Measurements,
  reportOrder: REPORT_ORDER,

  CreateOperatingModes: (scenarios) => Create_CanInspection_OperatingModes(scenarios),
  CreateScenarios: (durationMinutes) => createCanInspectionSet(durationMinutes),
  CreateFailures: (scenarios) => Create_CanInspection_Failures(scenarios),
  CreateBreakdowns: (scenarios) => Create_CanInspection_Breakdowns(scenarios),
  CreateCorrectiveMaintenances: (scenarios) => Create_CanInspectionCorrective_Maintenances(scenarios),
  CreatePreventiveMaintenances: (scenarios) => Create_CanInspectionPreventive_Maintenances(scenarios),

  InitialLevel: "OPM-50", // ON
};
