# V8 - Modifications summary (tin-can line simulation)

## V8 (in place): GENERATED data (invented, with the user's permission) vs data from his Excel

**From his Excel (untouched):** M-1..M-5 machine info, components, M-1..M-3 failure modes / corrective / preventive texts, M-1..M-5 operational-IO notes (the ones that existed), the 66 specifications MS-1..MS-68, the 10 component categories.

**Generated (realistic Arabic engineering text, per machine type) and stored in each machine's Names.ts (DATA):**
- Machine task (M-6..M-35).
- Components with CD-ids and categories for M-6..M-35 (CD-44 onwards).
- Failure modes of M-4..M-35: Component ID, Root Cause, Failure Effect, and the corrective maintenance activity (inside the same failure entry).
- Preventive maintenance of M-4..M-35: Arabic Activity, frequency (from the code) and Component ID.
- Operational-IO notes (M-4..M-35 and the empty ones), Arabic, from the measurement name.

**Generated specifications (Machines/Specifications.ts, marked "// generated"):** MS-60 (Double Feeding Quantity, the missing reference of MO-15) and MS-69..MS-84 for the 16 measurements that had no spec (Gross Production, Chemical Concentration, Solution pH, Rinse Water Conductivity, Ink Consumption, Print Registration Deviation, Lacquer Consumption, Coating Weight, Natural Gas Consumption, Zone Temperature Deviation, False Reject Quantity, Pallets Completed, Air Flow Rate, Dew Point, Cooling Water Flow, Gas Flow Rate). Units come from the code; the min/normal/max stay in the code. All 28 MO rows now have a specId. MS-59 (blank in his Excel) is left as it was.

**Generated spare parts (Machines/SpareParts.ts, ALL generated):** 95 spare parts, which parts each corrective maintenance (CM-x, 243 rows) and each preventive maintenance (PM-x, 175 rows) needs, with quantities. Written to the Excel tables Spare_Parts, Spare_Parts_Corrective_Maintenance and Spare_Parts_Preventive_Maintenance (DataBase-Machine sheet; they were empty placeholders). The purchase / FIFO / cost tables of DataBase-Bills are NOT filled (they hold transactions and prices, not master data).

Edit any generated text freely in Names.ts / SpareParts.ts: the next run rewrites the Excel tables from them. Also: WorkbookWriter no longer adds folder entries to the zip. output/database_issues.json is now empty (every MO has a spec, every link resolves).

## V8 (in place): Failure_Modes Component ID / Root Cause / Effect

- Component ID: the old rows of M-1 and M-2 wrote the component NAME. The builder now turns an exact, unique name of the same machine into its CD-id (12 rows: F-001..F-012). Nothing is invented.
- Only 17 of 177 failure modes (M-1..M-3) have Component ID, Root Cause and Failure Effect text in the Excel data. The others are left empty on purpose; output/database_issues.json lists, per machine, how many failure modes have no text (M-4..M-35). M-4 and M-5 have components but no failure texts; M-6..M-35 have neither components nor failure texts.

## V8 (in place): run time message

- main.ts prints ONE console line when a run finishes: the total time in seconds ("Operating Time : N.N"). Nothing else is printed. It is only printed when main.ts is started directly, not when the tests import it.

## V8 (in place): database data in one place + writing into replace1.xlsm

- Types only changed in Core/Types.ts (MachineData, FailureModeData, ...). The details of each machine now live in its own Names.ts (bottom of the file, `DATA`): machine info, components, failure modes (root cause, effect and the corrective action sit inside the same failure entry), preventive maintenance, IO notes. No separate Data.ts files.
- Machine-independent data: Machines/Specifications.ts (66 specs) and Machines/ComponentCategories.ts. Machines/Registry.ts collects every machine's DATA.
- Core/DatabaseTables.ts builds the 9 tables from scratch on every run (ids and links from the code, texts from Names.ts). Core/WorkbookWriter.ts writes them into the DataBase-Machine sheet of the copy of replace1.xlsm; nothing else in the workbook is touched. The template (Templates/replace1.xlsm) is only read; the copy goes to output/replace1.xlsm.
- main.ts: CONFIG.databaseTemplate / databaseOutput / databaseSheet, and a call after the Excel export. Data problems go to output/database_issues.json (nothing is printed).
- M-1 operating modes now follow the Excel order: Stop = OPM-1, ON = OPM-2.
- Arabic texts exist for M-1..M-5 only; M-6..M-35 are blank on purpose. Known gaps: 28 measurements without a spec, MO-15 points to MS-60 (missing). Pivots need Refresh All in Excel; hidden rows and the saved filter on the sheet are dropped.

## New in V8: 1000-run stress test (tests/fuzz.ts) + 2 bugs found and fixed

`tests/fuzz.ts` runs the generator, the engine, the Validation layer and extra checks (no Excel) over many cases. Every case has its
own seed and its own settings: 1 to 45 days, 0 up to ~4 failures/day and ~2.5 breakdowns/day, PM every 12 h to 336 h or off, other jitter,
event durations, shift limit, minimum gap, cooldown, start dates (incl. near midnight and around the clock-change days), buffers x0.05 to x2,
utilityWeight 0 / 0.5 / 1. The random noise (Math.random) is seeded per case, so any case can be repeated: `node tests/fuzz.ts FIRST LAST log.txt`.
Checks per case: no exception, Validation 0 errors, no NaN / Infinity, no unjustified negative value (temperature / dew point can be negative),
no period across midnight, durations add up to the run length, number of reports = number of periods.

Result: cases 0..1001 (1002 runs in a row) with no error after the two fixes below. The count was restarted from 0 after the fixes.

### Errors found and fixed
1. **Daylight-saving day (Egypt, 24 Apr 2026: the clock jumps from 00:00 to 01:00).** The generator cut midnight every 1440 minutes, so on that
   day periods like 23:09 -> 01:00 crossed midnight. Fix (`scenario_generator.ts`): midnights come from the calendar. Validation
   (`Core/Validation.ts`): the first instant of the next day (00:00, or 01:00 on the jump) counts as the day end, and the "day = 24 h" rule uses
   the real day length (1380 / 1440 / 1500 minutes). The rule itself is unchanged: no period crosses a day, every day closes exactly.
2. **Production with zero operating time.** A machine that was starved almost the whole hour kept 0.00099 min of operating time and 0.6 can,
   rounded to 1 can; the rule "no production when Operating Time = 0" reported an error. Fix (`Core/Validation.ts`): one can of rounding is
   accepted, more than one is still an error.

### Also in V8
- `tests/scenario_tests.ts`: fixed seed per run (the old Scenario 4 check sometimes failed by chance, a ~1 % noise difference). 34 / 34 pass.
- `main.ts`: the old manual PLAN and the useGenerator=false branch are removed, nothing is printed to the console, real errors are thrown.
- The 30-day run (75 failures, 40 breakdowns, utilityWeight 0) still gives Validation 0 errors / 0 warnings.


## Production tables from the simulator (sheet "DataBase - Production Daily")

`Core/ProductionTables.ts` builds the tables from the run (report + scenario timeline), `Core/ProductionWriter.ts` writes them into the output copy
(`output/replace1.xlsm`) after the database tables. One call in main.ts. The template is only read.
- Production_Day (PD-001.., Cairo calendar days, Status Closed), Production_Operating_Modes (POM-00001.., one row per machine per period),
  Production_Operational_IO (PLD-000001.., one row per measurement that has an Operating_Mode_Values row in that mode), Production_Corrective_Maintenance (PF-001..) and
  Production_Preventive_Maintenance (PP-001..) from the scenario timeline. The full month is written: about 36.5k operating-mode rows and 584k IO rows.
- Links: Production Operating Mode = the POM id; Parameter ID = the Operating_Mode_Values id (OMV-x); Operating Mode ID = the machine's OPM id
  (Normal and Failure = ON, Stopped / Breakdown / Corrective / Preventive = Stop).
- New column **State** (Normal / Stopped / Failure / Breakdown / Corrective Maintenance / Preventive Maintenance) in Production_Operational_IO only.
- New column **Hour ID** (H-00..H-23, hour of Start, Cairo time; Failure Time for corrective maintenance) in the 4 production tables.
- The table **Hours** (H-00..H-23) is the user's own table in the template: the code does not create, change or check it. Hour ID values use its ids (H-00..H-23).
- Added columns take the free column next to each table (O, X-Y, AG, AN); nothing was inserted. Pivots / the data model do not see the new columns until they are edited in Excel.
- Shift cells keep the GetShift formula with a cached value (SH-001 06:00, SH-002 14:00, SH-003 22:00). The workbook no longer forces a full recalculation on open
  (it would call the macro 584k times, and show #NAME? with macros off). Press Ctrl+Alt+F9 to recalculate.
- Corrective maintenance rows: Failure Mode ID = the failure/breakdown the maintenance follows (the generator's CM-xxx numbering does not always match its Failure_Modes link). Failure Time, Maintenance Start/End and the preventive start/end are full date-times (not time of day only): a job that crosses midnight gave end < start and broke the Data Model measure Repaire Preventive Time (DATEDIFF). Every row has start <= end.
- The merged range J120:M121 under the old Operating_Modes sample was removed (it sat on top of the new rows).
- Written strings are repeated ids, so the sheet XML is about 345 MB uncompressed; the file is about 32 MB. The first open in Excel is untested and will be slow.
- The writer matches the template's table columns by header name: State / Hour ID that already exist in a table are filled in place, and are appended (when the next column is empty) only if missing. Spacer columns between tables are fine. Styles come from the template's own styles.xml (date-time style for Start/End and maintenance times).
- Template source: main.ts reads output/replace1.xlsm if it exists (the previous run), otherwise Templates/replace1.xlsm. The old rows of the production tables are dropped before the new ones are written (nothing piles up, repeated runs give the same row counts); State / Hour ID already in the table are matched by name. The output file is only a template for the NEXT run, a file saved by Excel works too. Delete output/replace1.xlsm to start again from Templates/.


## Strict schema: the two sheets are his design exactly

`Core/TableSchema.ts` (new) is used by both writers (`Core/WorkbookWriter.ts` for "DataBase-Machine",
`Core/ProductionWriter.ts` for "DataBase - Production Daily"). main.ts calls them with `strict: true`.

- **His columns, his order, his spellings.** A table of the design is rebuilt from his column list: a template column
  that is not in his list is removed (header and cells), a column he has and the template has not is created, and the
  columns are written in his order. A column that survives keeps its own `<tableColumn>` element, so `xr3:uid`,
  `dataDxfId`, `calculatedColumnFormula` and the totals row stay as they are; only its name and position change.
- **Tables that are not in his design are removed** from those two sheets, with their table part, relationship, content
  type and cells (`DropExtraTables`), before anything is written, so the place they free can be used again.
  This is only the two sheets he sent: "DataBase-KPI", "DataBase-Bills", "Test", "Sheet1", "Sheet4" and the sheet names
  are not touched, and neither is any title or label above the tables (rows 1-4 are compared cell by cell in the test).
- **His width may not fit where the template has the table.** The table is then placed at the nearest free place of that
  width on the same header row (`NearestFreeStart`): never over another table, a merged title or a cell. The run says so
  in `output/production_issues.json`. In the shipped template this happens to Machine_Operational_IO, which grows from
  3-4 columns to 7 and moves from X to U.
- **The title of a removed table goes with it.** A title is the merged block just above the header row (`r2 < header row`).
  It is removed, with its text, when it sits over a table his design no longer has (`DropOrphanTitles`); the title of a
  table that still exists is never touched, even when that table got narrower. On the shipped template this removes
  "Operating Mode Values" (Q1:V4) and nothing else.
- `output/production_issues.json` lists every removed column, every removed table and every removed title, so a run can be audited.
- `tests/schema_workbook_test.ts` (new) runs both writers on the shipped template and checks, from the produced file:
  the tables of each sheet are exactly his (name, columns, order, spellings), nothing else is left on them, the values
  are in the columns, and the labels, the sheet names, the KPI sheet and DataBase-Bills are unchanged.

### A removed table leaves nothing behind, and DataBase-KPI is not rebuilt

- **Nothing may keep pointing at a table that was removed.** Deleting the table part is not enough: his workbook is
  a data model (Power Pivot), so the table also has a defined name, a model table and model relationships, and a
  connection made for it. Left behind, Excel opens the file, cannot resolve them and repairs it - which is how
  sheets of his disappeared. `PruneTableRefs` / `PruneConnectionRefs` (Core/TableSchema.ts) remove all of it in the
  same step that removes the table, and every removal is listed in `output/production_issues.json`.
- **DataBase-KPI is his own sheet and is left alone.** When it already holds the tables of his design, with their
  columns, the run writes nothing at all: not the sheet, not its tables, not its cells. Only a sheet that is
  missing a table, or holds one with other columns, is written (his sheet decides the order its tables sit in).
  `output/kpi_report.json` says `skipped: true` when the sheet was left as it was.
- **A table name is never written twice.** Excel renames the second table of the same name to "Name 1"; the KPI
  writer refuses to write a table whose name already exists on another sheet and reports it instead.
