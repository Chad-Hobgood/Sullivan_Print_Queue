# Code

This directory contains Google Apps Script source, grouped by the work each function performs. Apps Script functions share a project namespace even though their source files are separate.

| Directory/file | Responsibility |
| --- | --- |
| [`Queue Handling/`](Queue%20Handling/README.md) | Form intake, status edits, queue cleanup, recovery sweeper, archival, and email |
| [`Archiving/`](Archiving/README.md) | Archive maintenance, including duplicate removal |
| [`Logging/`](Logging/README.md) | Dashboard metrics and the reporting handler |
| [`Queue_Utils/`](Queue_Utils/README.md) | Inventory maintenance and Automation_Tools controls, including continuous academic priority and six-month shutdown |
| [`Data_Publishing/`](Data_Publishing/README.md) | Publishes queue and filament data to Live View, and dashboard data to Print_Queue_Data |
| [`0-Authorize_Script.js`](0-Authorize_Script.js) | Authorization helper for MailApp |

See [the project docs](../docs/README.md) for workflows, spreadsheet contracts, trigger setup notes, and maintenance guidance.
