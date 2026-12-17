# Developer guide

## Repository layout

- `Code/Queue Handling/`: request intake, status changes, recovery, cleanup, archive-and-email behavior.
- `Code/Archiving/`: archive data maintenance.
- `Code/Logging/`: dashboard writers and their sequential handler.
- `Code/Queue_Utils/`: Automation_Tools controls, inventory sorting, and recurring Academic/Club Project priority.
- `Code/Data_Publishing/`: publishers for the separate `Live View` and `Print_Queue_Data` spreadsheets.
- `docs/`: architecture, sheet contracts, operations, and this guide.
- `tests/`: regression suites, shared service doubles, and the automatically discovering `run-tests.js` handler.
- `package.json`: local Node test commands and minimum runtime; no external dependencies.

## Making a change

1. Identify the function entry point and every caller. Search across `Code/`; Apps Script functions share a project namespace even when files differ.
2. Check the relevant [spreadsheet contracts](spreadsheet-contracts.md), especially column indexes, header rows, and whether rows are moved, cleared, sorted, or deleted.
3. Preserve existing naming and formatting conventions. Add a descriptive header for complex functions: inputs, sheet effects, caller-held locks, and failure/return behavior. Use inline comments for boundaries, ordering, and reasons; avoid narrating each assignment. Comments must describe current behavior, including known limitations.
4. For a change that writes to a sheet, sends email, or deletes/reorders rows, inspect the complete range and run through the behavior on a spreadsheet copy before deploying.
5. Update the directory README and applicable docs when entry points, sheet assumptions, trigger behavior, or data effects change.
6. Add or update the relevant `tests/*.test.js` regression checks and run the central test handler. Update the [test catalog](../tests/TEST_CATALOG.md) whenever tests are added, renamed, changed, or removed, including their success/failure meanings and counts. Keep the [test coverage and maintenance guide](../tests/README.md) synchronized when coverage changes.

## Testing and deployment limits

Use Node.js 22 or newer; no external packages or `npm install` are needed. Run `npm.cmd test` for all suites, or `npm.cmd run test:watch` during edits. PowerShell's blocked `npm.ps1` launcher can be avoided with `npm.cmd`; `node tests/run-tests.js` also runs the suite directly. Stop watching with Ctrl+C.

The [testing guide](../tests/README.md) owns setup, commands, and coverage limits. The top-level [test catalog](../tests/TEST_CATALOG.md) explains each exact printed test name and its success/failure meanings. Google services are mocked; a passing local run does not establish live concurrency or deployment correctness. No lint/format gate or CI workflow is configured.

This repository has no Apps Script manifest or source-deployment automation. `setupAcademicPriority()` configures its utility's two triggers; it does not deploy source or establish the rest of the installed configuration. Validate owners/timezone and test changes in a spreadsheet copy. A local runtime cannot faithfully emulate Google services or event objects.

## AI-assisted maintenance

When using an AI coding assistant, provide the relevant function and caller files plus the spreadsheet contract. Ask it to trace side effects before changing code. Treat names and docs as clues, not proof of live configuration. Do not ask an assistant to execute spreadsheet-writing functions against production during code review.

Include shared global dependencies even when they live in another directory. The distribution script in `Code/Logging/Request_And_Completion_Distribution` has no extension; source discovery must include it. Keep Node imports/exports in local test tooling. Treat script properties and trigger setup as part of a feature's state, not just its visible cells.

## Documentation upkeep

Document behavior that affects future edits: entry point and trigger style, input/output sheets, key columns and header rows, ordering constraints, data deletion or movement, email side effects, locking, and failure/retry behavior. Keep examples and function names synchronized with source. Mark unknown deployment facts as unknown instead of guessing.

Update the owning reference and link to it instead of repeating a full workflow in several files. Installed trigger owners, schedules, timezone/scopes, deployed revision, and verified live header/data-validation rules still need an operational inventory.

For academic priority changes, update `ACADEMIC_PRIORITY_POLICY_VERSION` to notify the running account on the next sweep. Keep [the control guide](academic-priority.md), persistent-state expectations, and regression cases synchronized.
