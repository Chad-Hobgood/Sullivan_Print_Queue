# Sullivan Print Queue: Project Classification & Best Practices

> **Basis of Evaluation:** This assessment is tailored directly to the **Sullivan Print Queue** repository documentation (`README.md`, `architecture.md`, `developer-guide.md`, `spreadsheet-contracts.md`, `triggers-and-operations.md`, and the `Code/` directory guides).

This was written with the assistance of ChatGPT, edited exitensively by Chad Hobgood on 12/16/2026. 

---

## 1. Broad Project Scope & Classification

Your system is not just a generic web-based job queue—it is a **multi-spreadsheet, event-driven Google Apps Script (GAS) workflow, ETL reporting, and publishing platform** acting as the operational backbone for a makerspace/lab.

Specifically, it sits at the intersection of five distinct software engineering patterns:

* **Spreadsheet-Backed Event-Driven Workflow & State Machine:** `Form_Responses` acts as the active work queue with explicit state transitions (`Authorization Pending` → `In Queue` → `In Progress` → `Completed` | `Flagged`, plus transient `Processing...`) driven by installable `onFormSubmit`, `onEdit`, and time-driven recovery triggers.
* **Gatekeeping / Access-Control Intake Pipeline:** Every form submission performs a live, uncached exact-match email lookup against an external `Current_Roster` spreadsheet before entering the queue, with distinct failure modes for unauthorized vs. blank vs. roster-access errors.
* **FIFO Queue (Ready for Feature-Based Ordering):** Intake and processing currently follow a spreadsheet row-order/FIFO model, with downstream projections (`publishLiveQueueView()`) preserving exact source row alignment.
* **Batch ETL & Analytics Pipeline:** `runLoggingUpdates()` runs seven sequential writers that transform archived workflow rows (`Archive`) into structured analytics blocks inside `Dashboard_Data_Link` (metrics, wear leveling, distributions, top-10 lists, flag reasons, academic-year project counts, and IQR-binned time-delay analyses).
* **Multi-Spreadsheet Data Publisher:** Three dedicated publishers decouple the internal operational workbook from external student/public displays (`Live View`) and downstream dashboard consumers (`Print_Queue_Data`).

---

## 2. In-Depth Evaluation & Best Practices for This Architecture

### A. Locking, Concurrency & Failure Semantics
Your current design already makes a very smart decision by isolating optional maintenance (`onAutomationToolsEdit` using a non-waiting `DocumentLock` via `tryLock(0)`) from the main queue workflow (`LockService.getScriptLock()`). However, there are a few subtle failure-mode risks to watch:

* **Fix Silent Swallowing in `archiveRowAndSendEmail()`:** Right now, `archiveRowAndSendEmail()` catches and logs errors internally without rethrowing. In `processAnyRemainingStatusItems()`, a row is marked `Processing...` before archival; if archival fails silently, the row can stay stuck in `Processing...` with no automatic retry and no alert.
  * *Best Practice:* Return an explicit result object (e.g., `{ ok: false, stage: 'email' | 'delete', error }`) or rethrow after logging so callers can either revert the row to its prior state (`Completed`/`Flagged`) or leave it in an explicit `Archive Failed` state.
* **Separate Archival from Email Side Effects:** Because `archiveRowAndSendEmail()` appends to `Archive`, writes timestamps/formulas, sends email, and deletes the source row, a failure midway can cause duplicate archive rows on retry (which explains why `removeDuplicateArchiveRows()` exists).
  * *Best Practice:* Stamp a unique `request_id` (UUID) at `onFormSubmit` time. Use that ID for idempotency checks before appending to `Archive` and before sending emails, so retries never double-archive or double-email.

### B. Schema & Column Contract Management (Highest Maintenance Risk)
The system relies on fixed sheet names and hardcoded column positions across 10+ sheets (`Form_Responses`, `Archive`, `Automation_Tools`, `Current_Roster`, `Dashboard_Data_Link`, `Live View`, `Print_Queue_Data`, etc.). A single inserted column in the live spreadsheet can silently break formulas, archival alignment, or dashboard blocks.

* **Centralize Column Constants:** Keep a single `SCHEMA` / `COLS` configuration object (e.g., alongside `QUEUE_SHEET_NAME` in `0-Authorize_Script.js`) instead of repeating numeric indexes or column letters across files.
* **Add Runtime Header Assertions:** Before destructive or bulk-write operations (`cleanupEmptyQueueRows()`, `removeDuplicateArchiveRows()`, `sortCurrentFilamentInventory()`, `publishPrintQueueData()`), validate that expected header cells (e.g., Row 1 of `Form_Responses`/`Archive`, Row 7 of `Current_Filament_Inventory`) match expected labels. Abort loudly if they don't.
* **Snapshot `Current_Roster` & `Automation_Tools` Metadata:** You already note that `onFormSubmit` checks `Current_Roster` live without caching. That is great for accuracy, but it creates a hard availability dependency on an external spreadsheet. Consider a lightweight retry with exponential backoff on transient `SpreadsheetApp` read errors before failing the trigger and leaving rows in `Authorization Pending`.

### C. Preparing for Feature-Based Queue Ordering (Beyond FIFO)
Because `publishLiveQueueView()` preserves row alignment from `Form_Responses` (`D` and `K`) directly to `Live View` (`A:B`), introducing non-FIFO ordering later has ripple effects across both the sheet and the live display:

* **Never Rely on Physical Row Order as the Sole Priority Key:** Once you add feature-based ordering (e.g., material grouping, urgent/academic deadline priority, or print-duration tiers), sorting the live `Form_Responses` sheet in place can conflict with `onFormSubmit` appends and `onEdit` row references (`e.range`).
* **Compute a Display/Dispatch Order Instead:** Add explicit metadata columns (e.g., `priority_tier`, `material_group`, `estimated_duration`, `computed_rank`) and apply your ordering logic inside a pure function (e.g., `sortQueueEntries_(rows)`) when publishing `Live View` or when suggesting the "Next Job" to lab assistants—while keeping `created_at` (Column A) as the deterministic FIFO tie-breaker.
* **Add Starvation Protection:** Once non-FIFO rules exist, ensure older jobs get an age boost or manual override so low-priority requests don't sit behind newer high-priority jobs indefinitely.

### D. Trigger, Deployment & Observability Hygiene
Because Apps Script shares a single global namespace and this repo has no manifest (`appsscript.json`) or deployment script, operational drift is the easiest way for bugs to sneak in:

* **Commit `appsscript.json` & Use `clasp`:** Export and track the Apps Script manifest (`appsscript.json`) in the repo to version-control the project timezone, OAuth scopes, and runtime version (V8). Even if you keep deploying manually, having the manifest documented eliminates the "unknown timezone/scopes" blind spot noted in `developer-guide.md`.
* **Document a Trigger Inventory Table:** Since triggers can't be exported directly from source files, maintain a concise checklist of the *exact* deployed trigger configuration (owner account, event type, frequency, deployment head) in the repo.
* **Resilient Reporting Runs:** `runLoggingUpdates()` currently stops and rethrows on the first failing dashboard writer. Since each writer owns a completely independent output block (`A:E`, `G:H`, `J:L`, `N:Q`, `S:T`, `V:Y`, `AA+`), consider running all seven inside a `try/catch` collector that logs each failure and throws an aggregated summary at the end—so one broken chart doesn't leave the other six stale.
* **Expand Mocked Unit Tests:** Your existing `node tests/queue-handling.test.js` and `node tests/queue-utils.test.js` setup is already a strong pattern. Extend that same dependency-free pattern to:
  * `updateTimeDelayAnalysis()` (verifying IQR outlier binning, reversed timestamps, and missing `V` on directly flagged rows).
  * `publishStudentFilamentInventory()` (verifying the `B > 100` threshold and `D` exclusion filters).
  * `removeDuplicateArchiveRows()` (ensuring header preservation and exact `A:V` comparison).

### E. Security, Privacy & Destructive Operations Safety
* **HTML Escaping & Email Hygiene:** Your docs note that all sheet text is escaped before insertion into HTML emails—keep that strictly enforced via a single shared helper in `Email_Templates.js` whenever new notification types or flag reasons are added.
* **Guard `cleanupEmptyQueueRows()`:** Because it deletes any row where column `K` is blank—even if other cells have data—add a safety check requiring that either the row is genuinely empty across core input columns (e.g., `A`, `C`, `D`) or is older than a grace period (e.g., > 5 minutes) so an in-flight submission isn't accidentally deleted before `onFormSubmit` finishes setting `K`.

### F. Testing
*** Testing Practices *** The docs note that etsting is run locally on the developers machine, include some kind of automated testing using Node.Js with some kind of easily seen from the terminal in the coding window

*** Test Coverage *** Ensure that the test coverage includes all levels of input expectation, including unepexetcted entry by staff and form responses