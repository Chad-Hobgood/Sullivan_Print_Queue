# Sullivan Print Queue

Google Apps Script automation for the Sullivan space's print request queue, archival workflow, inventory reporting, and dashboard metrics. The source is organized as separate `.js` files for deployment to the Apps Script project.

## Start here

- [Architecture and workflows](docs/architecture.md)
- [Spreadsheet sheet and column contracts](docs/spreadsheet-contracts.md)
- [Triggers and operations](docs/triggers-and-operations.md)
- [Developer guide](docs/developer-guide.md)
- [Academic/Club Project priority control](docs/academic-priority.md)
- [Local tests and test-handler maintenance](tests/README.md)
- [Code directory guide](Code/README.md)

## Local development

Node.js 22 or newer runs the dependency-free regression suite. Production remains Google Apps Script.

```powershell
npm.cmd test
npm.cmd run test:watch
```

Use `npm.cmd` in Windows PowerShell if its execution policy blocks `npm.ps1`; other shells can use `npm test` and `npm run test:watch`. No package installation is needed. The central handler, `tests/run-tests.js`, automatically discovers new test suites. Watch mode reruns the suite when source or tests change; stop it with Ctrl+C. See the [testing guide](tests/README.md) for coverage, maintenance, and Apps Script validation limits.

## Important operational notes

- Queue processing can archive rows and send email. Verify the intended trigger and permissions before enabling automation.
- `cleanupEmptyQueueRows()` deletes queue rows whose status cell in column K is blank.
- `removeDuplicateArchiveRows()` removes duplicates from the Archive data range using columns A:V as the comparison key.
- `updateAssistantMetrics()` refreshes only its `Dashboard_Data_Link` A:E output block; the other dashboard data is preserved.
- `sortCurrentFilamentInventory()` sorts complete inventory rows from row 8 onward by column A and preserves the row 7 header.
- `Code/Queue_Utils/` contains optional maintenance tools. Its separate `onAutomationToolsEdit` trigger runs the inventory sorter when `Automation_Tools!G7` is set to `ON`; see [setup instructions](docs/triggers-and-operations.md#filament-sort-control-setup).
- `Automation_Tools!G5` enables recurring Academic/Club Project priority with FIFO within each group. I5 shows the automatic shutoff six months after activation; see [setup and notifications](docs/academic-priority.md).

These behaviors are described in more detail in the docs. Executable source and live Apps Script configuration determine deployed behavior; comments describe intent and assumptions.
