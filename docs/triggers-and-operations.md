# Triggers and operations

The source contains event handlers and utilities. Academic priority includes a setup function for its two triggers; other trigger configuration remains manual. The actual installed inventory is not recorded here. Confirm existing triggers before adding, removing, or replacing them, and avoid duplicates.

## Functions by invocation style

| Function | Intended invocation | Operational effect |
| --- | --- | --- |
| `authorizeScript()` | Manual, once per account as needed | Requests email/Sheets authorization; opens Live View destination and roster, but not the separate reporting destination |
| `onFormSubmit(e)` | Installable spreadsheet form submit event with event object | Sets formulas; checks live roster membership; queues authorized submissions or flags, archives, and emails unauthorized submissions |
| `onEdit(e)` | Installable spreadsheet edit event with event object | Handles ranges starting in queue K; stamps V for `In Progress`, or finalizes completed/flagged rows |
| `onAutomationToolsEdit(e)` | Separate installable spreadsheet edit event | Responds only to a single-cell edit of `Automation_Tools!G7` to `ON`; shows `PROCESSING...`, sorts inventory, resets to `OFF` |
| `setupAcademicPriority()` | Manual, as the automation owner | Installs this owner's G5/I5 edit monitor and one-minute priority sweep, initializes notes, and sends a setup email |
| `onAcademicPriorityEdit(e)` | Separate installable spreadsheet edit event | Reconciles G5/I5 control changes and sends change notices |
| `runAcademicPrioritySweep()` | One-minute trigger installed by setup | Reorders academic projects first with FIFO within groups while G5 is ON; handles six-month expiration and pending mail |
| `processAnyRemainingStatusItems()` | Time-driven recovery schedule | Processes final-status rows with recipients more than one minute after submission A |
| `cleanupEmptyQueueRows()` | Time-driven cleanup schedule | Deletes rows with blank status in K |
| `runLoggingUpdates()` | Manual or one time-driven schedule | Rebuilds reporting blocks; stops at the first thrown failure |
| `sortCurrentFilamentInventory()` | Called by `onAutomationToolsEdit`, manual, or separately scheduled utility | Reorders inventory records from row 8 by column A |
| `removeDuplicateArchiveRows()` | Manual or separately scheduled maintenance | Removes duplicate Archive rows using A:V |
| `publishLiveQueueView()` | Installable time-driven trigger, every minute | Projects only `Form_Responses` D and K to target `Live View` A:B |
| `publishStudentFilamentInventory()` | Installable daily time-driven trigger | Replaces target `Live View` D13 downward with qualifying filament names |
| `publishPrintQueueData()` | Manual or installable time-driven trigger after dashboard updates | Replaces all contents of target `Print_Queue_Data` with `Dashboard_Data_Link` values |

## Setup checks before enabling

1. Confirm each handler is configured with the intended Apps Script trigger type and points at the correct spreadsheet. Event functions require a valid event object; do not run them from the editor without one.
2. Run `authorizeScript()` manually as the account expected to own the automation, then complete the Google authorization flow. Confirm email sending is authorized for archive notifications and the account has at least viewer access to roster spreadsheet `1Dka0vN0agkMPPL1JIHRnJBXHtxX-r9wUc64YGornzdE`.
3. Confirm `QUEUE_SHEET_NAME` and all sheet names/columns against the live spreadsheet.
4. Confirm installed schedules, owners, timezone, scopes, and deployed revision in Apps Script. The frequencies below are intended setup, not an inventory of actual installed triggers. Record verified deployment details separately; they cannot be inferred from source.
5. Test row movement, email behavior, and cleanup against a spreadsheet copy before activating operational triggers.

## Filament sort control setup

1. In the spreadsheet's bound Apps Script project (**Extensions > Apps Script**), deploy `Code/Queue_Utils/Sort_Current_Filament_Inventory.js` and `Code/Queue_Utils/On_Automation_Tools_Edit.js`. Replace/remove the old Logging sorter file; keep exactly one definition of `sortCurrentFilamentInventory`. Apps Script editor file names may omit the directory prefix.
2. Confirm `Automation_Tools!G7` has dropdown values `ON`, `OFF`, and `PROCESSING...` (three periods). Set its initial value to `OFF`. Confirm the inventory header is on row 7 and data begins on row 8.
3. Open **Triggers** (clock icon) > **Add Trigger**. Select function **onAutomationToolsEdit**, deployment **Head**, event source **From spreadsheet**, event type **On edit**. Save and complete authorization as the automation owner. Add only one trigger for this function; retain existing queue and reporting triggers.
4. Test by selecting `ON` in G7 itself. It should show `PROCESSING...`, alphabetize complete inventory rows by column A, then return to `OFF`. Empty inventory also returns to `OFF`. The handler requires an edit event; do not run it directly from the editor. Script/API writes and bulk pastes do not request a sort.
5. Check **Executions** for failures. The handler resets to `OFF` on ordinary errors; correct the cause and select `ON` to retry. If an interrupted execution leaves `PROCESSING...`, verify it has ended before selecting `OFF`, then `ON`.

The utility runs independently of queue status processing and logging, using a nonwaiting document lock instead of the queue's script lock. Duplicate utility executions return immediately; if G7 remains `ON` after the active utility finishes, toggle `OFF`, then `ON` to retry. There is no background retry schedule or Apps Script priority setting.

Google's [installable trigger guide](https://developers.google.com/apps-script/guides/triggers/installable) describes the event setup and confirms that script writes do not fire edit triggers. See also [LockService](https://developers.google.com/apps-script/reference/lock/lock-service) for the document/script lock scopes.

## Academic priority setup

Deploy the three academic-priority files in `Code/Queue_Utils/` and run `setupAcademicPriority()` once as the automation owner. It validates G5's dropdown and installs its own edit/one-minute triggers; retain the existing G7 and queue triggers. G5 remains ON between sweeps and uses its dropdown's exact processing label, allowing different period counts. I5 displays the six-month scheduled shutoff. See the [priority guide](academic-priority.md) for controls, notifications, validation-error recovery, and spreadsheet-copy checks.

## Form authorization setup and review

1. Deploy both new queue helper files (`Check_User_Authorization.js` and `Email_Templates.js`) along with the updated handlers and authorization helper. Functions share the Apps Script project namespace.
2. Confirm `Current_Roster` exists in the roster spreadsheet and column D contains the current authorized emails. Confirm `Automation_Tools!C18` is `Not Currently Authorized User` and is included in the C5:C flag-reason list.
3. Use an **installable spreadsheet** form-submit trigger for `onFormSubmit`, owned by the account with roster access. This handler uses `e.range` and cannot use a Form-bound event. Scripted writes to K do not fire `onEdit`, so intake explicitly calls archival for unauthorized submissions.
4. Intake writes `Authorization Pending` before reading membership. Ensure K accepts this status if it has data validation configured to reject other values. If roster/configuration access fails, check the failed trigger execution, fix access/configuration, and have staff verify the retained request against the live roster before setting `In Queue` or setting L to C18 and K to `Flagged`. The recovery sweep does not retry membership checks.
5. Test an authorized email, an unlisted email, changed roster membership, denied roster access, and completed/ordinary flagged notifications in a spreadsheet copy. Confirm the authorization-specific contact appears in both HTML and plain-text emails only for C18 flags. Blank emails remain flagged for manual review and are skipped by recovery.

## Data publishing setup

1. Run `authorizeScript()` manually as the intended trigger owner. It reads mail quota, opens the Live View destination, and opens the roster. Confirm edit access to each publishing destination separately; successful authorization does not establish edit access to the separate reporting target.
2. In **Triggers** (the clock icon), add a trigger for `publishLiveQueueView`, choose **Time-driven**, then **Minutes timer** and **Every minute**. This keeps updates frequent enough to target the requested five-minute freshness. Apps Script time-driven triggers run on a schedule and can be delayed; Google does not guarantee a strict maximum end-to-end delay, so this is a best-effort freshness target rather than a hard real-time guarantee.
3. Add a separate trigger for `publishStudentFilamentInventory`, choose **Time-driven**, then **Day timer**, and select the desired nightly window.
4. Run each function manually once and confirm the expected ranges in the target spreadsheet before relying on the triggers. Avoid creating duplicate triggers for either function.
5. After reporting completes, run `publishPrintQueueData()` to copy dashboard values to `Print_Queue_Data`. The account needs edit access to spreadsheet `14Tf89-Ykxk3q7-kend86jd6PuFRmsbw9c9vO0er8z_U`. Separately scheduled triggers have no completion dependency: a later scheduled window does not prove that reporting finished successfully.

## Logging handler order

The seven writers run in the order shown in the [Logging guide](../Code/Logging/README.md). The inventory sorter is independent. Each step logs start/completion; a thrown error is logged and rethrown, so later steps do not run and earlier writes remain. Check execution logs before treating the dashboard as fully refreshed.

## Operational caveats in current code

- The archive function catches errors inside its finalization sequence without returning a result. A caller can appear successful after a partial failure. Recovery may leave `Processing...`, which future sweeps skip. A retry can duplicate archive rows or email.
- For a retained pending/processing request, first confirm the relevant execution has ended. Review its logs, queue data, Archive entries, and available mail-delivery evidence before choosing a manual correction. Restore a final status for retry only after reconciling earlier side effects; the code has no notification ledger. Pending authorization requires roster verification as described above.
- Cleanup deletes rows based only on trimmed-blank K and takes no queue lock or age guard. Deduplication also takes no shared script lock. Coordinate maintenance with queue activity; a schedule alone does not prevent overlap.
- Archive duplicate removal is irreversible within the live sheet unless version history or a backup is available.
- Apps Script quotas and platform behavior can change; check current Google Apps Script documentation and project settings when planning schedules or volume.
