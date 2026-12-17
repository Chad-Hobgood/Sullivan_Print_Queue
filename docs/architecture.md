# Architecture and workflows

## Runtime model

This repository contains Google Apps Script JavaScript files. In Apps Script, these files are combined into a shared project namespace; a function can call another function defined in a different source file. The spreadsheet is both the input store and the destination for workflow state, archive records, and dashboard output. `Code/0-Authorize_Script.js` defines the queue sheet name and includes an authorization helper.

## Request lifecycle

1. A form response appears on the queue sheet (`Form_Responses`). Under a script lock, `onFormSubmit(e)` writes printer lookup formulas to T and U and reads the current external `Current_Roster` column D. Authorized email addresses enter `In Queue` in K. Other requests receive `Flagged` in K and the reason from `Automation_Tools!C18` in L, then go directly through archival and notification. Roster/configuration failures leave `Authorization Pending` for staff review; blank emails stay flagged without sending mail.
2. A lab assistant changes status in K. `onEdit(e)` filters for edits on the configured queue sheet and status column.
3. For `In Progress`, the handler normalizes the status label and sets the in-progress timestamp in V if it is empty.
4. For `Completed` or `Flagged`, `archiveRowAndSendEmail(...)` builds a notification, appends the row to `Archive`, stamps finalization time in W, writes formulas in Z:AD, sends email, and deletes the source row. Partial failure is not rolled back.
5. `processAnyRemainingStatusItems()` recovers final-status rows more than one minute after submission A, with a nonblank recipient. It uses a script lock and marks a candidate `Processing...` before archival; it does not retry pending authorization or existing processing rows.
6. `cleanupEmptyQueueRows()` removes queue rows whose K status is blank after trimming, regardless of other data, without taking the queue lock.

The code preserves spreadsheet row order for display but does not enforce FIFO dispatch or a complete transition state machine. Lab assistants can finalize any eligible row.

The exact trigger types and installed trigger configuration are not stored in this repository. See [triggers and operations](triggers-and-operations.md).

## Reporting and utility functions

`runLoggingUpdates()` runs seven dashboard writers in sequence and stops on the first thrown failure. Each writer owns a block defined in [spreadsheet contracts](spreadsheet-contracts.md#dashboard-output-ownership). A separate `onAutomationToolsEdit(e)` handler sorts complete inventory rows below row 7 when `Automation_Tools!G7` changes to `ON`; its control sequence is `ON` -> `PROCESSING...` -> `OFF`.

`removeDuplicateArchiveRows()` separately removes matching Archive rows using A:V as the comparison key. It does not use the archive writers' script lock.

## Locks and failures

The Automation_Tools handler uses a separate document lock with `tryLock(0)` and never acquires the queue's script lock. Duplicate utility executions return immediately; the live G7 value is rechecked after acquiring the lock. Utility errors reset G7 to `OFF`, release the lock, and propagate to trigger Executions. This isolates optional maintenance from queue locking; Apps Script has no configurable execution priority. An interrupted execution can leave the processing label; confirm it has ended before resetting G7 manually.

`onFormSubmit`, `onEdit`, and the recovery sweep use `LockService.getScriptLock()` to reduce concurrent modifications. The recovery path uses `tryLock(5000)`; if it cannot acquire the lock, it returns without processing. Intake and `onEdit` wait up to 30 seconds; intake releases its lock and propagates roster/configuration failures, while `onEdit` logs caught errors. The archive function also catches and logs errors internally, so callers do not receive a thrown error when its internal work fails. Review these failure semantics when changing retry or notification behavior.

## External projections

Queue D/K becomes `Live View` A:B; qualifying inventory names become `Live View` D13 down; dashboard values replace the separate `Print_Queue_Data` sheet. Publishers do not share queue/reporting locks, and reporting/publishing schedules do not enforce completion order. See [publishing contracts](spreadsheet-contracts.md#data-publishing-contracts) for exact reads, filters, and destination ownership.
