# Test catalog

This catalog describes all **44 tests in 7 suites** currently under `tests/`. Each row uses the exact test name printed by Node, so a failing result can be matched to its explanation. Several tests exercise multiple inputs or failure scenarios within one named test.

Run the complete suite from the repository root with `npm.cmd test` or `node tests/run-tests.js`. To run one suite, use `node --test tests/<suite>.test.js`. See [the testing guide](README.md) for setup and watch mode.

## Reading results

A success means every assertion in that test passed against the supplied inputs and mocked Google services. For a test that deliberately causes an error, success means the code handled or propagated that error as expected. A failure means an assertion failed or an unexpected error prevented the test from completing. Inspect the reported assertion and stack trace to distinguish a code regression from an outdated expectation or service double.

These are local regression checks. Passing them does not establish that live triggers, permissions, quotas, concurrent executions, or Google Sheets' native sorting and duplicate removal work correctly. No test contacts Google or changes a live spreadsheet. The coverage limits in [README.md](README.md#limits) still apply.

## Queue handling — 13 tests

Source: [queue-handling.test.js](queue-handling.test.js). These tests use a mocked queue, roster, archive, email service, and script lock.

| Test name | What it does | Success means | Failure means |
| --- | --- | --- | --- |
| Authorized emails match case/whitespace and preserve intake formulas | Submits an email with surrounding whitespace and different capitalization from its roster entry. | Status becomes `In Queue`, T/U retain their printer lookup formulas, no email/archive occurs, and the lock is released. | Membership normalization, intake formulas, side effects, or lock release differs from those expectations. |
| Unauthorized submission flags, archives, emails, then deletes | Submits an email absent from the roster and records finalization actions. | Queue and archive retain the flag/reason; actions occur as append, email, delete; the notification has the expected recipient, reason, and contact information; the lock is released. | Rejection data, notification content, finalization order, or lock cleanup changed. |
| Membership is refreshed for each submission | Submits twice, removing the requester from the mocked roster between calls. | The roster is read twice and the second submission is flagged. | A roster read was skipped or removed membership was still accepted. |
| Roster failure or missing sheet retains pending request without email/archive/delete | Simulates a roster access error and a missing roster sheet, then runs recovery. | Intake throws, status remains `Authorization Pending`, recovery causes no archive/email/delete, and no lock remains held. | A failed authorization check was treated as a final decision, caused finalization, or left a lock held. |
| Missing C18 retains pending status; configured C18 is used dynamically | Clears the rejection reason, then supplies a new C18 reason and retries. | Blank C18 causes an error with pending status and no archive; retry uses the new reason and includes the authorization contact in its email. | Missing configuration was accepted or the new configured reason/contact was not honored. |
| Empty roster authorizes nobody; blank email stays flagged for staff review | Tests a nonblank email against an empty roster, then a whitespace-only email against blank roster data and recovery. | Empty roster produces a flag; blank email remains flagged with no archive or email after recovery. | An empty roster granted access or a blank-email request was finalized instead of retained. |
| Completion retains pickup location, windows, and policy in both email formats | Finalizes a completed request and inspects plain-text and HTML notifications. | Both contain `EV Studio/Lounge`, `72 hours`, `96 hours`, and `discarded`, and omit the authorization contact note. | Required completion policy content disappeared or authorization-only content entered the completion email. |
| Ordinary flags retain lab-assistant instructions without authorization note | Builds a notification for the configured `Slicing issue` flag. | Plain text includes the reason and lab-assistant instructions; neither format contains the authorization contact. | Ordinary flag content is missing or authorization-specific contact content appears. |
| Manual status edits use the shared authorization notification | Edits a queue status to `Flagged` with the authorization rejection reason. | One notification includes the authorization contact, the queue row is deleted, and the lock is released. | The edit path no longer uses the expected notification or does not finish/release its lock. |
| Recovery uses the shared email and archives Flagged rather than Processing... | Runs recovery on a flagged request with the authorization rejection reason. | Archive status is `Flagged`, HTML includes the authorization contact link, the queue row is deleted, and the lock is released. | Temporary status leaked into Archive, recovery notification content changed, or finalization/lock cleanup failed. |
| Submissions on other sheets or the header do nothing | Sends form events for another sheet and for row 1 of the queue. | Neither event reads the roster, writes a status, or holds a lock. | An unrelated or header event entered the intake workflow. |
| Sheet text is HTML-escaped; unknown flags show a fallback and log a warning | Builds email with markup-like reason text, then an unlisted reason. | Plain text preserves the original reason; HTML escapes the markup and ampersand; an unknown reason gets review fallback text and one warning. | The checked escaping, fallback text, or warning behavior changed. |
| Email failure leaves the flagged source row intact for recovery | Makes the email service throw during unauthorized-request finalization. | The request remains `Flagged`, no queue row is deleted, and the lock is released. | Mail failure deleted the source request, changed its recoverable status, or left a lock held. |

## Queue utility edit control — 7 tests

Source: [queue-utils.test.js](queue-utils.test.js). The sort double reorders sample records and checks the range, processing state, flush ordering, and document lock when called. The fixture rejects any attempt to acquire the queue's script lock.

| Test name | What it does | Success means | Failure means |
| --- | --- | --- | --- |
| G7 sorts complete data rows, preserves header boundary, flushes status, and resets OFF | Sends an `Automation_Tools!G7` edit to `ON` with two inventory records. | Sorting starts at row 8 across all sample columns, records stay together in ascending order, processing is flushed under the document lock, writes are `PROCESSING...` then `OFF`, and the final reset is flushed and unlocked. | The checked sort range, record alignment, status sequence, flush order, or locking contract was violated. |
| unrelated cells/sheets, bulk edits, other values, and missing events do nothing | Varies the sheet, row, column, edit dimensions, event value, and event presence. | Unrelated ranges never acquire the utility lock or write the control; non-ON values and missing events never acquire it. | An event outside the accepted control contract reached lock acquisition or caused a checked control write. |
| delayed/duplicate events recheck current value and do not sort again | Sends stale ON events while the live value is `OFF` or `PROCESSING...`, then repeats a completed request event. | Stale events do not sort or write and release the lock; repeated events produce only one sort. | Live control state was ignored, a request sorted twice, or a stale event retained its lock. |
| busy utility lock returns immediately without changing the control | Makes the nonwaiting document-lock attempt fail. | One zero-timeout lock attempt occurs, with no control writes or sort. | The handler changed the control, sorted, retried the lock, or requested a waiting lock. |
| missing inventory and failed sort reset OFF, release lock, and propagate failure | Separately removes the inventory sheet and makes native sort throw. | Each error reaches the caller after `PROCESSING...` and `OFF` writes, and the document lock is released. | Failure was swallowed, the control was not reset, or the lock remained held. |
| empty inventory is a successful no-op and resets OFF | Handles an ON request when there are no inventory records. | No sort occurs, the control ends at `OFF`, and the lock is released. | Empty data caused a sort, an error, an incorrect final control value, or a held lock. |
| existing queue handler ignores G7; utility handler ignores queue status edits | Routes the G7 event to the queue handler and a queue status edit to the utility handler. | Neither event enters utility processing or writes the utility control; the queue handler does not try to take its script lock for G7. | The handlers crossed their intended event boundaries. |

## Direct inventory sorting — 5 tests

Source: [filament-inventory.test.js](filament-inventory.test.js). These tests call the sorter directly, independently of the edit control.

| Test name | What it does | Success means | Failure means |
| --- | --- | --- | --- |
| manual sorter uses active spreadsheet and sorts every used column below row 7 | Calls the sorter without a spreadsheet argument using three records and six used columns. | The active spreadsheet is read once; range `[8, 1, 3, 6]` is sorted by column A ascending. | Spreadsheet selection, header boundary, complete-row width, row count, or sort options changed. |
| sorter uses supplied spreadsheet without reading the active spreadsheet | Supplies an explicit spreadsheet containing one record and one used column. | No active-spreadsheet lookup occurs and range `[8, 1, 1, 1]` is requested. | The supplied source was ignored or the one-row range is incorrect. |
| empty, header-only, and zero-column inventory do not request an invalid range | Calls the sorter with zero rows, only the header, and zero used columns. | Every case returns without requesting a range or sort. | An empty dimension entered the sort path or raised an unexpected error. |
| missing inventory fails with the sheet name before attempting a sort | Makes the inventory-sheet lookup return no sheet. | The error identifies `Current_Filament_Inventory` and no range is requested. | The error is missing/incorrect or the sorter continued after the failed lookup. |
| native sort failures propagate to the caller | Makes the range's sort method throw a particular error object. | The caller receives that same error object. | The error was swallowed, replaced, or a different operation failed first. |

## Data publishing — 9 tests

Source: [data-publishing.test.js](data-publishing.test.js). These tests record source reads, destination selection, output writes, clearing, and sheet expansion.

| Test name | What it does | Success means | Failure means |
| --- | --- | --- | --- |
| live queue publishes aligned D/K values as text/status, grows sheet, and clears only A:B | Publishes two queue entries, including a formula-like part name, into a short target sheet. | Reads D/K from row 2, preserves alignment, builds rich text for names, writes statuses separately, grows by one row, clears only the previous A:B projection, and selects the configured Live View destination. | Projection alignment, literal-name handling, clear/write ranges, expansion, or source/destination selection changed. |
| empty queue clears stale output without reading or writing zero rows | Publishes a header-only queue into a destination with old output. | Old A:B output is cleared without source range reads or value writes. | Stale output remains or the empty queue caused an unexpected read/write or error. |
| student inventory applies strict stock threshold and both note exclusions; writes only D13 down | Supplies stock above, at, and below 100, numeric strings, invalid/blank stock, and both excluded note phrases. | Only the two qualifying names are published to D13:D14; source reads begin at row 8; clearing is confined to the old D13-down block; the target grows as needed and uses the expected sheet names. | Stock/note filtering, numeric handling, range ownership, sheet selection, or target expansion differs. |
| header-only inventory removes stale names without an invalid source range | Publishes inventory with no records below row 7. | Previous names in D13 down are cleared with no source range read or value write. | Stale names remain or empty inventory enters an invalid read/write path. |
| dashboard publishing copies the full rectangle including blanks and grows both dimensions | Publishes a 3-by-2 dashboard rectangle into a target that needs more rows and columns. | The full source rectangle, including blanks and zero, is copied from A1 after clearing the target; both dimensions grow; source and reporting destination match configuration. | Data shape/values, replacement behavior, capacity expansion, or destination selection changed. |
| empty dashboard clears old contents without a zero-size range | Publishes a dashboard with no used rows or columns. | Target contents are cleared, with no source read or output value write. | Old data remains or an empty source triggered an invalid range/write or error. |
| publishLiveQueueView fails before clearing output when source or target is missing | Separately removes the queue source and Live View destination sheet. | Both cases throw a sheet-not-found error before clearing or writing output. | A missing sheet was ignored, a different error occurred, or output mutation happened first. |
| publishStudentFilamentInventory fails before clearing output when source or target is missing | Separately removes the inventory source and Live View destination sheet. | Both cases throw a sheet-not-found error before clearing or writing output. | A missing sheet was ignored, a different error occurred, or output mutation happened first. |
| publishPrintQueueData fails before clearing output when source or target is missing | Separately removes the dashboard source and reporting destination sheet. | Both cases throw a sheet-not-found error before clearing or writing output. | A missing sheet was ignored, a different error occurred, or output mutation happened first. |

## Maintenance operations — 4 tests

Source: [maintenance.test.js](maintenance.test.js).

| Test name | What it does | Success means | Failure means |
| --- | --- | --- | --- |
| cleanup deletes blank K statuses from bottom to top and retains pending/active requests | Supplies blank, whitespace, pending, queued, and completed statuses. | Only rows 7, 4, and 2 are deleted, in that descending order, after reading K2:K7. | Cleanup selected the wrong rows/column, removed a nonblank status, or deleted in an order that can shift later row positions. |
| cleanup does nothing for a missing or header-only queue | Runs cleanup with no queue sheet and with a header-only sheet. | Both return without needing range/deletion methods or throwing. | Cleanup attempted data operations or failed when there was nothing to process. |
| archive deduplication delegates to native removal with A:V as the comparison key | Runs archive maintenance with data and captures the native duplicate-removal call. | It calls removal once on the data range using comparison columns 1 through 22. | The comparison key or call count changed, or the native operation was not reached. |
| archive deduplication skips missing and header-only sheets | Runs duplicate removal with no archive and with a header-only archive. | Both return without requesting a data range or throwing. | Maintenance attempted duplicate removal or failed without archive records. |

## Reporting orchestration and configuration — 4 tests

Source: [logging.test.js](logging.test.js). The orchestration tests replace report writers with call-recording doubles; they do not validate those writers' dashboard calculations.

| Test name | What it does | Success means | Failure means |
| --- | --- | --- | --- |
| logging handler runs all seven writers once in the documented order | Runs the handler with successful writer doubles. | Calls occur once each in this order: assistant metrics, printer wear, request/completion distribution, top ten, flag reasons, project types, timing analysis; completion is logged with no errors. | A writer was skipped/repeated/reordered, completion was not logged, or an unexpected error was logged. |
| logging handler reports failure and stops before running subsequent writers | Makes the third writer, request/completion distribution, throw. | Only the first three writers run, the error propagates, its writer/message are logged, and no overall completion message appears. | Later writers ran, the failure was swallowed/misreported, or completion was logged after failure. |
| academic year spans August through July across both sides of the boundary | Builds reporting months using July 31 and August 1 reference dates. | Each result has exactly 12 first-of-month dates spanning the correct August through July year. | Academic-year selection, month ordering, month count, or day boundaries shifted. |
| project type configuration trims, deduplicates, and ignores blank values | Reads B5:B with repeated/padded names, empty strings, null, and whitespace; also tests no configuration rows. | Names become `Class` and `Personal` once each, the expected B5:B range is read, and an empty configuration returns an empty list. | Configuration normalization, deduplication, range selection, or empty handling changed. |

## Source parsing and shared namespace — 2 tests

Source: [source-loading.test.js](source-loading.test.js).

| Test name | What it does | Success means | Failure means |
| --- | --- | --- | --- |
| all Apps Script files parse, including the extensionless distribution script | Discovers JavaScript and extensionless source files under `Code/` and compiles each separately in Node. | Every discovered file has syntax accepted by the installed Node runtime. | At least one file cannot be read or parsed; the error identifies the relevant file. |
| all Apps Script files load together in one project namespace | Combines the discovered source and evaluates declarations in an empty VM context with a one-second timeout. | Combined declarations load without namespace conflicts, missing top-level globals, or timeout. | Shared declarations conflict, top-level execution needs an unavailable global, or loading fails/times out. |

## Supporting files and handler behavior

These files support the tests and do not add named test cases to the count above.

| File | Purpose | Successful operation | Failure interpretation |
| --- | --- | --- | --- |
| [run-tests.js](run-tests.js) | Recursively discovers `*.test.js` suites, checks the Node major version, runs Node's test runner, and optionally restarts on watched changes. | A normal run discovers suites and exits 0 when all pass. Watch mode runs initially and reruns on source/test/package changes until stopped. | Nonzero exit means test failure, unsupported Node version/arguments, missing suites, or a runner/process error; inspect its output. |
| [helpers/apps-script.js](helpers/apps-script.js) | Discovers source files and loads selected Apps Script functions with explicitly supplied service doubles. | Suites receive the requested functions and source-loading checks include JavaScript and extensionless source. | File access, compilation, missing declarations, or incompatible doubles can prevent dependent tests from running. |

Handler discovery, failing exit status, and watch reruns after source edits and test additions/removals were checked during initial setup. Those were manual integration checks; they are not additional automated test cases in the catalog.

## Keeping this catalog current

Whenever a test is added, renamed, changed, or removed, update its row here in the same change. Keep the exact printed name, suite link, scenario, success meaning, and failure meaning synchronized with the assertions. Update section counts and the total, including separately named cases produced by loops. Automatic discovery in the handler does not update this document.

Keep execution instructions in [README.md](README.md) and link to this catalog from `docs/`; the catalog itself belongs at the top level of `tests/`.
