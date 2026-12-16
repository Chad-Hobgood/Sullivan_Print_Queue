# Spreadsheet contracts

The script uses fixed sheet names and column positions. These are code assumptions, not a generated schema. Verify the live spreadsheet's headers before changing a sheet or column.

## Sheets

| Sheet | Used by | Assumptions |
| --- | --- | --- |
| `Form_Responses` | Queue handlers | Queue sheet configured by `QUEUE_SHEET_NAME`; row 1 is header; columns A, C, K, M, O, T:W are used by workflow code |
| `Archive` | Archiving and reporting | Row 1 is header; A:V are copied/used for duplicate comparison; W receives the final archive time for completed or flagged requests; Z:AD receive duration formulas; reporting reads A, C, G, K, M, O, V, and W |
| `Automation_Tools` | Intake, assistant metrics, email, and utility controls | Assistant names begin in A5; accepted project types begin in B5:B; flag reasons begin in C5:C; C18 is the authorization rejection reason (`Not Currently Authorized User`); G7 is the inventory sort dropdown (`ON`, `OFF`, `PROCESSING...`) |
| `Current_Roster` (separate spreadsheet) | Form intake authorization | Column D contains authorized email addresses; all used rows are read on each submission, without caching; blank addresses never match |
| `Current Printer Information` | Form formulas and printer reporting | Printer data begins at A:C; A8 downward is the printer list for wear counts |
| `Current_Filament_Inventory` | Inventory sorter | Row 7 is the header; rows 8 onward are records; column A is the ascending sort key; rows are sorted across the used columns together |
| `Dashboard_Data_Link` | Reporting functions | Assistant table A:E; printer counts G:H; start/end-hour distribution J:L; top requestors N:Q; flag reason counts S:T; project-type totals V:Y; monthly requests AA onward; timing distributions AA:AK from row 16; timing summaries AQ:AT |
| `Users` | Top requestor report | Column A contains email and B display name; row 1 onward is read as lookup data |
| `Live View` (separate spreadsheet) | Data publishing | Queue projection uses A:B from row 2; available filament names use D from row 13 |
| `Print_Queue_Data` (separate spreadsheet) | Data publishing | Entire contents are replaced by values from `Dashboard_Data_Link` on each run |

## Data publishing contracts

- `publishLiveQueueView()` reads `Form_Responses` columns D and K from row 2, preserves their row alignment, and replaces the target sheet's A:B projection beginning at row 2. It clears stale rows when the source queue shrinks.
- `publishStudentFilamentInventory()` reads `Current_Filament_Inventory` columns A, B, and D from row 8. It publishes column A when B is greater than 100 and D contains neither `Ignore in Student View` nor `Special Filament Request`; results replace the target sheet's D column block beginning at row 13.
- `publishPrintQueueData()` reads the used `Dashboard_Data_Link` rectangle from A1, including blank cells within it. It clears all contents in the target `Print_Queue_Data` sheet, then writes the source values from A1. It expands the target sheet when needed and preserves its formatting.
- The Live View publishers clear only their assigned output columns. Their target spreadsheet ID is configured in `Code/Data_Publishing/Publish_Live_Queue_View.js`; the dashboard publisher's target spreadsheet ID is configured in `Code/Data_Publishing/Publish_Print_Queue_Data.js`.
- The account that runs a publisher must have edit access to its target spreadsheet and authorize cross-spreadsheet Sheets access through `authorizeScript()`.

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

## Intake authorization and notifications

- The roster spreadsheet ID is `1Dka0vN0agkMPPL1JIHRnJBXHtxX-r9wUc64YGornzdE`, configured in `Code/Queue Handling/Check_User_Authorization.js`. Its `Current_Roster` column D is compared against `Form_Responses` C using exact email matches after trimming and lowercasing. No email aliases are inferred.
- A matching email enters `In Queue`. An unmatched or blank email receives `Flagged` in K and the current nonblank value of `Automation_Tools!C18` in L. Requests with an email address are immediately archived/notified; a blank address remains flagged for staff review.
- While intake checks membership, K is `Authorization Pending`. Roster-access errors, a missing roster/tools sheet, or blank C18 leave that status intact and fail the trigger. These requests require staff review and are neither deleted by blank-status cleanup nor picked up by the final-status recovery sweep.
- Completed and flagged emails have HTML and equivalent plain-text bodies. Flags matching the current C18 reason include `eng-vil-lab-gradasst@ncsu.edu` as the contact for suspected authorization errors. Other flag reasons come from C5:C, with a generic review message for unlisted reasons. All sheet text is escaped before insertion into HTML.

## Dashboard output ownership

The logging functions write fixed column blocks. `updateAssistantMetrics()` clears only its A:E output; the other writers refresh only G:H, J:L, N:Q, S:T, V:Y, and AA onward. Flag reason counts include one row for each nonblank current reason in `Automation_Tools` C5:C and count `Archive` rows where K is `Flagged` and L exactly matches that reason. Project-type counts include one row per current `Automation_Tools` B5:B entry, count matching `Archive` G values, and split request counts into the current academic year (August through July) using Archive A. Time-delay analysis owns AA:AK from row 16 and AQ:AT, and measures V only as an in-progress timestamp; its W-based finalization durations include both completed and flagged archive rows. Keep unrelated dashboard data outside these owned blocks.

## Timing-report measures

`updateTimeDelayAnalysis()` calculates elapsed hours from actual timestamp values, ignores rows that are missing a required timestamp or have timestamps in reverse order, and rounds displayed values to whole hours. Its distributions are dynamically sized from their data range. When the standard high IQR outlier threshold identifies large values, those values are grouped into a final `> x hrs` bin rather than extending the ordinary range.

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

Use a copy of the spreadsheet to validate changes to row operations.
