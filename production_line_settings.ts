/* ================================================================== */
/* production_line_settings.ts                                        */
/*                                                                    */
/* EVERYTHING the scenario generator needs, in one place. Nothing in  */
/* the generator is hardcoded: change the values here.                */
/* ================================================================== */

export type LineSettings = {
  simulation: {
    /** first period starts at this local date-time (the line report starts here) */
    start: string; // "YYYY-MM-DDTHH:MM"
    /** how many days to simulate (with 60-minute periods: 1 day = 24 reports) */
    days: number;
    /** period length in minutes (keep 60 unless the whole setup is changed) */
    periodMinutes: number;
  };
  /** true: build the plan with the scenario generator below. false: use the fixed PLAN in main.ts */
  useGenerator: boolean;
  /**
   * Random seed. A number makes the generated scenario reproducible (same events every run);
   * null means a different scenario every run. The per-reading noise of the machines is NOT seeded.
   */
  randomSeed: number | null;
  /** which machines can get failures / breakdowns */
  targets: {
    /** "all" = every machine of the production flow, or an explicit list of machine names */
    machines: "all" | string[];
    /** also allow utility equipment (compressor, ovens' supplies...) to fail, with `utilityWeight` */
    includeUtilities: boolean;
    utilityWeight: number; // weight of each utility relative to a production machine (1 = same chance)
  };
  failures: {
    /** total number of failure (degradation) events over the whole period */
    count: number;
    /** how long one failure lasts, in minutes: the generator draws a random length from this range every time */
    durationRangeMinMinutes: number;
    durationRangeMaxMinutes: number;
    /** relative chance per machine (default 1). Only listed machines are changed. */
    weights: Record<string, number>;
  };
  breakdowns: {
    /** total number of breakdown events over the whole period */
    count: number;
    /** how long the machine is stopped by one breakdown: drawn from this range (minutes) every time */
    durationRangeMinMinutes: number;
    durationRangeMaxMinutes: number;
    /** how long the corrective maintenance after a breakdown takes: drawn from this range (minutes) */
    correctiveRangeMinMinutes: number;
    correctiveRangeMaxMinutes: number;
    weights: Record<string, number>;
  };
  /** failures + breakdowns together may not exceed this per shift (keeps the load plausible) */
  maxEventsPerShift: number;
  shiftHours: number; // shift length in hours (8 = three shifts a day)
  /** minimum hours between two failure/breakdown events of the SAME machine */
  minGapHoursSameMachine: number;
  preventiveMaintenance: {
    /** PM frequency in hours for every machine that has PM scenarios, unless listed below. 0 = never */
    defaultHours: number;
    /** per-machine overrides (hours). A machine keeps the default when not listed. */
    perMachine: Record<string, number>;
    /**
     * The real interval is frequency x (1 +/- jitter): maintenance is allowed to be late or early.
     * 0.2 = up to 20 % earlier or later.
     */
    jitter: number;
    /**
     * The FIRST PM of every machine is spread over this fraction of its frequency, so the machines
     * do not all come due at the same time. [0.3, 1.0] = the first PM lands between 30 % and 100 %
     * of the frequency after the start.
     */
    initialSpread: [number, number];
    /** how long one preventive maintenance takes: drawn from this range (minutes) every time */
    durationRangeMinMinutes: number;
    durationRangeMaxMinutes: number;
  };
  /**
   * Cooldown after maintenance: a machine that just had preventive (PM) or corrective (CM)
   * maintenance cannot get a failure / breakdown for this many hours - fresh maintenance and an
   * immediate new fault do not belong together.
   */
  cooldownHoursAfterMaintenance: number;
  /**
   * The cost tables on the DataBase-Bills sheet. Every rate and share they are built from lives here, nothing is
   * hardcoded in the code, and the bills follow randomSeed like the rest of the run (same seed = same bills).
   */
  bills: {
    /** EGP per technician-hour */
    laborRatePerHour: number;
    /** technicians on one maintenance job */
    techniciansPerJob: number;
    /** share of the maintenance jobs that also need an outside vendor (0.2 = one job in five) */
    externalServiceShare: number;
    /** an external service costs a random amount inside this range (EGP) */
    externalServiceMinCost: number;
    externalServiceMaxCost: number;
    /** the price of a spare part is drawn once per part from this range (EGP) */
    sparePartPriceMin: number;
    sparePartPriceMax: number;
    /** a part is bought this many days before the maintenance job that consumes it */
    purchaseLeadDaysMin: number;
    purchaseLeadDaysMax: number;
    /** how much more than the consumed quantity is bought (0.25 = 25 % more) */
    purchaseExtraShare: number;
    /** how many dated purchase batches every consumed part is bought in (the FIFO rows are drawn from these) */
    purchaseBatchesPerPart: number;
    /** a batch price is the part's own price +/- this fraction (0.15 = up to 15 % dearer or cheaper) */
    batchPriceSpread: number;
    /** suppliers written in Spare_Parts_Purchases */
    suppliers: string[];
  };
  /** realistic mode (age-based faults, escalation, schedule, cascade). Absent or enabled:false = the old generator. */
  realism?: RealismSettings;
};

export type RealismSettings = {
  enabled: boolean;
  /**
   * Faults follow machine AGE (running hours since the last maintenance), not a flat random draw.
   * Weibull hazard: h(age) = (shape/scale) * (age/scale)^(shape-1). shape > 1 = wear-out (old machine fails more).
   * `failures.count + breakdowns.count` is the TARGET total of faults of a 30-day run; the generator
   * calibrates the scale so the run lands near it.
   */
  hazard: {
    shape: number; // 1 = random, 2 = typical wear-out
    stepMinutes: number; // time resolution of the fault draw
    initialAgeHours: [number, number]; // every machine starts at a different age inside this range
    pmResetsAge: number; // share of the age a PM removes (1 = as new)
    cmResetsAge: number; // share of the age a corrective maintenance removes
  };
  /**
   * How faults look:
   *  - suddenBreakdownShare: breakdowns with no warning at all
   *  - the rest start as a gradual DEGRADATION; escalationProbability of those are not caught in time
   *    and turn into a breakdown (+ corrective) when the degradation ends
   * Expected breakdown share = sudden + (1 - sudden) * escalation.
   */
  faultMix: {
    suddenBreakdownShare: number;
    escalationProbability: number;
    precursorHoursMin: number; // length of a degradation that escalates
    precursorHoursMax: number;
    severityStart: number; // 0..1: how strong the degradation is in its first minute (it ramps to 1)
  };
  /** a stopped machine stresses its neighbours (jams on restart, starved / blocked feeders) */
  cascade: {
    multiplier: number; // hazard factor of the neighbours while the effect lasts
    hoursAfterRestart: number;
  };
  /** repair / failure lengths are skewed: 1 = uniform, 2 = many short ones and a few long ones */
  durationSkew: number;
  /** a degradation longer than this is cut hourly so its ramp is visible in the reports */
  splitDegradationAboveMinutes: number;
  /** real working calendar: planned stops appear as Stopped periods (kind planned_stop / changeover) */
  schedule: {
    /** hours (local) the line runs on a working day, e.g. [[6, 22]] = two 8-hour shifts. Outside = Stopped */
    runWindows: [number, number][];
    /** weekdays the line does not run (0 = Sunday ... 6 = Saturday) */
    offWeekdays: number[];
    /** extra whole days off, "YYYY-MM-DD" */
    holidays: string[];
    breaks: { atHour: number; minutes: number }[]; // short stops of the whole line
    /** product changeover: after this many RUNNING hours the line stops for the given minutes */
    changeover: { everyHoursMin: number; everyHoursMax: number; minutesMin: number; minutesMax: number } | null;
    /** utilities follow the calendar too (false = they keep running) */
    utilitiesFollowSchedule: boolean;
  };
};

export const SETTINGS: LineSettings = {
  simulation: {
    start: "2026-01-01T06:00",
    days: 30,
    periodMinutes: 60,
  },
  useGenerator: true,
  randomSeed: 20260101, // set to null for a different scenario every run
  targets: {
    machines: "all",
    includeUtilities: true,
    utilityWeight: 0.3, // utilities fail rarely (0 = never)
  },
  failures: {
    count: 75, // over 30 days: ~2.5 degradation events a day across 35 machines - a busy line
    durationRangeMinMinutes: 30, // a failure lasts between 30 minutes ...
    durationRangeMaxMinutes: 120, // ... and 2 hours
    weights: {}, // uniform: the generator already spreads faults over all machines (coverage + least-fault bias)
  },
  breakdowns: {
    count: 40, // over 30 days: a real stop somewhere on the line about once or twice a day
    durationRangeMinMinutes: 30, // a breakdown stops the machine for 30-90 minutes
    durationRangeMaxMinutes: 90,
    correctiveRangeMinMinutes: 45, // then 45-90 minutes of corrective maintenance
    correctiveRangeMaxMinutes: 90,
    weights: {},
  },
  maxEventsPerShift: 2, // at most 2 failure/breakdown events start per 8-hour shift
  shiftHours: 8,
  minGapHoursSameMachine: 12,
  preventiveMaintenance: {
    defaultHours: 168, // weekly for every machine that has PM scenarios
    perMachine: {
      SheetFeedingData: 72, // the feeder is checked every 3 days
      CuppingPressData: 96,
    },
    jitter: 0.2,
    initialSpread: [0.3, 1.0],
    durationRangeMinMinutes: 45, // one preventive maintenance takes 45-75 minutes
    durationRangeMaxMinutes: 75,
  },
  cooldownHoursAfterMaintenance: 12, // short protection after PM/CM (the age model already lowers the risk after maintenance)
  bills: {
    laborRatePerHour: 210, // EGP per technician-hour
    techniciansPerJob: 1, // one technician on a corrective or preventive job
    externalServiceShare: 1, // every maintenance job also needs an outside vendor (1 = all of them)
    externalServiceMinCost: 1500, // EGP
    externalServiceMaxCost: 6000, // EGP
    sparePartPriceMin: 20, // EGP, the cheapest spare part of the catalog
    sparePartPriceMax: 1500, // EGP, the dearest one
    purchaseLeadDaysMin: 3, // bought at least 3 days before the job that uses it
    purchaseLeadDaysMax: 21, // and at most 3 weeks before
    purchaseExtraShare: 0.25, // 25 % more than the quantity the maintenance actually consumes
    purchaseBatchesPerPart: 3, // every consumed part arrives in 3 dated batches
    batchPriceSpread: 0.15, // each batch costs up to 15 % more or less than the part's own price
    suppliers: [
      "SKF Industrial Dealer",
      "Industrial Rubber Supplies",
      "Cairo Bearing & Seals",
      "Delta Industrial Parts",
      "Alexandria Machine Spares",
    ],
  },
  realism: {
    enabled: true,
    hazard: { shape: 2.2, stepMinutes: 15, initialAgeHours: [0, 120], pmResetsAge: 0.9, cmResetsAge: 1 },
    faultMix: { suddenBreakdownShare: 0.15, escalationProbability: 0.25, precursorHoursMin: 3, precursorHoursMax: 14, severityStart: 0.25 },
    cascade: { multiplier: 3, hoursAfterRestart: 6 },
    durationSkew: 1.6,
    splitDegradationAboveMinutes: 150,
    schedule: {
      runWindows: [[0, 24]], // two shifts a day; the night is a planned stop
      offWeekdays: [], // Friday
      holidays: [],
      breaks: [],
      changeover: null,
      utilitiesFollowSchedule: false,
    },
  },
};