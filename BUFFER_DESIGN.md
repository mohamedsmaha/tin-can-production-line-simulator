# V8 - Buffer system design and implementation

Every number below comes from running the code: `node tests/buffer_run_check.ts` (10 days = 240 periods,
30 days = 720 periods), `node tests/buffer_tests.ts` (the ten cases), `node main.ts` (full run with the
workbook writer).

## 1. What a buffer is in this model

A buffer is the interface between one supplying machine and one consuming machine. It is not storage with
a life of its own: it holds material that the upstream has already produced and the downstream has not yet
taken. 26 connections exist in the production flow, so there are 26 buffers - one per connection, no more.
Nothing was added to raise a count.

Each buffer is a `BufferSpec` in `main.ts` (`BUFFERS`) and is simulated in `Core/Simulation.ts`:

| field | meaning |
| --- | --- |
| `between` | the two machines: `[supplying, consuming]` |
| `capacity` | maximum units the buffer can hold, in the buffer's own unit |
| `unit` | `sheet`, `cup` or `can` - the unit the level is counted in |
| `factor` | how many DOWNSTREAM units one upstream unit becomes (conversion at this connection) |
| `kind` | `accumulation`, `transport` or `direct` |
| `protectionMinutes` | the minutes of downstream running the capacity was sized for |

## 2. The production flow

`PRODUCTION_FLOW` is the 27-machine chain: feeder, sheet belt, press, cup belt, bodymaker, body belt,
trimmer, trimmed belt, washer, washer discharge, printer, print transfer, external coater, coating transfer,
pin oven, pin oven discharge, spray conveyor, internal lacquer, inside bake oven, IBO discharge, oven internal
conveyor, necker, necker discharge, inspection, inspection transfer, accumulation conveyor, palletizer.

`SIDE_PATHS` = `ScrapConveyorData`, `RejectConveyorData` are NOT in the flow: scrap and rejects leave on
their own path and never enter a good-product buffer or the palletizer.

## 3. The 26 buffers (placement, capacity, unit, factor, kind, reason)

| # | connection (upstream -> downstream) | kind | capacity | unit | factor | protection | engineering reason |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | SheetFeedingData -> SheetTransferConveyorData | accumulation | 230 | sheet | 1 | 2.0 min | the sheet magazine / stack on the belt; it absorbs the feeder's lift changes and lets the belt keep running while a bundle is changed |
| 2 | SheetTransferConveyorData -> CuppingPressData | direct | 0 | sheet | **6** | - | the belt feeds the press synchronously; the press takes the sheet at its own stroke. 6 cups come out of one sheet, so the conversion factor lives on this connection |
| 3 | CuppingPressData -> CupTransferConveyorData | accumulation | 1400 | cup | 1 | 2.0 min | the press runs at 42,000 cup/h against a 34,700 can/h line: this is the buffer that takes the difference and keeps the press from being stopped by every downstream hiccup |
| 4 | CupTransferConveyorData -> BodyMakerData | accumulation | 1160 | can | 1 | 2.0 min | the cup belt and the bodymaker infeed; the bodymaker is the first machine that cannot be restarted instantly |
| 5 | BodyMakerData -> BodyTransferConveyorData | accumulation | 1160 | can | 1 | 2.0 min | the bodymaker discharges onto the transfer belt; a bodymaker stop must not stop the trimmer |
| 6 | BodyTransferConveyorData -> TrimmingData | accumulation | 1160 | can | 1 | 2.0 min | the trimmer's infeed; the trimmer is the machine that eats jams |
| 7 | TrimmingData -> TrimmedCanConveyorData | accumulation | 870 | can | 1 | 1.5 min | short belt to the washer; trimmed cans arrive faster than the washer's pocket pitch |
| 8 | TrimmedCanConveyorData -> CanWasherData | accumulation | 2890 | can | 1 | 5.0 min | the washer stops for cleaning and jams and is the longest stop on the wet end; 5 minutes is what keeps the trimmer running through it |
| 9 | CanWasherData -> WasherDischargeConveyorData | direct | 0 | can | 1 | - | the washer discharges onto its own belt, synchronised with the pockets |
| 10 | WasherDischargeConveyorData -> PrintingData | accumulation | 1740 | can | 1 | 3.0 min | the printer stops for blankets and jams; 3 minutes covers a blanket change without stopping the washer |
| 11 | PrintingData -> PrintingTransferConveyorData | accumulation | 1160 | can | 1 | 2.0 min | the printer discharges onto the transfer belt |
| 12 | PrintingTransferConveyorData -> ExternalCoatingData | accumulation | 1160 | can | 1 | 2.0 min | the coater's infeed |
| 13 | ExternalCoatingData -> CoatingTransferConveyorData | accumulation | 1160 | can | 1 | 2.0 min | the coater discharges onto the transfer belt |
| 14 | CoatingTransferConveyorData -> PinOvenData | accumulation | 2890 | can | 1 | 5.0 min | the pin oven stops for burners and chain; 5 minutes keeps the coater running through a burner reset |
| 15 | PinOvenData -> PinOvenDischargeConveyorData | direct | 0 | can | 1 | - | the oven chain discharges onto its belt |
| 16 | PinOvenDischargeConveyorData -> InternalSprayConveyorData | accumulation | 1160 | can | 1 | 2.0 min | the discharge belt to the spray conveyor |
| 17 | InternalSprayConveyorData -> InternalLacqueringData | accumulation | 1160 | can | 1 | 2.0 min | the spray conveyor to the internal lacquer machine |
| 18 | InternalLacqueringData -> InsideBakeOvenData | accumulation | 2890 | can | 1 | 5.0 min | the inside bake oven stops for burner and chain faults; 5 minutes of downstream running |
| 19 | InsideBakeOvenData -> IBODischargeConveyorData | direct | 0 | can | 1 | - | the oven chain discharges onto its belt |
| 20 | IBODischargeConveyorData -> OvenInternalConveyorData | accumulation | 1160 | can | 1 | 2.0 min | the IBO discharge belt to the oven internal conveyor |
| 21 | OvenInternalConveyorData -> NeckerFlangerData | accumulation | 1160 | can | 1 | 2.0 min | the necker's infeed; the necker is the highest-value machine on the dry end and must not be starved by an oven hiccup |
| 22 | NeckerFlangerData -> NeckerDischargeConveyorData | accumulation | 1160 | can | 1 | 2.0 min | the necker discharges onto its belt |
| 23 | NeckerDischargeConveyorData -> CanInspectionData | accumulation | 1160 | can | 1 | 2.0 min | the inspection machine's infeed; the camera must not be starved or it rejects on start-up |
| 24 | CanInspectionData -> InspectionTransferConveyorData | accumulation | 870 | can | 1 | 1.5 min | GOOD cans only; the rejects leave on RejectConveyorData and never enter this buffer |
| 25 | InspectionTransferConveyorData -> AccumulationConveyorData | accumulation | 1160 | can | 1 | 2.0 min | the transfer belt to the accumulation conveyor |
| 26 | AccumulationConveyorData -> PalletizerData | accumulation | 5780 | can | 1 | 10.0 min | the line's main accumulation: the palletizer stops for pallets and strapping, and 10 minutes is one pallet-building cycle at 34,700 can/h |

Four connections are `direct` (capacity 0): 2, 9, 15, 19. In those the transfer is synchronous - the
downstream takes exactly what it can, the level is always 0, and what the upstream pushes and the downstream
does not take is blocked production, not stored material.

## 4. How the capacity was calculated

`capacity = downstream rate x protection minutes`, rounded to 10 units, using the rates the machine models
themselves use:

- feeder and sheet belt: 7,000 sheet/h = 116.7 sheet/min -> 2 min = 233 -> 230 sheets;
- press outlet: 42,000 cup/h -> 2 min = 1,400 cups;
- every can machine: 34,700 can/h -> 2 min = 1,157 -> 1,160 cans, 1.5 min = 868 -> 870, 3 min = 1,735 -> 1,740,
  5 min = 2,892 -> 2,890, 10 min = 5,783 -> 5,780.

The protection time is the engineering choice (see `BUFFER_ASSUMPTIONS.md`); the rate comes from the code.

## 5. The machine model: a machine runs on its own speed and on the material in front of it

The buffer only becomes a real intermediary when a machine's output stops being a copy of the upstream
machine's figure. That was the second change of this round, and it is the one the previous round had left
alone.

**What was wrong.** Every machine's pace came from one line:

```ts
const arrival = arrivalOf(e.supply, e.prevOp);   // supply / (upstream operating minutes / 60)
if (arrival <= 0) return 0;
```

`arrivalOf` reads the upstream's recorded production and its operating minutes. The moment the upstream
stops, `e.prevOp` is 0, `arrival` is 0, and every machine after it stops in the same period. The buffer
between them still held its stock and still conserved it, but nothing could draw it: the stoppage travelled
down the line at the speed of the code, not at the speed of the material.

**What it does now.** In the `speedGen` of 11 machines the pace is the machine's own speed and operating
mode, and the material is whatever is actually in front of it:

```ts
if (e.supply <= 0) return 0;                                  // nothing in the buffer at all
const arrival = arrivalOf(e.supply, e.prevOp) || CAPACITY_RATE; // upstream stopped -> own capacity
```

- upstream running: the machine follows the upstream's real pace (unchanged - the line stays rate-matched,
  so no material is invented between two machines);
- upstream stopped: the machine runs at its own `CAPACITY_RATE` and the settle step gives it only what the
  buffer physically holds. When the stock runs out it stops on its own.

Machines changed (one line each, no other edit): `5-BodyMakerDrawIron`, `7-TrimmingMachine`, `10-CanWasher`,
`12-PrintingMachineDecorator`, `14-ExternalCoatingMachine`, `16-PinOven`, `19-InternalLacqueringMachine`,
`20-InsideBakeOvenIBO`, `23-NeckerFlanger`, `25-CanInspectionMachine`, `29-Palletizer`. The conveyors
already worked this way (`arrivalOf(...) || NOMINAL_RATE`), the press is fed by the sheet belt, and the
feeder has no upstream.

Two corrections were needed to make the buffer carry the line through a stoppage:

1. **A utility that is running but reports no flow is unloaded, not absent.** The air compressor returns 0
   flow whenever the demand falls below its minimum load. Read as "no supply", it dropped every air user's
   adequacy to 0 the instant the press stopped, which stopped the machines that were supposed to run from
   the buffer. A running utility with 0 output now gives `adequacy = 1`; only a stopped utility gives 0.
2. **The rejects come out of the buffer.** A machine's rejects are part of what it consumed at the
   connection in front of it. When the settle released only the accepted output, the rejects' worth of
   material stayed in the buffer for ever, the buffers filled and blocked the machine in front - the
   11.8 M "blocked units" of the previous round. The settle now counts the rejects as consumption, and the
   recorded rejects are scaled with the production the settle reached (and are 0 when the machine produced
   nothing), so the mass balance stays exact and `ValidateLine` shows 0 errors.

Effect on a 10-day run: blocked units 11,780,195 -> **3,731**; buffer-period rows ending full 4,262 -> **40**
of 6,240; mass-balance breaks 0; validation errors 0.

## 6. Speed balance: the press against the end of the line

The question was whether the press (42,000 cup/h) against the line (34,700 can/h) is a design error, a unit
conversion error, or an operating setting. It is the operating setting. The numbers, all from the code:

| figure | value | where it comes from |
| --- | --- | --- |
| feeder nominal speed | 7,000 sheet/h | `1-SheetFeeder/Scenarios.ts`, `NOMINAL_SPEED` |
| feeder actual speed setting | 4,800 - 5,800 sheet/h | same file, `Actual Production Speed` random range |
| unit conversion at the press | 1 sheet = 6 cups | `main.ts`, `UNIT_RATIO` |
| press nominal cup speed | 42,000 cup/h | `3-CuppingPressMachine/Scenarios.ts`, `7000 x 6` |
| press physical capacity | 8,000 sheet/h = 48,000 cup/h | same file, `PRESS_CAPACITY = 3600 / MIN_CYCLE_S x SHEETS_PER_STROKE` |
| can line nominal rate | 34,700 can/h at every can machine | `NOMINAL_RATE` in all can machines |
| can machine capacity | 34,700 x 1.05 = 36,435 can/h | `CAPACITY_RATE = NOMINAL_RATE x min(CAPACITY_FACTOR, 1.05)` |

Three findings:

1. **The unit conversion is exact.** 57,841 sheets became 347,046 cups in the 10-hour normal run: 6.000
   cups per sheet, no loss. At line level the 10-hour balance closes at 0.05 %: 347,046 cups = 293,100
   palletizer cans + 52,898 rejects + 880 in the buffers.
2. **42,000 is not the press's rating.** It is the nominal line pace (7,000 sheet/h) times 6. The press
   itself can make 8,000 sheet/h = 48,000 cup/h. So the press was never the constraint, and its figure
   carries 21 % headroom over the 34,700 can line by construction.
3. **The feeder's own setting is what matches the line.** At 4,800-5,800 sheet/h the press is fed
   28,800-34,800 cup/h, which is the 34,700 can line. The measured 10-day run: feeder 5,823 sheet/h,
   press 34,836 cup/h (83 % of its 42,000 nominal), bodymaker 33,659 can/h.

So the press is not blocked by the line and the line is not starved by the press: over 10 days the press
lost 0.04 % of its output to blocking (3,731 cups of 8,360,725) and its buffer was full in 40 of 6,240
buffer-periods. **No capacity was shrunk to hide anything, and nothing needs shrinking.** If the plant wants
the line to run at 34,700 can/h continuously, the setting to change is the feeder's `Actual Production Speed`
range (4,800-5,800 -> 5,800), not the press or the buffers; if it stays as it is, 34,800 cup/h is the real
pace of the line and the press has spare capacity by design.

The gap between the press and the palletizer (34,836 -> 29,582 can/h, 85 %) is **rejects, not blocking**:
press 0.3 %, bodymaker 3.4 %, trimmer 1.7 %, printing 0.4 %, external coating 0.2 %, internal lacquering
0.2 %, necker 4.3 %, can inspection 5.8 % - 14.8 % cumulative, all of it on the reject belt and none of it
lost in a buffer.

## 7. What the engine does with the buffers (implementation)

In `Core/Simulation.ts`, for every period, after the machines have run:

1. Each connection `k` has a level at the start (`levelStart`), an inflow (`prod[k]`, what the upstream
   actually produced after its own blocking) and an outflow (`out`).
2. `supply = pushed[k] + levelStart[k]` - what is physically available at the buffer mouth.
3. `out = min(supply, (production of the downstream + its rejects + its scrap) / factor)` - the downstream
   cannot take more than it processed (accepted + rejected), and cannot take more than is there.
4. `levelEnd = min(max(0, supply - out), capacity)`.
5. Anything the upstream pushed beyond `out + levelEnd` is **blocked**: it is charged to the upstream machine
   as `Blocked Quantity` and `Blocked Time`, never written as scrap.
6. Starvation travels downstream: a machine whose buffer was empty and which did not run the whole period
   gets `Starved Time` and a lost quantity at its own last pace.
7. The loop repeats until nothing changes, because one correction can invalidate a neighbour.

Invariants enforced in the code (a violation throws):

- `levelStart + inflow - outflow = levelEnd` for every buffer, every period;
- `0 <= levelEnd <= capacity` - the run throws if a level leaves its limits;
- `outflow <= supply` and `outflow <= what the downstream asked for`;
- a zero-capacity buffer keeps `levelStart = levelEnd = 0` in every period.

The engine's own `ValidateLine` rules were extended to check the buffer rows (`Buffer Validation`): mass
balance, outflow vs requested, level inside limits, and the rejects in the flow balance.

## 8. Validation results

`node tests/buffer_tests.ts` - the ten cases, each run against the real engine with a fixed seed:

| case | what was checked | result |
| --- | --- | --- |
| 1 normal running | conservation in all 26 buffers x 10 periods, validation clean, product reaches the palletizer, blocking recorded | PASS |
| 2 upstream stops (bodymaker slowed h2-h4, press stopped h5-h6) | the buffer holds stock, the press passes nothing on, the bodymaker keeps making cans from the stock in h5, the stock is drawn to 0, the bodymaker stops in h6, the line recovers in h7-h8, conservation and validation clean | PASS |
| 3 downstream stops (washer, h3-h4) | the buffer in front fills to capacity, the machine before it is blocked, blocked production is charged as blocking and not as scrap | PASS |
| 4 speed balance | press fed by the feeder (sheets x 6 within 5 %), 0 blocked cups in h1-h4, no stock in the press buffer, press/h within 5 % of 34,700 | PASS |
| 5 downstream slower (bodymaker degraded h4-h6) | the buffer in front of the slowed machine fills (>= 80 % of capacity) and keeps it fed | PASS |
| 6 full buffer (palletizer stopped h4-h5) | the last buffer is full, the accumulation conveyor is blocked, blocking reaches further upstream | PASS |
| 7 empty buffer (feeder stopped h3-h4) | the first buffer is empty, the downstream machine records starvation, nothing is produced downstream | PASS |
| 8 breakdown and recovery (washer h3-h5) | buffers fill and block during the stop, they drain after the repair, production comes back, validation clean | PASS |
| 9 zero-capacity connection | level 0 in every period, the connection passes what the downstream takes, when the downstream stops the transfer stops and nothing piles up | PASS |
| 10 speed change mid-run (press degraded from h5) | the press produces less at the slower pace, the palletizer in h5-h7 is below the base run, validation clean | PASS |

`ALL BUFFER TESTS PASSED`. `node tests/scenario_tests.ts`: `ALL SCENARIO TESTS PASSED` - including the
line-level balance (feeder x 6 = palletizer + rejects + stock, 0.05 % unexplained) and the utility failure
(air compressor stopped in h4: 8 dependents lose time, the utility is never reported as a flow constraint,
0 validation errors).

Full runs, `node tests/buffer_run_check.ts`:

| | 10 days (240 periods) | 30 days (720 periods) |
| --- | --- | --- |
| feeder sheets | 1,397,478 (5,823/h) | 4,198,607 |
| press cups | 8,360,725 (34,836/h) | 25,120,012 |
| bodymaker cans | 8,078,079 (33,659/h) | 24,277,303 |
| palletizer cans | 7,099,653 (29,582/h) | 21,315,477 |
| blocked units (sum over buffers) | 3,731 | 18,625 |
| starved minutes (sum over machines) | 7,018 | 20,429 |
| sum of all buffer inflow / outflow | 190,557,525 / 190,554,580 | 572,496,750 / 572,495,435 |
| mass-balance breaks | 0 | 0 |
| validation errors | 0 | 0 |
| buffer-period rows full / empty | 40 / 4,934 of 6,240 | 121 / 14,727 of 18,720 |
| buffers holding stock at the end | 10 | 4 |

The inflow/outflow difference is the material still in the buffers at the end of the run: nothing is created
and nothing disappears. The "empty" rows are the connections whose buffer is a direct transfer (capacity 0)
plus the buffers the line drains in normal running; the starvation minutes are the feeder's own random
stoppages, not a modelling artefact.

`node main.ts` (31 days, the settings file as it is, full workbook writer): 30.6 s, `output/replace1.xlsm`
written, `output/validation.json` 163 items with **0 errors**, `output/production_issues.json` 1 item - the
template's missing `Session` column in `Production_Operating_Modes`, which is a property of the template in
this repository, not of the simulation; `output/database_issues.json` empty. In that run, with the real
operating plan (maintenance and stoppages): feeder 3,272 sheet/h, press 19,574 cup/h, palletizer 16,447
can/h, and the blocking that appears there is the plan's own stoppages filling the buffers, which is what
the buffers are for.

## 9. Known limits of this implementation

1. **A stopped machine draws from its buffer, a stopped line still loses its pace.** The 11 machines now run
   on their own capacity when the upstream stops, so the buffer carries a single stoppage. If two or more
   machines in a row stop, the material between them is still conserved and consumed in order, but the
   machines further down see a gap in the inflow that no buffer can fill.
2. **A buffer drains only when the downstream can outrun the upstream.** The can machines are rate-matched
   (34,700 can/h, capacity 36,435), so after a recovery the level falls only while the downstream has spare
   capacity - at most 5 % above nominal.
3. **Conveyors derive their pace from production / operating time.** A machine that runs slower but for
   fewer minutes can look faster to its conveyor, so a buffer after a degraded machine can fill instead of
   draining. That is the machine model's behaviour, unchanged here.
4. **The blocked figure summed over buffers counts material blocked at more than one stage more than once.**
   The per-machine `Blocked Quantity` / `Blocked Time` fields are the ones to quote for a single machine.
5. **The rejects are the line's biggest loss, not the buffers.** 14.8 % of the cups never reach the
   palletizer as good cans. That is the machines' own defect data; nothing in the buffer system changes it.

## 10. The five checks requested before approval

`node tests/five_checks.ts` - five checks, run on the real engine, no tuning of the design, the capacities
or the production logic. `ALL FIVE CHECKS PASSED`.

### 10.1 Cupping Press stopped for two hours (h3-h4), then restarted

Line as configured, 60-minute periods:

| period | feeder sheets | press cups | feeder stack (of 230) | cup stock (of 1,160) | bodymaker cans | palletizer cans |
| --- | --- | --- | --- | --- | --- | --- |
| h1 | 5,789 | 34,627 | 0 | 0 | 33,418 | 28,731 |
| h2 | 5,607 | 33,549 | 0 | 0 | 32,247 | 28,606 |
| h3 | 230 | 0 | 230 (5,759 blocked) | 0 | 0 | 118 |
| h4 | 0 | 0 | 230 (5,745 blocked) | 0 | 0 | 0 |
| h5 | 5,825 | 36,228 | 0 | 2 | 34,910 | 30,355 |
| h6 | 5,857 | 34,980 | 9 | 0 | 33,958 | 30,035 |
| h7 | 6,055 | 36,225 | 15 | 56 | 34,995 | 30,938 |
| h8 | 5,881 | 35,269 | 0 | 26 | 34,070 | 29,700 |

What it shows: the press stopped, the sheet stack in front of it filled (230 sheets, 4 minutes of feed) and
the feeder was held back 11,504 sheets over the two hours; the line came back at its normal pace (28,669
cans/h in h1-h2, 29,922 cans/h in h7-h10). The press inlet is a **direct** connection (capacity 0), so the
only stock in front of the press is the feeder's 230-sheet stack.

**The cup buffer was empty when the press stopped**, so the bodymaker had nothing to draw and stopped in
the same hour. That is not the model coupling: it is the steady state of a rate-matched line - every can
machine runs at 34,700 can/h and follows the pace of the one before it, so nothing accumulates while the
line runs normally. The buffer holds stock only when the downstream is slower than the upstream.

The mechanism itself, with stock present (BodyMakerData degraded F-023 in h1-h2 so the buffer fills first):

| period | press cups | bodymaker cans | bodymaker rejects | stock in the two cup buffers | bodymaker starved |
| --- | --- | --- | --- | --- | --- |
| h1 | 34,627 | 30,277 | 1,171 | 508 of 1,400 + 1,160 | 0 |
| h2 | 34,332 | 29,213 | 1,153 | 1,160 + 1,160 | 0 |
| h3 | 0 | 1,550 | 4 | 0 + 0 | 48 min |
| h4 | 0 | 0 | 0 | 0 + 0 | 60 min |
| h5 | 37,179 | 35,002 | 1,300 | 1,073 + 0 | 0 |

The bodymaker made 1,550 cans with the press stopped, from exactly the 1,554 cups that were in the two
buffers (1,550 accepted + 4 rejected), then stopped by itself when they were gone, and the line recovered
in h5.

Refill after the restart, line as configured (level at the end of h2 / h4 / h6 / h8, inflow per hour in
h5-h8, and the minutes the buffer would take to fill from 0 at that inflow):

| buffer | cap | h2 | h4 | h6 | h8 | inflow/h | min to fill |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SheetFeedingData -> SheetTransferConveyorData | 230 | 0 | 230 | 9 | 0 | 5,905 | 3 |
| SheetTransferConveyorData -> CuppingPressData | 0 | 0 | 0 | 0 | 0 | 5,961 | - |
| CuppingPressData -> CupTransferConveyorData | 1,400 | 0 | 0 | 0 | 0 | 35,676 | 3 |
| CupTransferConveyorData -> BodyMakerData | 1,160 | 0 | 0 | 0 | 26 | 35,676 | 2 |
| BodyMakerData -> BodyTransferConveyorData | 1,160 | 0 | 0 | 0 | 0 | 34,483 | 3 |
| BodyTransferConveyorData -> TrimmingData | 1,160 | 51 | 0 | 109 | 0 | 34,483 | 3 |
| TrimmedCanConveyorData -> CanWasherData | 2,890 | 0 | 0 | 0 | 0 | 33,925 | 6 |
| WasherDischargeConveyorData -> PrintingData | 1,740 | 0 | 0 | 0 | 45 | 33,925 | 3 |
| CoatingTransferConveyorData -> PinOvenData | 2,890 | 0 | 0 | 0 | 66 | 33,719 | 6 |
| InternalSprayConveyorData -> InternalLacqueringData | 1,160 | 0 | 0 | 0 | 80 | 33,702 | 2 |
| InternalLacqueringData -> InsideBakeOvenData | 2,890 | 0 | 0 | 238 | 0 | 33,617 | 6 |
| OvenInternalConveyorData -> NeckerFlangerData | 1,160 | 38 | 38 | 406 | 406 | 33,617 | 2 |
| NeckerDischargeConveyorData -> CanInspectionData | 1,160 | 67 | 0 | 2 | 33 | 32,151 | 3 |
| AccumulationConveyorData -> PalletizerData | 5,780 | 0 | 0 | 0 | 93 | 30,280 | 12 |

(The other twelve buffers read 0 at every point; their inflow is the same as their neighbour above.) The
refill is immediate: at 34,700 can/h a 1,160-can buffer fills in 2 minutes, so it is back at its steady
level inside the first period after the restart. The only buffer that visibly drains is the feeder stack,
which takes one hour to work off.

### 10.2 A machine in the middle of the line stopped for two hours

Machine chosen: **NeckerFlangerData**, machine 23 of 27 in `PRODUCTION_FLOW` (21 in front of it, 5 after
it), with a 1,160-can accumulation buffer on both sides and two ovens feeding it. A stop there tests both
directions at once: the upstream must keep running until its buffer is full, the downstream must keep
running until its stock is gone.

| period | necker cans | buffer in front (of 1,160) | buffer behind (of 1,160) | inspection cans | palletizer cans |
| --- | --- | --- | --- | --- | --- |
| h1 | 30,927 | 0 | 0 | 28,731 | 28,731 |
| h2 | 29,947 | 38 | 0 | 28,606 | 28,606 |
| h3 | 0 | 1,160 (32,947 blocked) | 0 | 67 | 67 |
| h4 | 0 | 1,160 (37,508 blocked) | 0 | 0 | 0 |
| h5 | 34,469 | 1,160 | 0 | 31,877 | 31,877 |
| h6 | 34,750 | 1,160 | 0 | 32,831 | 32,831 |

The machines in front kept running for the 2 minutes it takes to fill 1,160 cans, then were blocked
(32,947 cans blocked in h3); the machines behind ran for the 7 seconds of stock that was actually there
(67 cans) and then starved. That is the honest result: **the buffer buys the protection time it was sized
for (2 minutes), not two hours.**

With stock behind the necker (CanInspectionData stopped in h1-h2, so both buffers fill):

| period | necker cans | stock in the two buffers behind | inspection cans | inspection rejects |
| --- | --- | --- | --- | --- |
| h1 | 2,320 | 1,160 + 1,160 | 0 | 0 |
| h2 | 0 | 1,160 + 1,160 | 0 | 0 |
| h3 | 0 | 0 + 0 | 2,312 | 8 |
| h4 | 0 | 0 + 0 | 0 | 0 |
| h5 | 34,601 | 0 + 96 | 32,538 | 1,967 |

The inspection took 2,320 cans in h3 - exactly the 2,320 that were in the two buffers (2,312 accepted + 8
rejected) - then starved for the rest of h4, and the line recovered in h5.

### 10.3 periodMinutes = 5 against periodMinutes = 60

The same three scenarios, the same 10 hours, the same seed:

| scenario | min/period | periods | buffer rows | feeder sheets | press cups | press rejects | cups + rejects | sheets x 6 | palletizer cans | in - out - stock | errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| normal | 60 | 10 | 260 | 57,841 | 345,967 | 899 | 346,866 | 347,046 | 293,100 | 0 | 0 |
| normal | 5 | 120 | 3,120 | 58,605 | 350,569 | 953 | 351,522 | 351,630 | 296,686 | 0 | 0 |
| press stop h3-h4 | 60 | 10 | 260 | 46,862 | 280,452 | 684 | 281,136 | 281,172 | 237,533 | 0 | 0 |
| press stop h3-h4 | 5 | 120 | 3,120 | 46,939 | 280,702 | 836 | 281,538 | 281,634 | 238,333 | 0 | 0 |
| necker stop h3-h4 | 60 | 10 | 260 | 50,231 | 300,491 | 810 | 301,301 | 301,386 | 252,264 | 0 | 0 |
| necker stop h3-h4 | 5 | 120 | 3,120 | 51,378 | 307,366 | 830 | 308,196 | 308,268 | 253,023 | 0 | 0 |

- **material balance**: `sum inflow - sum outflow - stock left` is 0 at both period lengths, in all six runs.
- **no duplication**: every unit a buffer releases is either accepted or rejected by the machine behind it
  (`outflow x factor = accepted + rejected + jam scrap`), worst residual 0.69 units over 10,140
  buffer-periods at both lengths.
- **no loss**: every machine and every buffer has a row in every period (3,120 buffer rows at 5 minutes =
  26 x 120), and no cell is NaN.
- **the totals differ by 1.3 % between the two settings** (350,569 against 345,967 press cups in the normal
  run) because the engine draws its noise once per period and 120 draws are not the same 10 draws. The
  structural identities are exact at both; the per-hour rates agree within that 1.3 %.

### 10.4 Blocked, Starved and Rejected are separate and nothing is counted twice

Where each is written:

| quantity | where |
| --- | --- |
| `Blocked Quantity`, `Blocked Time` | `Core/Simulation.ts`, settle step: `dumped[k] = supply - out - levelEnd`, then `prod[k] = pushed[k] - dumped[k]` and `d["Blocked Quantity"] += dumped[k]` |
| `Starved Time` | `Core/Simulation.ts`, after the settle: `waitMin = period - operating - setup - changeover - blocked - utility`, charged to the **downstream** machine only when its buffer was empty and it took everything in it |
| `Rejected Production` | written by each machine in `Machines/*/Scenarios.ts`, read by the settle as `rejectedDown(k)` and scaled with the settled production in the write-back |

Proof from a run with all three present (press stopped h3-h4, necker stopped h6-h7):

- the buffer's content is fully accounted: `levelStart + inflow = outflow + levelEnd`, worst residual
  **0.000** over 260 buffer-periods - the blocked units are in neither side;
- blocking only happens at a full buffer: 0 buffer-periods with blocking and a buffer that was not full,
  and the 1,145,770 blocked units appear in no inflow and no outflow;
- the buffer releases exactly what the downstream accepted plus what it rejected: worst residual **0.69**
  units;
- rejects never enter a buffer as inflow: `inflow` equals the upstream machine's accepted production,
  worst residual 0.46 units;
- in that run: 1,145,770 units blocked (destroyed at full buffers), 37,276 units rejected (on the reject
  belt), 224 starved minutes (a lost time, not a quantity of material), 5,379,848 units of accepted flow;
- the material balance still closes: 5,195,180 in - 5,178,516 out = 16,663, exactly the stock left.

### 10.5 Every level inside 0..capacity

13 runs, 36,400 buffer-periods (6 scenario runs at both period lengths, the four stoppage runs, the
combined run, and the 10-day and 30-day runs): **0 levels outside 0..capacity**, worst overshoot 0.000,
worst undershoot 0.000. The engine throws if a level leaves its limits (`buffer ... left its limits in
period ...`), so the check is enforced, not only reported.

### 10.6 What these five checks leave open

1. **A two-hour stop of a single machine is not absorbed.** The buffers are sized for the protection times
   of section 4 (2 to 10 minutes of downstream running), so a 2-hour stop blocks the upstream after 2
   minutes and starves the downstream after the stock it holds at that moment. Absorbing 2 hours would
   need a buffer of 34,700 x 120 = 69,400 cans at every connection - a design decision, not a bug, and
   nothing here changes it.
2. **In normal running the buffers sit near 0.** Every can machine is rated 34,700 can/h and follows the
   pace of the one before it, so stock only accumulates when the downstream is slower. The draw-down
   mechanism is proven in 10.1 and 10.2 with stock present.
3. **The press inlet has no buffer at all** (capacity 0, direct transfer): the only stock in front of the
   press is the feeder's 230-sheet stack, 4 minutes of feed.

## 11. The two buffer tables in the workbook

The model now carries everything the two tables need, and the writer puts them in the workbook on every run.
No capacity, no level and no production number changed for this: `minimumLevel` and `id` are read by the
table builder only, never by the engine.

### 11.1 Buffer_Master - sheet `DataBase-Machine`

One row per buffer of the model (26 rows), columns: `Buffer ID`, `Machine Upstream Id`,
`Machine Downstream Id`, `Capacity`, `Initial Quantity`, `Minimum Level`.

- `Machine Upstream Id` / `Machine Downstream Id`: the two machines of the connection written as their
  workbook **id**, never their name: `M-1` ... `M-35`, the id of the `Machine` table and the one
  `Operating_Mode.Machine_ID` already uses. The id comes from the machine's own `Names.ts` (machine k =
  `M-${k+1}`, the same rule `DatabaseTables.ts` checks); nothing is invented, and a machine without an id
  stops the write with an error instead of leaving a name in the column. A workbook written by an earlier
  run still holding `Upstream` / `Downstream` gets those two headers renamed in place (rows kept, no
  second column, no companion table).

- `Buffer ID`: `BUF-01` ... `BUF-26`, the flow order of the `BUFFERS` array (the id is a field of the
  buffer in `main.ts`, not a position computed at write time).
- `Capacity` / `Initial Quantity`: the buffer's own numbers from the model, unchanged.
- `Minimum Level`: a **monitoring** threshold, 10% of the capacity rounded up (`0` for a direct connection,
  which has no storage). The engine never reads it, so it cannot change a level or a production number.

### 11.2 Buffer_Log - sheet `DataBase - Production Daily`

One row per buffer per period (26 x the number of periods: 27,118 rows for a 31-day run at 60 minutes),
columns: `Start`, `End`, `Buffer ID`, `Input`, `Output`, `Current Level`, `Available Space`,
`Buffer Status`.

- `Start` / `End`: the period, Cairo local time, written as a full date-time (the same convention as the
  rest of the production tables).
- `Input` / `Output`: what the upstream machine put in and what the downstream machine took out in that
  period, in the buffer's own unit (sheet / cup / can).
- `Current Level`: the level at the end of the period (the engine's own `levelEnd`).
- `Available Space`: `capacity - Current Level` (0 for a direct connection).
- The numbers are the engine's buffer analysis for that period, not a second calculation.

### 11.3 Buffer Status - how it is computed and what each value means

From the level, the capacity, the minimum level and whether the upstream machine was held back in that
period, in this order:

| Status | Rule | What it means on the floor |
| --- | --- | --- |
| `Direct` | capacity = 0 | the connection has no storage; the two machines are synchronised and the transfer is one-for-one |
| `Blocked` | the upstream pushed units the buffer could not take (`blocked > 0`) | the buffer is full and it is holding the line back: the upstream lost production |
| `Empty` | level = 0 | the downstream machine has nothing in front of it (normal in steady state on a rate-matched line) |
| `Full` | level = capacity | the next unit the upstream pushes will be blocked |
| `Low` | 0 < level < minimum level | the stock is under the monitoring threshold |
| `Normal` | anything else | stock between the minimum and the capacity |

In a 31-day run the log came out as: Empty 12,578, Blocked 4,568, Direct 4,172, Low 2,898, Normal 2,822,
Full 80 rows - every row inside its own rule, every level inside 0..capacity, and `Available Space` equal to
`capacity - Current Level` on all 27,118 rows.
