# Local regression tests

Use Node.js 22 or newer for these tools. The initial setup was verified on Windows ARM64 with Node.js v26.15.0 and npm 11.21.3. There are no external dependencies and no `npm install` step.

See the [test catalog](TEST_CATALOG.md) for every individual test, what it does, and what success or failure means.

## Commands

From the repository root in Windows PowerShell:

```powershell
node --version
npm.cmd --version
npm.cmd test
npm.cmd run test:watch
```

This computer's PowerShell execution policy blocks `npm.ps1`; `npm.cmd` uses the installed Windows launcher without changing that policy. In shells where `npm` works normally, use `npm test` and `npm run test:watch`.

The equivalent commands without npm are:

```powershell
node tests/run-tests.js
node tests/run-tests.js --watch
node --test tests/filament-inventory.test.js
```

Stop watch mode with **Ctrl+C**. It runs the complete suite initially, then reruns when `Code/`, `tests/`, or `package.json` changes. Watching the directories explicitly also catches Apps Script files loaded through filesystem reads, the extensionless distribution script, and newly added test files. The handler resolves paths relative to itself, so the direct commands also work when invoked using an absolute path from another directory.

## Handler and maintenance contract

[`run-tests.js`](run-tests.js) is the single maintained test entry point. It recursively discovers and sorts every `*.test.js` file under this folder on each run and invokes Node's [built-in test runner](https://nodejs.org/api/test.html). It exits nonzero when a suite fails, a child process cannot start, no suites exist, or an unsupported argument is supplied. Watch restarts use Node's [directory watch options](https://nodejs.org/api/cli.html#--watch-path).

For every behavior change:

1. Add or update the relevant regression test using `node:test` and assertions. Name new suites `*.test.js`; registration in the handler is automatic.
2. Update the [test catalog](TEST_CATALOG.md) whenever a test is added, renamed, changed, or removed, including its success/failure meanings and counts. Update the coverage table below when adding a new area or changing a test's scope. Update shared mocks only when the real Apps Script contract requires it.
3. Run `npm.cmd test` and investigate failures before deploying. Use watch mode during edits.
4. Update the project documentation when spreadsheet contracts, trigger behavior, or side effects change.

Keep helper modules in `helpers/` without a `.test.js` suffix. `helpers/apps-script.js` loads source declarations into a shared function scope and injects only the supplied service doubles. Production Apps Script does not need Node imports or module exports.

## Current coverage

| Suite | Expected behavior checked |
| --- | --- |
| `queue-handling.test.js` | Roster matching and refresh, intake formulas and pending status, archive/email/delete ordering, recovery, notification policy, HTML escaping, mail failure |
| `queue-utils.test.js` | G7 event filtering, whole-row sorting, processing/reset sequence, duplicate/stale events, independent nonwaiting locks, sort failure cleanup |
| `filament-inventory.test.js` | Direct manual and supplied-spreadsheet calls, row 7 boundary, all used columns, one-row and empty inventory, missing sheet, native sort failure |
| `data-publishing.test.js` | Queue D/K alignment and literal part names, stock threshold/note exclusions, exact output ranges, stale-output clearing, target growth, dashboard values, missing sheets |
| `maintenance.test.js` | Bottom-to-top blank-status deletion, preservation of pending requests, native A:V deduplication key, missing/header-only sheets |
| `logging.test.js` | Seven-writer order, stop/report on failure, August-July academic year, project-type normalization |
| `source-loading.test.js` | Every source parses individually and loads in one shared project namespace, including `Request_And_Completion_Distribution` without an extension |
| `academic-priority-order.test.js` | Priority grouping, submission FIFO/ties, complete native row movement, metadata retention, empty/incomplete inputs, cancellation, varied permutations |
| `academic-priority-control.test.js` | Persistent G5 state, six-month I5 display/expiry, dropdown validation/period counts, OFF/reset races, effective-owner notices/retries, errors/recovery, and incoming-row integration |
| `academic-priority-setup.test.js` | Dropdown preflight, owner trigger installation/deduplication, unrelated-trigger preservation, repeated setup, prerequisites, and enabled-period retention |

## Limits

Node is the local development runtime; production runs in [Google Apps Script's V8 environment](https://developers.google.com/apps-script/guides/v8-runtime). The tests use in-memory service doubles and do not contact Google, send email, or modify live sheets. Syntax checks in Node do not establish Apps Script compatibility for every JavaScript API.

These tests do not yet verify every dashboard calculation, formatting rule, timezone behavior, or platform failure. They do not reproduce Google Sheets' native sorting/deduplication implementation, authorization scopes, quotas, installed triggers, or concurrent executions. Validate those behaviors in a spreadsheet copy and review Apps Script Executions before production rollout. Deploy only the Apps Script sources in `Code/`; `tests/` and `package.json` are local tooling.
