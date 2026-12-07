import type {
  ExternalRef,
  Identity,
  Measurement,
  MeasurementConfig,
  MeasurementRange,
  RandomRelationshipType,
  Scenario,
  ScenarioCategory,
} from "./Types.ts";

/* ------------------------------------------------------------------ */
/* Compact types (generic: M = measurement names of ONE machine)       */
/* ------------------------------------------------------------------ */

export type Range3 = [min: number, max: number, normal: number];

// [weight, ...sources]  e.g. [0.7, "Current", "Active Power"]
export type Mix<M extends string = string> = [weight: number, ...sources: M[]];

export type Gen<M extends string = string> =
  | { fixed: number } // method: "fixed"
  | { random: [min: number, max: number] } // method: "random" (bell-shaped around the middle)
  | { from: M } // method: "relationship"
  | { randomFrom: M; type: RandomRelationshipType } // method: "random-relationship"
  | { mix: Mix<M>[] } // method: "many-relations-weighted"
  | {
      // method: "cross-machine" -> depends on a measurement of ANOTHER machine.
      //   no fn: linear mapping between the two ranges (sensor noise is added)
      //   fn   : your own equation of the other value (exact unless noise: true)
      fromMachine: {
        machine: string;
        measurement: string;
        fn?: (external: number, minutes: number) => number;
        noise?: boolean;
      };
    }
  | {
      // method: "formula"  -> an exact equation between measurements
      //   sources   : measurements of THIS machine
      //   externals : measurements of OTHER machines (alias -> { machine, measurement }),
      //               read by the equation as `ext.alias`. The other machine must be simulated first.
      formula: {
        sources: M[];
        externals?: Record<string, ExternalRef>;
        // minutes = length of the report period (for equations that need time)
        fn: (v: Record<M, number>, minutes: number, ext: Record<string, number>) => number;
        noise?: boolean; // add sensor noise on top (default false = exact result)
      };
    }
  | {
      // events (jams, double feeds ...): [min, max] events PER HOUR, sampled as Poisson
      count: [minPerHour: number, maxPerHour: number];
    };

export interface Def<M extends string = string> {
  name: M;
  unit: string;
  realism: [minVariation: number, maxVariation: number];
  range: Range3;
  gen: Gen<M>;
  /**
   * true  = a quantity that happens INSIDE the period (minutes, kWh, sheets, counts).
   *         Its range / gen / realism are written PER HOUR and get multiplied
   *         by (durationMinutes / 60).
   * false = an instantaneous rate or level (V, bar, A, kW, sheet/h ...). Never scaled.
   */
  amount?: boolean;
  /** whole numbers only (sheet counts, jam counts ...) */
  integer?: boolean;
}

export type Patch<M extends string = string> = Partial<Pick<Def<M>, "realism" | "range" | "gen">>;
export type Patches<M extends string = string> = Partial<Record<M, Patch<M>>>;

// Copy a list of defs and override only the measurements you name.
export function derive<M extends string>(base: Def<M>[], patches: Patches<M>): Def<M>[] {
  return base.map((d) => ({ ...d, ...patches[d.name] }));
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

// Poisson sample: number of random events when `lambda` are expected on average
export function poisson(lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda > 30) {
    // normal approximation for big lambda
    const u1 = 1 - Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * z));
  }
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

// Sort any list of names into the report order of a machine
export function sortByOrder<M extends string>(order: M[], names: M[]): M[] {
  return [...names].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/* ------------------------------------------------------------------ */
/* Duration scaling                                                    */
/* ------------------------------------------------------------------ */

const toRange = ([min, max, normal]: Range3): MeasurementRange => ({ min, max, normal });

const checkDuration = (durationMinutes: number) => {
  if (!(durationMinutes > 0)) {
    throw new Error(`durationMinutes must be > 0, got ${durationMinutes}`);
  }
};

// per-hour definition  ->  definition for a period of `durationMinutes`
const scaleDef = <M extends string>(d: Def<M>, k: number): Def<M> => {
  if (!d.amount) return d;

  const range: Range3 = [d.range[0] * k, d.range[1] * k, d.range[2] * k];

  let gen: Gen<M> = d.gen;
  if ("fixed" in gen) {
    gen = { fixed: gen.fixed * k };
  } else if ("random" in gen) {
    gen = { random: [gen.random[0] * k, gen.random[1] * k] };
  }
  // from / randomFrom / mix work on normalised values -> only `range` is scaled
  // formula / count already receive the period length, so they scale themselves

  return { ...d, range, gen };
};

/* ------------------------------------------------------------------ */
/* Transformer                                                         */
/* ------------------------------------------------------------------ */

/**
 * @param idByName  each machine passes its own  name -> id  table (e.g. "MO-1")
 */
export function buildMeasurements<M extends string>(
  defs: Def<M>[],
  idByName: Record<M, string>,
  durationMinutes = 60
): Measurement<M>[] {
  checkDuration(durationMinutes);
  const k = durationMinutes / 60;

  return defs.map(
    (d): Measurement<M> => ({
      id: idByName[d.name],
      name: d.name,
      unit: d.unit,
      previousValue: false,
      integer: d.integer,
      Realism: {
        minVariation: d.realism[0] * (d.amount ? k : 1),
        maxVariation: d.realism[1] * (d.amount ? k : 1),
      },
    })
  );
}

export function buildScenario<M extends string>(
  Identity: Identity,
  operatingMode: ScenarioCategory,
  baseDefs: Def<M>[],
  durationMinutes = 60
): Scenario<M> {
  checkDuration(durationMinutes);
  const k = durationMinutes / 60;

  const defs = baseDefs.map((d) => scaleDef(d, k));
  const byName = new Map<M, Def<M>>(defs.map((d) => [d.name, d]));

  const rangeOf = (src: M): MeasurementRange => {
    const d = byName.get(src);
    if (!d) throw new Error(`Unknown source "${src}"`);
    return toRange(d.range);
  };

  const buildConfig = (d: Def<M>): MeasurementConfig<M> => {
    const g = d.gen;

    if ("formula" in g) {
      const { sources, externals, fn, noise } = g.formula;
      return {
        method: "formula",
        sources,
        externals,
        noise: noise ?? false,
        fn: (v, ext) => fn(v, durationMinutes, ext),
      };
    }

    if ("fromMachine" in g) {
      const { machine, measurement, fn, noise } = g.fromMachine;
      return {
        method: "cross-machine",
        sourceMachine: machine,
        source: measurement,
        range: toRange(d.range),
        fn: fn ? (external) => fn(external, durationMinutes) : undefined,
        noise: noise ?? !fn, // linear mapping: noisy by default, own equation: exact by default
      };
    }

    if ("count" in g) {
      const [lo, hi] = g.count;
      return {
        method: "formula",
        sources: [],
        noise: false,
        fn: () => poisson((lo + Math.random() * (hi - lo)) * (durationMinutes / 60)),
      };
    }

    if ("fixed" in g) {
      return { method: "fixed", value: g.fixed };
    }

    if ("random" in g) {
      return {
        method: "random",
        range: { min: g.random[0], max: g.random[1], normal: d.range[2] },
      };
    }

    if ("from" in g) {
      return {
        method: "relationship",
        source: g.from,
        sourceRange: rangeOf(g.from),
        range: toRange(d.range),
      };
    }

    if ("randomFrom" in g) {
      return {
        method: "random-relationship",
        source: g.randomFrom,
        sourceRange: rangeOf(g.randomFrom),
        Type: g.type,
      };
    }

    // many-relations-weighted
    const sources = g.mix.map(([weight, ...src]) => ({ source: src, weight }));
    const allNames = [...new Set(g.mix.flatMap(([, ...src]) => src))] as M[];
    return {
      method: "many-relations-weighted",
      source: sources,
      sourceRanges: Object.fromEntries(allNames.map((n) => [n, rangeOf(n)])) as Partial<Record<M, MeasurementRange>>,
      range: toRange(d.range),
    };
  };

  return {
    Identity,
    operatingMode,
    Variables: defs.map((d, i) => ({
      order: i + 1,
      measurement: d.name,
      Range: toRange(d.range),
      MeasuremntConfig: buildConfig(d),
    })),
  };
}
