# Developer documentation

This folder describes the current Apps Script codebase for maintainers, future lab leads, and AI coding assistants. Treat source code and the deployed Apps Script project as authoritative when this documentation and deployed configuration differ.

## Guides

- [Architecture and workflows](architecture.md): event flow from form submission through completion, archival, and reporting.
- [Spreadsheet contracts](spreadsheet-contracts.md): sheet names, important columns, and data ownership assumptions used by code.
- [Triggers and operations](triggers-and-operations.md): functions intended for event triggers or scheduled execution, plus their effects.
- [Developer guide](developer-guide.md): where to make changes, how to review them, and documentation expectations.
- [Local tests](../tests/README.md): Node setup, the central test handler and watch mode, current coverage, and test maintenance expectations.
- [Test catalog](../tests/TEST_CATALOG.md): every individual test, its purpose, and how to interpret success or failure.
- [Code hygiene review](code-hygiene-review.md): current alignment with best practices, prioritized findings, LLM-assisted maintenance, and remaining documentation needs.
- [Project classification and best practices](sullivan_print_queue_project_classification_best_practices.md): supplied evaluation framework and proposed improvements; see the review for current implementation status and qualifications.

## Directory guides

Each code directory has a short responsibility guide: [`Code/`](../Code/README.md), [`Archiving/`](../Code/Archiving/README.md), [`Logging/`](../Code/Logging/README.md), [`Queue_Utils/`](../Code/Queue_Utils/README.md), [`Queue Handling/`](../Code/Queue%20Handling/README.md), and [`Data_Publishing/`](../Code/Data_Publishing/README.md).

## Documentation ownership

Keep workflows in architecture, ranges/columns in spreadsheet contracts, setup/recovery in operations, and editing conventions in the developer guide. Directory READMEs identify functions and link to those references. Test commands belong in `tests/README.md`; individual cases belong in `tests/TEST_CATALOG.md`. Reports assess current behavior and proposed work without redefining contracts.

## Scope and confidence

These notes were written from the source files in this repository. This repository includes Node-based regression tests with mocked Apps Script services, but no Apps Script manifest, trigger export, spreadsheet schema export, or deployment automation. Confirm actual sheet headers, triggers, permissions, and timezone in the live Apps Script/Sheets project before changing operational setup.
