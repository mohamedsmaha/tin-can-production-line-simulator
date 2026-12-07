/* ================================================================== */
/* scenario_generator.ts - entry point (same API as before)           */
/*  settings.realism.enabled = true  -> scenario_generator_realistic  */
/*  otherwise                        -> scenario_generator_legacy     */
/* ================================================================== */
import type { AnyMachine } from "./Core/Types.ts";
import type { LineSettings } from "./production_line_settings.ts";
import { GenerateRealisticPlan, FormatTimeline } from "./scenario_generator_realistic.ts";
import type { GeneratedPlan } from "./scenario_generator_realistic.ts";
import { GeneratePlanLegacy } from "./scenario_generator_legacy.ts";

export type { PlanEvent, GeneratedPlan, PlanEventKind } from "./scenario_generator_realistic.ts";
export { FormatTimeline };

/**
 * @param utilityDependents optional (realistic mode): utility name -> machines that depend on it,
 *   so a utility breakdown also raises the fault risk of its dependents.
 * @param pmCadences optional (realistic mode): machine name -> its preventive activities with their interval in
 *   hours, from the Frequency column of Preventive_Maintenance_Mode. Not listed = the setting in the settings file.
 */
export function GeneratePlan(
  machines: AnyMachine[],
  settings: LineSettings,
  utilityNames: Set<string>,
  start: Date,
  utilityDependents: Record<string, string[]> = {},
  pmCadences: Record<string, { pmId: string; hours: number }[]> = {}
): GeneratedPlan {
  if (settings.realism?.enabled) return GenerateRealisticPlan(machines, settings, utilityNames, start, utilityDependents, pmCadences);
  return GeneratePlanLegacy(machines, settings, utilityNames, start);
}