# Queue Handling

This directory contains the live request lifecycle functions.

| Function | Entry point | What it does |
| --- | --- | --- |
| `onFormSubmit(e)` | Installable spreadsheet form submit event | Adds printer lookup formulas in T:U; checks the live roster; queues authorized requests or flags, archives, and emails unauthorized requests |
| `isAuthorizedPrintUser_(email)` | Called by form intake | Reads the current external `Current_Roster` column D; compares trimmed, lowercase emails without caching |
| `onEdit(e)` | Queue status edit | Adds the in-progress timestamp or archives completed/flagged work |
| `processAnyRemainingStatusItems()` | Time-driven recovery | Finalizes completed/flagged rows with a recipient more than one minute after submission A; skips pending/processing rows |
| `cleanupEmptyQueueRows()` | Time-driven cleanup | Deletes queue rows with blank status in K |
| `archiveRowAndSendEmail(...)` | Called by intake, edit, and recovery functions | Appends to Archive, stamps/formulas, emails the requester, then deletes the source row |
| `buildPrintNotification_(...)` | Called by archival | Builds consistent HTML and plain-text emails for completed and flagged requests |

**Data impact:** the archival path moves and deletes queue rows and sends email. The cleanup function deletes blank-status rows. The recovery sweep temporarily changes status to `Processing...`. Read [triggers and operations](../../docs/triggers-and-operations.md) before changing or scheduling these functions.

`QUEUE_SHEET_NAME` is defined in `Code/0-Authorize_Script.js` and currently points to `Form_Responses`. Spreadsheet column assumptions are listed in [spreadsheet contracts](../../docs/spreadsheet-contracts.md).

Intake reads column D of `Current_Roster` in spreadsheet `1Dka0vN0agkMPPL1JIHRnJBXHtxX-r9wUc64YGornzdE` on every submission. Unauthorized requests receive `Flagged` in K and the current `Automation_Tools!C18` value (`Not Currently Authorized User`) in L. Their notification directs students to `eng-vil-lab-gradasst@ncsu.edu` if they think this is an error. Other flags retain lab-assistant instructions; completion emails retain the 72-hour/96-hour pickup policy.

Intake holds the same script lock as edits/recovery. Roster or configuration errors leave K as `Authorization Pending` and fail the trigger without archiving or emailing. Staff must investigate and verify membership before manually setting the appropriate queue status; the sweeper does not retry authorization checks. A blank submitted email stays `Flagged` for staff review and is skipped by recovery.

The archive helper logs internal finalization errors without returning a result or undoing prior effects. A sweep failure can leave `Processing...` for staff review, and retries can duplicate archive/email. Cleanup uses no queue lock and treats blank K alone as grounds for deletion; see [operational caveats](../../docs/triggers-and-operations.md#operational-caveats-in-current-code).
