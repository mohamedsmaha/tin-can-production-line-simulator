import type {
  FixedConfig,
  FormulaConfig,
  ManyRelationsWeightedConfig,
  Measurement,
  MeasurementConfig,
  MeasurementRange,
  RandomConfig,
  RandomRelationshipConfig,
  RelationshipConfig,
  VariableConfig,
  CrossMachineConfig,
  ExternalContext,
  Report,
  ScenarioCategory,
} from "./Types.ts";

/* Values calculated so far in the current report (internal) */
type Current<M extends string> = Partial<Record<M, { value: number }>>;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function CalcValue(R: number, Range: MeasurementRange): number {
  return R * (Range.max - Range.min) + Range.min;
}

// value -> 0..1 inside the range (safe when the range has no width)
function CalcR(Range: MeasurementRange, value: number): number {
  const span = Range.max - Range.min;
  if (span === 0) return 0;
  return (value - Range.min) / span;
}

const clamp = (value: number, Range: MeasurementRange): number =>
  Math.min(Range.max, Math.max(Range.min, value));

function Fixed(Data: FixedConfig): number {
  return Data.value;
}

// Bell-shaped (mean of 3 uniforms): values cluster around the middle of the range
function Random(data: RandomConfig): number {
  const { min, max } = data.range;
  const u = (Math.random() + Math.random() + Math.random()) / 3;
  return min + u * (max - min);
}

// Random size of a variation, in the unit of the measurement
function CalcVariation(Measurement: Measurement<any>): number {
  const { minVariation, maxVariation } = Measurement.Realism;
  return Math.random() * (maxVariation - minVariation) + minVariation;
}

// Sensor noise: +/- around the value
function CalcNoise(Measurement: Measurement<any>): number {
  return (Math.random() < 0.5 ? -1 : 1) * CalcVariation(Measurement);
}

function getSource<M extends string>(report: Current<M>, source: M): number {
  const v = report[source]?.value;
  if (v === undefined) throw new Error(`Source ${source} not calculated`);
  return v;
}

/* ------------------------------------------------------------------ */
/* Generation methods                                                  */
/* ------------------------------------------------------------------ */

function Formula<M extends string>(
  Data: FormulaConfig<M>,
  report: Current<M>,
  external: ExternalContext
): number {
  const values = {} as Record<M, number>;
  for (const s of Data.sources) values[s] = getSource(report, s);

  // values of OTHER machines (optional): alias -> value
  const ext: Record<string, number> = {};
  for (const [alias, ref] of Object.entries(Data.externals ?? {})) {
    ext[alias] = getExternal(external, ref.machine, ref.measurement).value;
  }

  return Data.fn(values, ext);
}

function Relationship<M extends string>(Data: RelationshipConfig<M>, report: Current<M>): number {
  const R = CalcR(Data.sourceRange, getSource(report, Data.source));
  return CalcValue(R, Data.range);
}

function RandomRelationship<M extends string>(
  Data: RandomRelationshipConfig<M>,
  report: Current<M>,
  Measurement: Measurement<M>,
  resultRange: MeasurementRange
): number {
  const sourceR = CalcR(Data.sourceRange, getSource(report, Data.source));

  // `variation` is in measurement units, but R is 0..1,
  // so convert it to a fraction of the result range before adding it.
  const span = resultRange.max - resultRange.min;
  const variation = span === 0 ? 0 : CalcVariation(Measurement) / span;

  let R = sourceR;
  if (Data.Type === "Bigger") R += variation;
  if (Data.Type === "Smaller") R -= variation;

  R = Math.max(0, Math.min(1, R));
  return CalcValue(R, resultRange);
}

function ManyRelationsWeighted<M extends string>(
  Data: ManyRelationsWeightedConfig<M>,
  report: Current<M>
): number {
  const totalWeight = Data.source.reduce((sum, relation) => sum + relation.weight, 0);
  if (totalWeight <= 0) {
    throw new Error("Total weight must be greater than zero");
  }

  let R = 0;

  for (const relation of Data.source) {
    if (relation.source.length === 0) {
      throw new Error("Relation must have at least one source");
    }

    const relationValue = relation.source.reduce((total, measurement) => {
      const value = report[measurement]?.value;
      const range = Data.sourceRanges[measurement];

      if (value === undefined || !range) {
        throw new Error(`Missing source data: ${measurement}`);
      }

      return total + CalcR(range, value);
    }, 0);

    const average = relationValue / relation.source.length;
    R += average * (relation.weight / totalWeight);
  }

  return CalcValue(R, Data.range);
}

// Read one measurement (value + range) of another machine, with clear errors
function getExternal(
  external: ExternalContext,
  machine: string,
  measurement: string
): { value: number; range: MeasurementRange } {
  const snapshot = external[machine];
  if (!snapshot) {
    throw new Error(
      `Machine "${machine}" has no values yet. Simulate it BEFORE the machine that depends on it ` +
        `(put it earlier in the machines list).`
    );
  }

  const value = snapshot.values[measurement];
  const range = snapshot.ranges[measurement];
  if (value === undefined || !range) {
    throw new Error(`Measurement "${measurement}" not found in machine "${machine}"`);
  }
  return { value, range };
}

function CrossMachine(Data: CrossMachineConfig, external: ExternalContext): number {
  const { value, range } = getExternal(external, Data.sourceMachine, Data.source);

  if (Data.fn) return Data.fn(value);
  return CalcValue(CalcR(range, value), Data.range);
}

function choosemethod<M extends string>(
  Config: MeasurementConfig<M>,
  report: Current<M>,
  measurement: Measurement<M>,
  Variable: VariableConfig<M>,
  external: ExternalContext
): number {
  switch (Config.method) {
    case "fixed":
      return Fixed(Config);
    case "random":
      return Random(Config);
    case "relationship":
      return Relationship(Config, report);
    case "random-relationship":
      return RandomRelationship(Config, report, measurement, Variable.Range);
    case "many-relations-weighted":
      return ManyRelationsWeighted(Config, report);
    case "formula":
      return Formula(Config, report, external);
    case "cross-machine":
      return CrossMachine(Config, external);
    default:
      throw new Error(`Unknown method ${(Config as { method: string }).method}`);
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export function CalculateValue<M extends string>(
  Variable: VariableConfig<M>,
  Measurement: Measurement<M>,
  CurrentReport: Current<M>,
  external: ExternalContext = {}
): number {
  const Config = Variable.MeasuremntConfig;

  let value = choosemethod(Config, CurrentReport, Measurement, Variable, external);

  // fixed         = exact value, no noise (a stopped machine stays at 0)
  // formula       = exact unless the formula asks for noise (conservation laws stay exact)
  // cross-machine = noise only when asked (the builder turns it on for the linear mode)
  const addNoise =
    Config.method === "formula" || Config.method === "cross-machine"
      ? Config.noise === true
      : Config.method !== "fixed";
  if (addNoise) value += CalcNoise(Measurement);

  return clamp(value, Variable.Range);
}

/**
 * @param external optional: values of the machines already simulated in this period
 *   (needed by measurements that use the "cross-machine" method).
 * @param previousReport optional: the report of the previous period.
 *   Measurements with `previousValue: true` continue from it (random walk)
 *   instead of being generated from scratch.
 */
export function CalculateReport<M extends string>(
  Variables: VariableConfig<M>[],
  Measurements: Measurement<M>[],
  OperatingMode: ScenarioCategory,
  previousReport?: Report<M>,
  external: ExternalContext = {}
): Report<M> {
  const current: Current<M> = {};

  const measurementByName = new Map<M, Measurement<M>>(
    Measurements.map((m) => [m.name, m])
  );

  const SortedVariables = [...Variables].sort((a, b) => a.order - b.order);

  for (const Variable of SortedVariables) {
    const Measurement = measurementByName.get(Variable.measurement);
    if (!Measurement) {
      throw new Error(`Measurement ${Variable.measurement} not found`);
    }

    const previous = previousReport?.[Variable.measurement] as { value: number } | undefined;

    let value: number;

    if (Measurement.previousValue && previous) {
      value = clamp(previous.value + CalcNoise(Measurement), Variable.Range);
    } else {
      value = CalculateValue(Variable, Measurement, current, external);
    }

    if (Measurement.integer) value = Math.round(value);

    current[Variable.measurement] = { value };
  }

  return { ...current, OperatingMode } as Report<M>;
}
