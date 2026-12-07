/* ================================================================== */
/* GENERIC TYPES - shared by every machine                             */
/*                                                                     */
/* `M` = the union of measurement NAMES of ONE machine                 */
/*       (each machine defines its own, e.g. "Voltage" | "Pressure").  */
/* Nothing in this file knows about a specific machine.                */
/* ================================================================== */

export type Identity = {
  id: string;
  name: string;
};
export type IdentityOf<T> = T[keyof T];

/* ---------------- Scenario category (same for all machines) ---------------- */

export const ScenarioCategory = {
  Normal: "Normal",
  Stopped: "Stopped",
  Failure: "Failure",
  Breakdown: "Breakdown",
  Corrective: "Corrective Maintenance",
  Preventive: "Preventive Maintenance",
} as const;

export type ScenarioCategory = (typeof ScenarioCategory)[keyof typeof ScenarioCategory];

/* ---------------- Measurements ---------------- */

export type MeasurementRange = {
  min: number;
  max: number;
  normal: number;
};

export type Realism = {
  minVariation: number;
  maxVariation: number;
};

export type PreviousMachineConfig<M extends string = string> = {
  measurement: M;
  max: number;
};

export type Measurement<M extends string = string> = {
  id: string;
  name: M;
  unit: string;
  previousValue: boolean;
  integer?: boolean; // counts (sheets, jams ...) are rounded to whole numbers
  Realism: Realism;
  previousMachine?: PreviousMachineConfig<M>;
};

export type Inputs<M extends string = string> = Record<M, number>;

export type MeasurementValue = {
  value: number;
  range: MeasurementRange;
};

/* ---------------- Generation methods ---------------- */

export type FixedConfig = {
  method: "fixed";
  value: number;
};

export type RandomConfig = {
  method: "random";
  range: MeasurementRange;
};

export type RelationshipConfig<M extends string = string> = {
  method: "relationship";
  source: M;
  sourceRange: MeasurementRange;
  range: MeasurementRange;
};

export type RandomRelationshipType = "Bigger" | "Smaller" | "Equal";

export type RandomRelationshipConfig<M extends string = string> = {
  method: "random-relationship";
  source: M;
  sourceRange: MeasurementRange;
  Type: RandomRelationshipType;
};

export type WeightedRelation<M extends string = string> = {
  source: M[];
  weight: number;
};

export type ManyRelationsWeightedConfig<M extends string = string> = {
  method: "many-relations-weighted";
  source: WeightedRelation<M>[];
  sourceRanges: Partial<Record<M, MeasurementRange>>;
  range: MeasurementRange;
};

/** Points at ONE measurement of ANOTHER machine (that machine must be simulated BEFORE this one). */
export type ExternalRef = {
  machine: string;
  measurement: string;
};

export type FormulaConfig<M extends string = string> = {
  method: "formula";
  sources: M[]; // measurements of THIS machine (calculated earlier in the same report)
  /**
   * values of OTHER machines used by the equation: alias -> where to read it.
   * The equation receives them as its 2nd argument, e.g.  ext.fedProduction
   */
  externals?: Record<string, ExternalRef>;
  fn: (v: Record<M, number>, ext: Record<string, number>) => number;
  noise?: boolean; // add sensor noise on top of the formula result (default: false = exact)
};

/**
 * A value that depends on a measurement of ANOTHER machine.
 * `sourceMachine` must be simulated BEFORE this machine (same report period).
 *  - no `fn`: linear mapping  (other value inside the OTHER machine's range -> `range`)
 *  - `fn`   : your own equation of the other machine's value
 */
export type CrossMachineConfig = {
  method: "cross-machine";
  sourceMachine: string;
  source: string; // measurement name in the other machine
  range: MeasurementRange;
  fn?: (external: number) => number;
  noise?: boolean;
};

export type MeasurementConfig<M extends string = string> =
  | FixedConfig
  | RandomConfig
  | RelationshipConfig<M>
  | RandomRelationshipConfig<M>
  | ManyRelationsWeightedConfig<M>
  | FormulaConfig<M>
  | CrossMachineConfig;

export type VariableConfig<M extends string = string> = {
  order: number;
  measurement: M;
  Range: MeasurementRange;
  MeasuremntConfig: MeasurementConfig<M>;
};

/* ---------------- Values of other machines (for "cross-machine") ---------------- */

export type MachineSnapshot = {
  values: Record<string, number>; // measurement name -> value in this period
  ranges: Record<string, MeasurementRange>; // measurement name -> its range
};
/* machine name -> what that machine produced in the current period */
export type ExternalContext = Record<string, MachineSnapshot>;

/* ---------------- Scenarios ---------------- */

export type Scenario<M extends string = string> = {
  Identity: Identity;
  operatingMode: ScenarioCategory;
  Variables: VariableConfig<M>[];
};

export type ScenarioSet<M extends string = string> = {
  durationMinutes: number;
  measurements: Measurement<M>[];
  operating: Scenario<M>[];
  failures: Scenario<M>[];
  breakdowns: Scenario<M>[];
  corrective: Scenario<M>[];
  preventive: Scenario<M>[];
  all: Scenario<M>[];
};

/* durationMinutes -> machine name -> scenarios built for that duration */
export type AllTimeScenarios<M extends string = string> = Record<number, Record<string, ScenarioSet<M>>>;

/* ---------------- Machine health lists ---------------- */

export type OperatingMode = {
  Identity: Identity;
};
export type Failure = {
  Identity: Identity;
  maintenance: string; // Corrective maintenance ID
};
export type Breakdown = {
  Identity: Identity;
  maintenance: string; // Corrective maintenance ID
};
export type CorrectiveMaintenance = {
  Identity: Identity;
  failureID: string; // the Failure or Breakdown it fixes
};
export type PreventiveMaintenance = {
  Identity: Identity;
  frequency: number; // days: 7 = weekly, 30 = monthly
};

/* ---------------- Reports ---------------- */

export type Report<M extends string = string> = {
  OperatingMode: ScenarioCategory;
} & Record<M, { value: number }>;

export type FullReport = {
  [Key: number]: {
    start: Date;
    End: Date;
    Data: {
      [machineName: string]: {
        Mode: ScenarioCategory;
        Data: { [measurement: string]: number };
      };
    };
  };
};

/* ---------------- THE contract every machine must fulfil ---------------- */

export type Machine<M extends string = string> = {
  name: string;
  measurements: Measurement<M>[];
  /** column order of the report for this machine */
  reportOrder: M[];

  CreateScenarios: (durationMinutes: number) => ScenarioSet<M>;
  CreateOperatingModes: (scenarios: Scenario<M>[]) => OperatingMode[];
  CreateFailures: (scenarios: Scenario<M>[]) => Failure[];
  CreateBreakdowns: (scenarios: Scenario<M>[]) => Breakdown[];
  CreateCorrectiveMaintenances: (scenarios: Scenario<M>[]) => CorrectiveMaintenance[];
  CreatePreventiveMaintenances: (scenarios: Scenario<M>[]) => PreventiveMaintenance[];

  InitialLevel: string;
};

/* a list that can hold machines with different measurement names */
export type AnyMachine = Machine<any>;

/* ---------------- Database data (Excel tables) ---------------- */

export type MachineInfo = { id: string; name: string; category: string | null; type: string | null; task: string | null };
export type ComponentData = { id: string; categoryId: string | null; name: string | null; description: string | null };
/** one failure mode with ALL its details together, including the corrective maintenance that fixes it */
export type FailureModeData = {
  id: string; componentId: string | null; rootCause: string | null; kind: string | null; failureMode: string | null; effect: string | null;
  corrective: { id: string; activity: string | null } | null;
};
export type PreventiveData = { id: string; frequency: number | null; unit: string | null; activity: string | null; componentId: string | null };
/** everything about ONE machine that is not already in its simulation code (one Names.ts per machine) */
export type MachineData = {
  machine: MachineInfo;
  components: ComponentData[];
  failureModes: FailureModeData[];
  preventive: PreventiveData[];
  /** Machine_Operational_IO: the measurement ids of this machine (MO-x), the specification each one follows (MS-x) and its note */
  io: { id: string; specId: string | null; notes: string | null }[];
};
export type IOSpecification = { id: string; unit: string | null; frequency: string | null; name: string | null; state: string | null; note: string | null; category: string | null; aggregation: string | null };
export type ComponentCategory = { id: string; description: string | null; category: string | null; responsibleDepartment: string | null };
