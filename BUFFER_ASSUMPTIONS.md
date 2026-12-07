# V8 - Buffer system: documented assumptions and missing parameters

Nothing in this list is factory data unless it says so. Every item is configuration in `main.ts` (`BUFFERS`)
or `Core/Simulation.ts` and can be replaced with plant data without touching the engine.

## A. Assumed (chosen by me, not measured)

1. **The protection time of each buffer** - the minutes of downstream running the capacity is sized for.
   Used: 2.0 min for the machine-to-belt connections, 1.5 min for the two short belts (trimmer, inspection),
   3.0 min before the printer, 5.0 min before the washer, the pin oven and the inside bake oven, 10.0 min for
   the main accumulation conveyor before the palletizer. The reason for each is in `BUFFER_DESIGN.md`
   section 3. Real values would come from the stops each machine actually takes.
2. **Every capacity follows from A.1** (`capacity = downstream rate x protection minutes`, rounded to 10).
   The only capacity that comes from the user's own files is the feeder buffer (230 sheets, the sheet stack).
   None of the 26 capacities is presented as factory data.
3. **The unit of each buffer**: `sheet` for the two connections at the front, `cup` for the press outlet,
   `can` for everything after the bodymaker. The unit is carried on every buffer row (`unit`) so a level is
   never quoted without its unit.
4. **The conversion factor**: 6 cups per sheet, and only on `SheetTransferConveyorData -> CuppingPressData`.
   It is the `UNIT_RATIO` already in the engine (`main.ts`) and it is exact: 57,841 sheets became 347,046 cups
   in the 10-hour run, 6.000 cups per sheet, no loss. Every other connection is 1:1 (can to can).
5. **The kind of each connection**: `accumulation` where there is real storage, `direct` where the transfer
   is synchronous (capacity 0). Four connections are direct: sheet belt -> press, washer -> discharge belt,
   pin oven -> discharge belt, inside bake oven -> discharge belt.
6. **Initial levels are 0** at the start of a run: the line starts empty. A plant run usually starts with the
   line full; that would change the first periods only.
7. **Blocked production is not scrap.** It is recorded as `Blocked Quantity` and `Blocked Time` on the
   machine that was held back, and it is never counted as a reject or added to the good-product flow.
8. **Starvation quantity** uses the machine's own speed for the period; if the machine did not run at all,
   its last recorded rate. The lost quantity is reported, not invented into production.
9. **A machine whose upstream has stopped runs at its own `CAPACITY_RATE`** (34,700 x 1.05 = 36,435 can/h for
   the can machines) and is limited by what the buffer in front of it holds. This is the assumption that makes
   the buffer a real intermediary; it replaces the old behaviour in which the machine stopped with its upstream.
   It was applied to 11 machines (`5, 7, 10, 12, 14, 16, 19, 20, 23, 25, 29`).
10. **A utility that is running but reports no flow counts as unloaded (`adequacy = 1`), not as no supply.**
    The air compressor returns 0 flow below its minimum load; read as "no supply" it stopped every air user the
    moment the press stopped. Only a stopped utility gives `adequacy = 0`.
11. **A machine's rejects are consumed from the buffer in front of it**, in the same proportion as its accepted
    output, and are 0 when it produced nothing. Without this the rejects' worth of material stayed in the buffer
    for ever and blocked the machine in front of it.

## B. Missing parameters (the model needs them from the plant)

1. **Real accumulation length of each conveyor** (metres, can pitch, single or multi-lane). This is what would
   replace A.1/A.2 with measured capacities.
2. **The real stop pattern of each machine** (how often it stops, for how long, and whether it clears itself).
   The protection times should be sized from these, not from judgement.
3. **Real jam and scrap rates per machine.** The engine uses `scrapPerJam` (3 units per jam) as a fixed
   conversion; the plant's actual jam rate and the units lost per jam are unknown.
4. **The feeder's real speed setting.** This is the one number that decides the line's pace: the feeder's
   `Actual Production Speed` is a random 4,800-5,800 sheet/h (28,800-34,800 cup/h at the press) against a
   34,700 can/h line, while its nominal is 7,000 sheet/h (42,000 cup/h). The measured 10-day run gives the
   press 34,836 cup/h and 0.04 % blocking, so the line runs at the feeder's setting, not at the press's
   42,000. The plant's real feeder setting settles whether the press has 21 % headroom or is trimmed.
5. **Buffer state at shift start** (empty, partly full, full) and whether the line is stopped between shifts.
6. **Transfer times between machines** (the time a can takes to travel a conveyor). The model treats the
   transfer as instantaneous within a period; at 60-minute periods this is invisible, at 5-minute periods it
   is not.
7. **Speed variation inside a period.** The engine works in whole periods; a machine that varies within the
   hour is averaged. Real speed variation is what the protection time is meant to absorb, so this is the
   parameter that most affects whether the capacities above are right.

## C. Limits of the current implementation (documented, not fixed)

1. A single stoppage is now carried by the buffer (the machines after it keep running from the stock), but two
   or more machines stopping in a row leave a gap in the inflow that no buffer can fill. The material between
   them is still conserved and consumed in order.
2. A buffer drains after a recovery only while the downstream machine can outrun the upstream one; the
   machines are rate-matched at 34,700 can/h.
3. A conveyor derives its pace from the upstream machine's production divided by its operating time, so a
   degraded machine that runs fewer minutes can look faster to its conveyor and the buffer behind it can fill
   instead of draining.
4. Periods are whole minutes and the run is hourly by default; a buffer of 1,160 cans fills in two minutes at
   34,700 can/h, so with 60-minute periods blocking appears as a whole period of reduced output. Shorter
   `periodMinutes` shows the gradual filling.
