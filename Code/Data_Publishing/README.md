# Data publishing

These functions project data from the operational workbook to separate spreadsheets. Part names use literal rich text; other outputs use values. Source formulas and formatting are not copied.

| Function | Source | Target | Intended trigger |
| --- | --- | --- | --- |
| `publishLiveQueueView()` | `Form_Responses` D and K from row 2 | `Live View` A:B from row 2 | Every minute |
| `publishStudentFilamentInventory()` | `Current_Filament_Inventory` from row 8; A copied when B > 100 and D excludes the two student-view notes | `Live View` D from row 13 | Nightly/daily |
| `publishPrintQueueData()` | All used values in `Dashboard_Data_Link`, starting at A1 | `Print_Queue_Data` in spreadsheet `14Tf89-Ykxk3q7-kend86jd6PuFRmsbw9c9vO0er8z_U`, starting at A1 | Manual or scheduled after dashboard updates |

The queue publisher maps matching D/K indexes, including blanks, and clears stale output after queue shrinkage. Those columns are read separately without a queue lock, so concurrent row movement can misalign them. The inventory publisher clears names that no longer qualify; its note exclusions are case-sensitive.

The dashboard publisher clears all contents on `Print_Queue_Data` before writing the current source values. This removes stale rows and columns while preserving target formatting. Formulas in the source are published as their calculated values.

The Live View target ID/name are configured in `Publish_Live_Queue_View.js`; the reporting target ID is in `Publish_Print_Queue_Data.js`. `authorizeScript()` opens Live View and the roster, not the reporting target. Each publisher requires destination edit access.

Clear/write operations are not transactional. Reporting and dashboard publishing have no completion dependency; a later trigger schedule alone cannot ensure a fully refreshed dashboard snapshot.

See [trigger setup and operations](../../docs/triggers-and-operations.md#data-publishing-setup) and [spreadsheet contracts](../../docs/spreadsheet-contracts.md#data-publishing-contracts).
