# Spreadsheet contracts

The script uses fixed sheet names and column positions. These are code assumptions, not a generated schema. Verify the live spreadsheet's headers before changing a sheet or column.

## Sheets

| Sheet | Used by | Assumptions |
| --- | --- | --- |
| `Form_Responses` | Queue handlers | Queue sheet configured by `QUEUE_SHEET_NAME`; row 1 is header; columns A, C, K, M, O, T:W are used by workflow code |
| `Archive` | Archiving and reporting | Row 1 is header; full queue snapshots are appended; A:V is the duplicate key; W receives finalization time; Z:AD receive duration formulas; reporting reads A, C, G, K, M, O, V, and W |
| `Automation_Tools` | Intake, reporting, email, and utility controls | Assistant names A5 down; project types B5 down; reasons C5 down; C18 authorization reason; G5 academic priority (`ON`, `OFF`, configured `PROCESSING` label); I5 scheduled priority shutoff; G7 inventory sort (`ON`, `OFF`, `PROCESSING...`) |
| `Current_Roster` (separate spreadsheet) | Form intake authorization | Column D contains authorized email addresses; all used rows are read on each submission, without caching; blank addresses never match |
| `Current Printer Information` | Form formulas and printer reporting | Printer data begins at A:C; A8 downward is the printer list for wear counts |
| `Current_Filament_Inventory` | Sorter and student inventory publisher | Row 7 is the header; rows 8 onward are records; A is name/sort key, B stock, D notes; sorting moves all used columns together |
| `Dashboard_Data_Link` | Reporting functions | Assistant table A:E; printer counts G:H; start/end-hour distribution J:L; top requestors N:Q; flag reason counts S:T; project-type totals V:Y; monthly requests AA onward; timing distributions AA:AK from row 16; timing summaries AQ:AT |
| `Users` | Top requestor report | Column A contains email and B display name; row 1 onward is read as lookup data |
| `Live View` (separate spreadsheet) | Data publishing | Queue projection uses A:B from row 2; available filament names use D from row 13 |
| `Print_Queue_Data` (separate spreadsheet) | Data publishing | Entire contents are replaced by values from `Dashboard_Data_Link` on each run |

## Data publishing contracts

- `publishLiveQueueView()` reads `Form_Responses` columns D and K separately from row 2 and maps matching indexes to target A:B. Part names use rich text to remain literal. It clears stale rows when the source queue shrinks. There is no queue lock around the two reads, so concurrent row movement can disrupt their alignment.
- `publishStudentFilamentInventory()` reads `Current_Filament_Inventory` columns A, B, and D from row 8. It publishes column A when B is greater than 100 and D contains neither `Ignore in Student View` nor `Special Filament Request`; results replace the target sheet's D column block beginning at row 13.
- `publishPrintQueueData()` reads the used `Dashboard_Data_Link` rectangle from A1, including blank cells within it. It clears all contents in the target `Print_Queue_Data` sheet, then writes the source values from A1. It expands the target sheet when needed and preserves its formatting.
- The Live View publishers clear only their assigned output columns. Their target spreadsheet ID is configured in `Code/Data_Publishing/Publish_Live_Queue_View.js`; the dashboard publisher's target spreadsheet ID is configured in `Code/Data_Publishing/Publish_Print_Queue_Data.js`.
- The account that runs a publisher must have edit access to its target spreadsheet and authorize cross-spreadsheet Sheets access through `authorizeScript()`.

Publishers clear before writing and do not provide transactional replacement or a reporting-completion dependency. `authorizeScript()` opens the Live View destination and roster; it does not open the separate `Print_Queue_Data` destination.

## Queue and archive columns referenced in code

| Column | Current use |
| --- | --- |
| A | Form submission timestamp; archive elapsed-time formulas use it |
| C | Requester email |
| G | Requested project type |
| K | Queue status (`Authorization Pending`, `In Queue`, `In Progress`, `Completed`, `Flagged`, or `Processing...`) |
| L | Flag reason |
| M | Printer name; lookup/reporting input |
| O | Assistant name for assistant metrics |
| T:U | Printer lookup formulas on form submission |
| V | In-progress timestamp, set when status is changed to `In Progress` |
| W | Archive timestamp, written when a request is finalized as `Completed` or `Flagged`; request completion distribution reads W |
| Z:AD | Archive duration formulas |

The archive function appends the queue row data as provided by its caller, then writes W and Z:AD. `onEdit(e)` writes V only when status becomes `In Progress`; it does not write V for a request directly changed to `Flagged`. Keep queue and archive row layouts compatible with this behavior.

## Academic priority contract

While G5 is enabled, complete physical rows below header row 1 are moved so column G matching `Academic/Club Project` (trimmed, case-insensitive) comes first, then all other project types. Within each group, valid Date values in A determine FIFO, with current order breaking equal timestamps. All nonblank-status rows participate, including in-progress/final-status rows still present; the utility does not change their workflow state. Any blank K defers the queue; invalid A aborts before movement.

I5 displays the scheduled six-calendar-month shutoff while ON; edits are restored from script properties. OFF clears I5 and the stored deadline, including after automatic expiration. Actual stop time remains in I5's note. Properties also retain enabled state, policy version, errors, and pending notices. See [controls and setup](academic-priority.md). OFF stops subsequent movement without restoring global FIFO; re-enabling creates a fresh deadline.

## Intake authorization and notifications

- The roster spreadsheet ID is `1Dka0vN0agkMPPL1JIHRnJBXHtxX-r9wUc64YGornzdE`, configured in `Code/Queue Handling/Check_User_Authorization.js`. Its `Current_Roster` column D is compared against `Form_Responses` C using exact email matches after trimming and lowercasing. No email aliases are inferred.
- A matching email enters `In Queue`. An unmatched or blank email receives `Flagged` in K and the current nonblank value of `Automation_Tools!C18` in L. Requests with an email address are immediately archived/notified; a blank address remains flagged for staff review.
- While intake checks membership, K is `Authorization Pending`. Roster-access errors, a missing roster/tools sheet, or blank C18 leave that status intact and fail the trigger. These requests require staff review and are neither deleted by blank-status cleanup nor picked up by the final-status recovery sweep.
- Completed and flagged emails have HTML and equivalent plain-text bodies. Flags matching the current C18 reason include `eng-vil-lab-gradasst@ncsu.edu` as the contact for suspected authorization errors. Other flag reasons come from C5:C, with a generic review message for unlisted reasons. All sheet text is escaped before insertion into HTML.

## Dashboard output ownership

The logging functions write separate blocks: A:E assistants, G:H printers, J:L hours, N:Q requesters, S:T reasons, V:Y project totals, AA onward monthly requests in rows 1–13, and timing from row 16. Timing uses AA:AK distributions and AQ:AT summaries; it also clears legacy AL:AO from row 16 through at least row 115. Keep unrelated data outside those clear ranges.

Flag reasons retain nonempty configuration entries, including duplicates, and match K/L exactly. Project types are trimmed and deduplicated before matching Archive G, with lifetime totals and current academic-year counts from A. Runtime-local dates choose month membership, while monthly labels use the spreadsheet timezone; align those settings. Assistant names match case-insensitively without trimming; status comparisons generally require exact labels. The top-ten flagged count instead uses a case-sensitive `Flagged` substring.

## Timing-report measures

`updateTimeDelayAnalysis()` calculates elapsed hours from actual timestamp values and excludes each invalid/missing/reversed timestamp pair from its corresponding measure. Other valid measures from that row can remain. Individual samples are rounded before binning and summary aggregation. Distributions use up to ten regular bins and an optional high-IQR overflow bin; empty distributions show `No data`, while empty summary groups show `No Uses`.

| Measure | Eligible archive rows | Duration |
| --- | --- | --- |
| Submission to in progress | Any status with A and V | V - A |
| Submission to flagged | `Flagged` with A and W | W - A |
| Submission to completed | `Completed` with A and W | W - A |
| In progress to completed | `Completed` with V and W | W - V |
| Completed duration by printer/type | `Completed` with V and W | W - V |
| Overall completed/flagged finalization | Matching final status with A and W | W - A |

## Destructive or reordering operations

- `cleanupEmptyQueueRows()` deletes rows when K is blank, even if other cells on those rows contain values.
- `removeDuplicateArchiveRows()` deletes rows considered duplicates across A:V.
- `archiveRowAndSendEmail()` appends to Archive, sends an email, and deletes the source queue row.
- `sortCurrentFilamentInventory()` reorders rows 8 onward using A as the key. It does not delete rows, but any separate references that depend on fixed row positions should be reviewed.
- `runAcademicPrioritySweep()` moves complete queue rows under the queue script lock; it leaves the header fixed. Delayed event row coordinates and unlocked maintenance/publishing still require coordination.

Use a copy of the spreadsheet to validate changes to row operations.

Duplicate removal receives the complete used range, including row 1; header exclusion/validation is not implemented. W and later columns do not distinguish duplicate candidates. Destructive utilities do not validate header labels, and these positional contracts do not establish the live data-validation rules.
