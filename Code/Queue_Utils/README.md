# Queue utilities

Queue utilities and sheet maintenance live here, separate from request intake and dashboard reporting. Apps Script functions still share the project namespace.

| Function | Source file | Behavior |
| --- | --- | --- |
| `onAutomationToolsEdit(e)` | `On_Automation_Tools_Edit.js` | Installable spreadsheet edit handler; a single-cell user edit of `Automation_Tools!G7` to `ON` sorts inventory |
| `sortCurrentFilamentInventory(spreadsheet)` | `Sort_Current_Filament_Inventory.js` | Sorts complete `Current_Filament_Inventory` rows from row 8 by column A; optional spreadsheet argument, otherwise uses the active spreadsheet |
| `setupAcademicPriority()` | `Setup_Academic_Priority.js` | Installs this owner's G5/I5 edit monitor and one-minute sweep, adds control notes, and sends a setup notice |
| `onAcademicPriorityEdit(e)` | `Academic_Priority_Control.js` | Reconciles single-cell G5/I5 edits, enabled periods, deadline display, and notifications |
| `runAcademicPrioritySweep()` | `Academic_Priority_Control.js` | While enabled, moves Academic/Club Project rows first with FIFO within each group; automatically disables after six months |

## Academic priority: G5 and I5

G5 stays `ON` between sweeps and temporarily shows the exact processing label allowed by its dropdown, with no fixed period count. I5 displays the scheduled automatic shutoff while ON and clears when OFF. This utility moves queue rows, so it uses the queue's **script lock**, with no wait for scheduled runs. OFF edit events take precedence over a background ON reset. See the focused [academic priority guide](../../docs/academic-priority.md) for setup, notifications, dropdown-error recovery, and queue coordination.

## Inventory sorting: G7

The control follows `ON` -> `PROCESSING...` -> `OFF`. The handler flushes the processing value before sorting and resets to `OFF` even on a caught sort failure; failures appear in Apps Script Executions. A platform timeout or interrupted execution may leave `PROCESSING...`; after confirming the execution has ended, select `OFF`, then `ON` to retry.

Only G7 single-cell edits are accepted. Other cells, sheets, bulk pastes, and scripted changes are ignored. The handler rechecks the live value under a document lock to suppress stale/duplicate events. If another utility holds that lock, it returns immediately without changing the control; if G7 remains `ON` after that execution ends, select `OFF`, then `ON` to retry.

G7 is low-priority maintenance by isolation: it uses a nonwaiting document lock, never acquires the queue's script lock, and performs one native range sort. It does not join `onEdit(e)` or `runLoggingUpdates()`. Apps Script does not provide execution priority; this design avoids making queue handlers wait for the inventory sort's lock.

See [trigger setup](../../docs/triggers-and-operations.md#filament-sort-control-setup). Deploy both utility files and remove the old Logging copy of the sorter so only one function definition remains.

Local regression checks cover the edit control and direct sorter calls, including range boundaries, empty inventory, stale events, locking, and failure cleanup. Run `npm.cmd test` from the repository root; see the [test handler guide](../../tests/README.md) for watch mode and maintenance.
