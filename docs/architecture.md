# Architecture and workflows

## Runtime model

This repository contains Google Apps Script JavaScript files. In Apps Script, these files are combined into a shared project namespace; a function can call another function defined in a different source file. The spreadsheet is both the input store and the destination for workflow state, archive records, and dashboard output. `Code/0-Authorize_Script.js` defines the queue sheet name and includes an authorization helper.

## Request lifecycle

1. A form response appears on the queue sheet (`Form_Responses`). Under a script lock, `onFormSubmit(e)` writes printer lookup formulas to T and U and reads the current external `Current_Roster` column D. Authorized email addresses enter `In Queue` in K. Other requests receive `Flagged` in K and the reason from `Automation_Tools!C18` in L, then go directly through archival and notification. Roster/configuration failures leave `Authorization Pending` for staff review; blank emails stay flagged without sending mail.
2. A lab assistant changes status in K. `onEdit(e)` filters for edits on the configured queue sheet and status column.
3. For `In Progress`, the handler normalizes the status label and sets the in-progress timestamp in V if it is empty.
4. For `Completed` or `Flagged`, `archiveRowAndSendEmail(...)` builds a notification, appends the row to `Archive`, sets the completion timestamp in W, writes formulas in Z:AD, sends HTML and plain-text email, and deletes the source row. All notifications share a layout; authorization flags include the graduate-assistant contact, other flags refer students to lab assistants, and completion emails explain pickup.
5. `processAnyRemainingStatusItems()` is a scheduled recovery path for completed/flagged rows older than one minute. It uses a script lock and marks a candidate `Processing...` before attempting the archive operation.
6. `cleanupEmptyQueueRows()` removes queue rows whose K status cell is blank.

The exact trigger types and installed trigger configuration are not stored in this repository. See [triggers and operations](triggers-and-operations.md).

## Reporting and utility functions

`runLoggingUpdates()` runs seven dashboard writers in sequence. Each writer refreshes only its own block (see spreadsheet contracts). `sortCurrentFilamentInventory()` lives in `Code/Queue_Utils` and sorts full inventory rows from row 8 onward by column A. A separate installable edit handler, `onAutomationToolsEdit(e)`, runs it when a user changes `Automation_Tools!G7` to `ON`, showing `PROCESSING...` while running and resetting to `OFF` afterward.

`removeDuplicateArchiveRows()` is a separate archive maintenance function. It removes duplicate rows using A:V as the comparison key.

## Locks and failures

The Automation_Tools handler uses a separate document lock with `tryLock(0)` and never acquires the queue's script lock. Duplicate utility executions return immediately; the live G7 value is rechecked after acquiring the lock. Utility errors reset G7 to `OFF`, release the lock, and propagate to trigger Executions. This isolates optional maintenance from queue locking; Apps Script has no configurable execution priority. An interrupted execution can leave the processing label; confirm it has ended before resetting G7 manually.

`onFormSubmit`, `onEdit`, and the recovery sweep use `LockService.getScriptLock()` to reduce concurrent modifications. The recovery path uses `tryLock(5000)`; if it cannot acquire the lock, it returns without processing. Intake and `onEdit` wait up to 30 seconds; intake releases its lock and propagates roster/configuration failures, while `onEdit` logs caught errors. The archive function also catches and logs errors internally, so callers do not receive a thrown error when its internal work fails. Review these failure semantics when changing retry or notification behavior.

## Data flow sketch

```text
Google Form -> Form_Responses -> onFormSubmit -> live roster check
                                  |             | unauthorized
                                  |             +--> Archive + email
                                  |
                           assistant edits K
                                  v
                                onEdit -------> Archive + email
                                  ^                  ^
                                  |                  |
                   scheduled recovery sweep --------+

Archive -> runLoggingUpdates -> Dashboard_Data_Link
Automation_Tools (C5:C) + Archive (K:L) -> updateFlagReasonCounts -> Dashboard_Data_Link (S:T)
Current_Filament_Inventory -> sortCurrentFilamentInventory
Archive -> removeDuplicateArchiveRows

Form_Responses (D, K) -> publishLiveQueueView -> separate Live View (A:B)
Current_Filament_Inventory -> publishStudentFilamentInventory -> separate Live View (D13:D)
Dashboard_Data_Link -> publishPrintQueueData -> separate Print_Queue_Data (all contents)
```
