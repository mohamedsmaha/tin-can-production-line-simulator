# Tin-can production line simulator (V8)

A TypeScript simulator of a tin-can (can-making) line. It builds a 31-day production
scenario, runs it hour by hour, checks the numbers against the line's own rules, and
writes the result into a copy of the Excel workbook that holds the machine database.

## What it does

1. **Scenario generation** - the operating modes, failures, breakdowns, corrective and
   preventive maintenance of every machine, plus shifts, planned stops and the utility
   machines the rest of the line depends on. Each preventive activity runs on its own
   frequency (in days), drawn from the range of its category.
2. **Simulation** - hourly periods across the run: machine states, the buffers between
   machines, production counters (sheets, cups, cans), rejects and stops.
3. **Validation** - material balance, buffer levels, KPI formulas and the workbook schema
   are all checked; anything that does not hold is reported, not silently accepted.
4. **Workbook writing** - writes the database tables and the reports into
   `output/replace1.xlsm`, a copy of `Templates/TinCan-ready-with-macros.xlsm`.

## The line

35 machines cover the can-making process: sheet feeding and cupping, body making,
trimming, necking and flanging, printing and coating (internal and external), inside
baking, inspection, palletizing, and the utilities (air compressor, chillers, exhaust
ventilation, electrical distribution) that the producing machines depend on.

Machine data lives in `Machines/<n>-<Machine>/` - each folder holds its own names,
scenarios, specifications and spare parts.

## The workbook

The template carries 32 tables on four database sheets:

| Sheet | Tables |
| --- | --- |
| `DataBase - Production Daily` | Production_Day, Production_Shifts, Hours, Unit_Step, Production_Operating_Modes, Production_Operational_IO, Production_Corrective_Maintenance, Production_Preventive_Maintenance, Buffer_Log |
| `DataBase-Machine` | Machine, Operating_Mode, Components, Component_Category, Machine_IO_Specifications, Machine_Operational_IO, Failure_Modes, Corrective_Maintenance_Mode, Preventive_Maintenance_Mode, Spare_Parts, Spare_Parts_Corrective_Maintenance, Spare_Parts_Preventive_Maintenance, Buffer_Master |
| `DataBase-Bills` | Spare_Parts_Purchases, labor and external-service costs, spare-part FIFO rows |
| `DataBase-KPI` | KPI, KPI_Parts, KPI_Parameters |

The run adds `Failure_Log` (the 33rd table) and writes the `Line Summary` and
`Line Analysis` sheets.

## Running it

**Before anything else:** the run needs the workbook template
`Templates/TinCan-ready-with-macros.xlsm`. It is **not** in this repository - put your copy of
the template in a `Templates/` folder at the root of the project (the code reads it and writes
the database tables into a copy of it).

Node.js 22.18 or newer - the code runs TypeScript directly, there is no build step.

```bash
npm install     # once
node main.ts    # or: npm start
```

At the end the script opens `output/replace1.xlsm` in the default spreadsheet program.
Set `openOutput: false` in `CONFIG` inside `main.ts`, or run with `LINE_NO_OPEN=1`, to
skip that.

## Outputs (all under `output/`, git-ignored)

| File | What it is |
| --- | --- |
| `output/line_report.xlsx` | the simulation report |
| `output/line_report.json` | the same report as JSON |
| `output/validation.json` | validation result (errors and warnings) |
| `output/replace1.xlsm` | the template with the database tables written into it |
| `output/scenario_timeline.txt` | the generated scenario in readable form |
| `output/database_issues.json` | data problems found in the machine tables |

## Tests

17 test files under `tests/`, each run on its own:

```bash
node tests/scenario_tests.ts
node tests/schema_test.ts
node tests/package_test.ts
# ... and the rest of tests/
```

They cover the scenario generator, the simulation, the buffer system, the KPI tables,
the workbook writer (missing tables, missing columns, table overlap) and the package
integrity of the produced workbook.

## Notes

- `output/`, `node_modules/` and log files are git-ignored.
- The workbook template `Templates/TinCan-ready-with-macros.xlsm` is required to run the
  project but is not part of this repository: without it the script stops before it writes
  anything. It is the workbook the tables are written into.
