# Academic/Club Project priority

This utility physically reorders `Form_Responses` below its row 1 header. Column G equal to `Academic/Club Project` (ignoring surrounding whitespace and case) comes first. Both that group and all other projects remain FIFO by submission timestamp A; equal timestamps retain their existing order. Complete physical rows move together, including formulas, formatting, validation, and notes. Statuses are not changed and running prints are not preempted.

## Controls

| Cell in Automation_Tools | Meaning |
| --- | --- |
| G5 = `ON` | Enable immediately and continue sweeping every minute. |
| G5 processing label | Temporary sweep display using the exact `PROCESSING` entry from its dropdown; the script returns it to `ON`. |
| G5 = `OFF` | Stop future movement, leaving the current row order in place. |
| I5 | Scheduled automatic shutoff while ON, displayed in the spreadsheet timezone; blank while OFF. |

An enabled period lasts six calendar months from activation, with month-end dates clamped to the destination month's last day. It automatically turns OFF on the first available sweep at/after that deadline. It does not automatically reactivate. Repeated ON selections and setup reruns do not extend the period; use OFF, then ON for a new period. Align the Apps Script and spreadsheet timezones.

I5 is a display, not an editable schedule. While ON, edits are reported and restored from persisted script properties. Switching OFF manually, by script, or through expiration clears both I5 and the stored scheduled shutoff; I5's note still records the actual stop time. A later ON creates a fresh six-month deadline. G5/I5 cell notes explain the controls and show errors or pending email delivery. Hover over either cell to read them.

## Setup

1. Deploy these three files to the spreadsheet-bound Apps Script project: `Academic_Priority_Control.js`, `Sort_Academic_Priority_Queue.js`, and `Setup_Academic_Priority.js`, all from `Code/Queue_Utils/`. Keep the existing queue handlers and `QUEUE_SHEET_NAME` definition.
2. Confirm G5 accepts `ON`, `OFF`, and a `PROCESSING` label followed by periods; start with OFF. The controller reads the exact entry from list- or range-backed validation, so `PROCESSING..`, `PROCESSING...`, and `PROCESSING....` all work without changing the dropdown. With no validation, it defaults to two periods. Reserve I5 for the timestamp. G7's existing inventory control still uses `PROCESSING...` with three periods.
3. Run **`setupAcademicPriority()`** manually as the single automation owner and authorize Sheets, trigger management, email sending, and access to the owner's email address. It installs `onAcademicPriorityEdit` as an installable spreadsheet edit trigger and `runAcademicPrioritySweep` as a one-minute trigger, initializes notes, and sends a setup notice. It honors an existing ON setting immediately. Reruns retain one matching trigger per handler for this owner; unrelated triggers are preserved.
4. Verify ON, incoming academic/personal requests, OFF, and owner notifications in a spreadsheet copy. Check Apps Script **Executions**. Setup can list only the [current owner's project triggers](https://developers.google.com/apps-script/reference/script/script-app#getProjectTriggers()), so review other owners' triggers separately to avoid duplicates.

Use [Google's clock-trigger documentation](https://developers.google.com/apps-script/reference/script/clock-trigger-builder#everyMinutes(Integer)) for scheduling constraints. This is periodic automation, not an endless execution or a strict real-time guarantee.

## Dropdown errors and OFF recovery

Version 1 wrote `PROCESSING..` unconditionally. A stricter dropdown with a different number of periods rejected that write/flush. Version 2 reads the allowed label through [data-validation criteria](https://developers.google.com/apps-script/reference/spreadsheet/data-validation#getCriteriaValues()), preserving the existing rule. Setup checks compatibility before installing triggers. Dropdowns must include exact `ON`/`OFF` entries plus a processing label; incompatible rules report a configuration error before a processing write.

Replace `Academic_Priority_Control.js` and `Setup_Academic_Priority.js` in Apps Script with the updated files, save, and run `setupAcademicPriority()` as the same owner. Do not delete the existing script properties or recreate triggers manually. If repeated failures need to be stopped during the update, temporarily remove only this utility's two triggers; setup restores them afterward. Verify there is one minute trigger for `runAcademicPrioritySweep` and one edit trigger for `onAcademicPriorityEdit` for that owner.

OFF edit events now take precedence even if an earlier sweep reset the live cell to ON before the event acquired the lock. Initial rendering also avoids writing ON over a newly selected OFF. A delayed OFF event can conservatively stop a subsequent activation; select ON again after OFF is displayed if reactivation is intended. Failed sweep notices remain queued for delivery after recovery.

Version 3 clears the scheduled shutoff whenever priority is OFF, including deadlines retained by older versions. Replace `Academic_Priority_Control.js` and save; existing triggers apply this update without rerunning setup. An enabled period keeps its current deadline until it is switched OFF.

## Notifications and recovery

Plain-text mail goes to the [effective running account](https://developers.google.com/apps-script/reference/base/session#getEffectiveUser()), which is the trigger creator for installed triggers. Notices cover enabled/disabled periods, setup, observed control/deadline corrections, changed policy versions, new sweep errors, and recovery. Routine sorting and the automatic processing display/reset do not send mail. Pending changes may be combined into one message; failed delivery remains queued and retries on later sweeps, including while OFF. Delivery/checkpoint failures can cause duplicate notifications; this is not an exactly-once mail system.

Script properties hold the authoritative deadline, policy version, and outbox. Keep the minute trigger installed while OFF for reconciliation and mail retries. For future behavior changes, increment `ACADEMIC_PRIORITY_POLICY_VERSION` so deployment is reported on the next run. Arbitrary source edits are not automatically detected.

## Queue coordination

The sweep shares the queue's script lock and skips a busy scheduled run. It defers the whole queue while any status K is blank, protecting responses waiting for intake. Missing/invalid A timestamps abort with an error note/email. It checks OFF, expiration, and a 20-second budget before each native row move; interrupted/large passes resume from current row order next minute. A platform timeout can leave the processing label; the next sweep recognizes it regardless of period count and reconciles the persisted enabled period.

Moving rows is not transactional and does not establish stable request IDs for pending edit events. Direct staff edits and existing cleanup/publishing functions do not all honor this lock. Verify those interactions in a spreadsheet copy and coordinate maintenance with queue activity. The [tests](../tests/TEST_CATALOG.md#academic-priority-ordering) exercise local doubles, not Google's native [row-movement implementation](https://developers.google.com/apps-script/reference/spreadsheet/sheet#moveRows(Range,Integer)).
