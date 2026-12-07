# V4 - Remaining assumptions and missing engineering parameters

All of these are configuration (main.ts) - replace with plant data when available.

1. Buffer capacities (`BUFFERS`): only the feeder buffer (3000) came from the user's files. All others (1000-6000 units) are ASSUMPTIONS sized as a few minutes of line flow; real accumulation lengths are missing. Initial levels default to 0.
2. Cups per sheet = 6 (`UNIT_RATIO`), from the feeder (5,800 sheets/h) and press data; line pace 34,700 cans/h.
3. Utility dependency map: compressor -> 8 air users; electrical -> every flow machine; gas -> pin oven, IBO; exhaust -> ovens and coaters; dryer and cooling water -> no throughput effect. This follows the utility scenario files; a plant single-line diagram would confirm it.
4. Utility adequacy tolerance 3 %, standby energy share 30 % while held back, compressor leak share 12 %, busbar rating 1800 A (same value as the electrical file).
5. Total Production = accepted output; Gross Production = Total + Rejected.
6. Scrap (M-9) and Reject (M-27) conveyors forward the product count; their own running time follows scrap / rejects.
7. Hourly resolution: a buffer of 1,000-6,000 units fills inside one hour at 35,000/h, so blocking shows as a full hour of reduced output. Shorter periods (`periodMinutes`) show the gradual filling.
8. Starvation lost quantity uses the machine's own speed, else its last recorded rate.
9. No ramp-up time constants exist in the data: recovery speed comes from the machines' own equations and the buffer refill.
10. Random noise: each run draws new random values (like V3); tests assert physical relations, not exact numbers.
11. (V7) The scenario generator's numbers are user inputs, not plant data: 75 failures and 40 breakdowns per 30 days, PM weekly (feeder 72 h, press 96 h), jitter 20 %, cooldown 48 h, max 2 events per 8 h shift, min 12 h between faults of one machine, utilities never fail (user choice), faults spread over all machines (coverage + least-fault bias, uniform weights). All are in `production_line_settings.ts`.
11a. (V6) Event durations are ranges drawn per event: failure 30-120 min, breakdown 30-90 min, corrective 45-90 min, preventive 45-75 min. The grid keeps whole minutes; events never start at a fixed clock tick.
11b. (V6) The hourly base grid is kept between events; an hour tick inside an event is removed so the event is one report. Only midnight cuts inside an event (day closure wins). A scenario catalogue is built per distinct period length.
12. (V5) A breakdown always gets corrective maintenance in the next period(s); a failure (degradation) does not force a CM. `randomSeed` fixes the event draw; the per-reading noise stays unseeded (like V3/V4).
