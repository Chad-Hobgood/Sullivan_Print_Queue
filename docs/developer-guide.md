# Developer guide

## Repository layout

- `Code/Queue Handling/`: request intake, status changes, recovery, cleanup, archive-and-email behavior.
- `Code/Archiving/`: archive data maintenance.
- `Code/Logging/`: dashboard writers and their sequential handler.
- `Code/Queue_Utils/`: optional sheet maintenance and Automation_Tools controls, including the filament inventory sorter.
- `Code/Data_Publishing/`: publishers for the separate `Live View` and `Print_Queue_Data` spreadsheets.
- `docs/`: architecture, sheet contracts, operations, and this guide.

## Making a change

1. Identify the function entry point and every caller. Search across `Code/`; Apps Script functions share a project namespace even when files differ.
2. Check the relevant [spreadsheet contracts](spreadsheet-contracts.md), especially column indexes, header rows, and whether rows are moved, cleared, sorted, or deleted.
3. Preserve the file's existing naming and formatting conventions. Keep independent functionality in focused source files and explain non-obvious sheet assumptions in comments.
4. For a change that writes to a sheet, sends email, or deletes/reorders rows, inspect the complete range and run through the behavior on a spreadsheet copy before deploying.
5. Update the directory README and applicable docs when entry points, sheet assumptions, trigger behavior, or data effects change.

## Testing and deployment limits

Run `node tests/queue-handling.test.js` for dependency-free JavaScript regression checks of roster membership, intake status/archival side effects, email content/HTML escaping, and failure handling. These checks use mocked Apps Script services, not a live spreadsheet.

Run `node tests/queue-utils.test.js` for the G7 edit control, inventory sort boundaries, duplicate/stale events, independent locking, and failure cleanup. These checks also use mocked services.

This repository has no Apps Script manifest or deployment script. The source files alone do not establish the installed triggers, authorization owner, or timezone. Validate the Apps Script project configuration separately and test changes in a copy of the spreadsheet. A local JavaScript runtime cannot faithfully emulate `SpreadsheetApp`, `MailApp`, `LockService`, or event objects.

## AI-assisted maintenance

When using an AI coding assistant, provide the relevant function and caller files plus the spreadsheet contract. Ask it to trace side effects before changing code. Treat names and docs as clues, not proof of live configuration. Do not ask an assistant to execute spreadsheet-writing functions against production during code review.

## Documentation upkeep

Document behavior that affects future edits: entry point and trigger style, input/output sheets, key columns and header rows, ordering constraints, data deletion or movement, email side effects, locking, and failure/retry behavior. Keep examples and function names synchronized with source. Mark unknown deployment facts as unknown instead of guessing.
