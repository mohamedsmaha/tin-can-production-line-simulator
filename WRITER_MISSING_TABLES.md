# The workbook writer when a production table is missing from the template

Before this change the writer stopped the whole run with
`table <name> not found in the workbook` as soon as one of the production tables was absent from the
template. Now a table that is not there is **created**; every table that is there is still filled by header
name exactly as before. Nothing else in the writer changed.

## What is created

A real Excel table (a table part in `xl/tables/`, not a block of cells):

- **columns**: the columns the builder produces, in the builder's order, written as `<tableColumn>` entries
  and as the header row cells - the same header names the code emits, so a later run matches them by name;
- **header row**: written in the same style the existing production tables use for their headers;
- **the table part**: `xl/tables/table<N>.xml` with the next free table id, declared in
  `[Content_Types].xml`, linked from the sheet's relationship file, and listed in the sheet's
  `<tableParts>` (the count is bumped). Without those four pieces Excel reports the file as corrupt, so all
  four are written together;
- **the name**: the builder's table name, cleaned to a legal Excel table name (characters other than
  letters, digits, `_`, `.` and `\` become `_`; a name that starts with a digit, or that looks like a cell
  reference, gets a leading `_`) and made unique against the table names already in the workbook.

## Where it is placed

To the **right of everything the sheet uses**: the first free column after the last used column (existing
tables, every other cell, and every merged range) plus two empty columns, on the **header row of the
existing production tables** (row 5 in the current template). Two tables created in the same run sit two
columns apart.

Why columns and not rows: the sheet grows downward with every run (a 31-day run writes 584,080 IO rows, a
10-day run 5,605). A table placed under the data would be run over by the next longer run; a table placed
to the right of the last used column cannot be, because the column position is fixed by the tables'
definitions, which change far less often.

## What is not touched

- the sheet's other content: cells, merged ranges, formulas, styles, the Hours table, the other tables'
  own rows - nothing is deleted or moved;
- the existing production tables: filled by header name, and a column the template lacks still takes the
  free column right after the table (unchanged behaviour);
- the workbook's other sheets.

## What can still go wrong (stated, not hidden)

1. **A column appended later can reach a created table.** If a future run has to append a column to a table
   whose right neighbour is a created table's first column, the writer refuses (`canAppend` finds a
   non-empty column) and stops with its usual message instead of overwriting. Two empty columns of gap make
   that unlikely but not impossible.
2. **The created table has no calculated columns and a fixed style** (`TableStyleMedium2`). If the plant's
   other tables use calculated columns or a house style, the created one does not inherit them.
3. **Sheet protection is not checked.** This template's production sheet is not protected; a protected sheet
   would still get the table written at file level, but Excel may refuse to show it until the sheet is
   unprotected.
4. **Charts and pictures are not considered.** They float over cells rather than occupying them, so a table
   placed under one is valid, only visually underneath it.
5. **A missing required *column* is still fatal when the neighbouring column is occupied.** That is the
   existing behaviour and it is deliberate: the writer cannot invent a column position that is already
   taken. The message names the table, the column and the cell that is in the way.

## How it is tested

`node tests/writer_create_test.ts`: takes the workbook of a normal run, removes two production tables
completely (part, relationship, `tableParts` entry, content-type override and their rows), runs the real
writer, and checks that both are created with the right columns, the right header row, their own part,
relationship, content type and `tableParts` entry, and no overlap with any table, merged range or used
column of that sheet. The result opens in LibreOffice, which reads both back as tables
(`Production_Corrective_Maintenance`, `Production_Preventive_Maintenance`).

# A missing COLUMN in a table that does exist

Same rule as a missing table: it is created, the run does not stop, and nothing of the user's is written
over. Where the column goes depends on the space next to the table.

## 1) There is room: the column goes inside the table

The columns the builder has and the template's table does not are appended at the end of the table, in the
builder's order: the header cells are written with the same header style the table already uses, the rows
are filled by header name like every other column, and the table's `ref` (and its `autoFilter` and its
`<tableColumn>` list) is widened to cover them. The column next to the table counts as free only when

- no cell in it (at or below the header row) holds anything,
- it is not inside another table **of this sheet** (a table on another sheet says nothing about this one),
- it is not inside a merged range.

A column that is only *empty* but belongs to another table's range is not free: widening into it would put
two tables on the same cells.

## 2) There is no room: a companion table, on the right of the sheet

When the columns cannot be appended, they are written into a companion table named `<table>_Extra`, created
with the same machinery as a missing table:

- **placement**: to the right of everything the sheet uses (two empty columns after the last used column),
  on the same header row as the production tables;
- **columns**: the table's own first column (the ID) and then the missing columns, in the builder's order;
- **rows**: the same rows as the table - row 6 of the companion is row 6 of the table, so the two are
  joined by ID without any lookup key to maintain;
- **naming**: `<table>_Extra`, cleaned to a legal Excel table name and made unique in the workbook;
- **reuse**: a companion created by an earlier run is found by name and written again, never created twice;
- **no stale copy**: if the table later gets the column (the user adds it, or a column next to it becomes
  free), the companion is no longer written and its generated rows are cleared; the note in
  `output/production_issues.json` says so and that the empty table can be deleted.

In the current template this happens for `Production_Operating_Modes`: it has 6 columns and the IO table
starts in P, so `State`, `Session` and `Hour ID` go to `Production_Operating_Modes_Extra` (AP5:AS…), while
`Production_Corrective_Maintenance` gets its missing `Hour ID` inside the table at AG, because AG is free.

## 3) What is reported

`output/production_issues.json` gets one line per case, naming the table, the columns, where they went and
how the companion is joined to the table. Nothing about this is silent.
