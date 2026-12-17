# Developer guide

## Repository layout

- `Code/Queue Handling/`: request intake, status changes, recovery, cleanup, archive-and-email behavior.
- `Code/Archiving/`: archive data maintenance.
- `Code/Logging/`: dashboard writers and their sequential handler.
- `Code/Queue_Utils/`: optional sheet maintenance and Automation_Tools controls, including the filament inventory sorter.
- `Code/Data_Publishing/`: publishers for the separate `Live View` and `Print_Queue_Data` spreadsheets.
- `docs/`: architecture, sheet contracts, operations, and this guide.
- `tests/`: regression suites, shared service doubles, and the automatically discovering `run-tests.js` handler.
- `package.json`: local Node test commands and minimum runtime; no external dependencies.

## Making a change

1. Identify the function entry point and every caller. Search across `Code/`; Apps Script functions share a project namespace even when files differ.
2. Check the relevant [spreadsheet contracts](spreadsheet-contracts.md), especially column indexes, header rows, and whether rows are moved, cleared, sorted, or deleted.
3. Preserve the file's existing naming and formatting conventions. Keep independent functionality in focused source files and explain non-obvious sheet assumptions in comments.
4. For a change that writes to a sheet, sends email, or deletes/reorders rows, inspect the complete range and run through the behavior on a spreadsheet copy before deploying.
5. Update the directory README and applicable docs when entry points, sheet assumptions, trigger behavior, or data effects change.
6. Add or update the relevant `tests/*.test.js` regression checks and run the central test handler. Update the [test catalog](../tests/TEST_CATALOG.md) whenever tests are added, renamed, changed, or removed, including their success/failure meanings and counts. Keep the [test coverage and maintenance guide](../tests/README.md) synchronized when coverage changes.

## Testing and deployment limits

Install Node.js 22 or newer for local testing. This setup was verified with Node.js v26.15.0 and npm 11.21.3 on Windows ARM64. Node runs the local tests; the deployed functions still run in Google Apps Script. No external packages or `npm install` are needed.

Run `npm.cmd test` in Windows PowerShell, or `node tests/run-tests.js`, to execute every regression suite with a combined pass/fail summary and a nonzero exit on failure. Use `npm.cmd` when PowerShell blocks its `npm.ps1` launcher; no execution-policy change is required. Other shells can use `npm test`.

Run `npm.cmd run test:watch` or `node tests/run-tests.js --watch` during edits. The handler watches `Code/`, `tests/`, and `package.json`, and rediscovers suites after changes, including additions. Stop it with Ctrl+C. Use `node --test tests/queue-utils.test.js` (or another suite path) to run one area independently.

The tests cover queue intake/notifications, G7 controls and inventory sorting, publishing contracts, maintenance operations, reporting orchestration, selected reporting helpers, and shared source loading. All Google services are mocked. See the [testing guide](../tests/README.md) for the maintained coverage table, how to extend the handler, and remaining coverage limits.

The [test catalog](../tests/TEST_CATALOG.md) lives at the top level of `tests/` and lists every individual test with its scenario and the meaning of a pass or failure. Match the exact name printed in test output to its catalog row when investigating a result.

This repository has no Apps Script manifest or deployment script. The source files alone do not establish the installed triggers, authorization owner, or timezone. Validate the Apps Script project configuration separately and test changes in a copy of the spreadsheet. A local JavaScript runtime cannot faithfully emulate `SpreadsheetApp`, `MailApp`, `LockService`, or event objects.

## AI-assisted maintenance

When using an AI coding assistant, provide the relevant function and caller files plus the spreadsheet contract. Ask it to trace side effects before changing code. Treat names and docs as clues, not proof of live configuration. Do not ask an assistant to execute spreadsheet-writing functions against production during code review.

## Documentation upkeep

Document behavior that affects future edits: entry point and trigger style, input/output sheets, key columns and header rows, ordering constraints, data deletion or movement, email side effects, locking, and failure/retry behavior. Keep examples and function names synchronized with source. Mark unknown deployment facts as unknown instead of guessing.
