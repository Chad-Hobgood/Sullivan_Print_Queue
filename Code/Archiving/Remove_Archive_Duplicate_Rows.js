/**
 * Made by Chadwick Hobgood, Engineering lead, 1/25/2026
 * 
 * Delegates duplicate-row removal to Sheets using A:V as the comparison key.
 * The entire used range, including row 1 and columns after V, is passed through;
 * W timestamps and Z:AD formulas do not distinguish otherwise matching records.
 * No lock or header validation is applied. The actual schedule is configured
 * outside this repository; missing/header-only Archive is a no-op.
 */
function removeDuplicateArchiveRows() {  
  // Limit this maintenance operation to Archive in the active spreadsheet.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const archiveSheet = ss.getSheetByName('Archive');
  if (!archiveSheet) return;

  // Skip missing data; this check does not validate or exclude the header later.
  const lastRow = archiveSheet.getLastRow();
  if (lastRow <= 1) return;

  // Define the range to check (Columns A through V)
  // 1 = Col A, 22 = Col V
  const columnsToCheck = [];
  for (let i = 1; i <= 22; i++) {
    columnsToCheck.push(i);
  }

  // Compare A:V but remove matching rows across the full data range. This is
  // content-based cleanup, not a request-ID or notification-idempotency check.
  const range = archiveSheet.getDataRange();
  range.removeDuplicates(columnsToCheck);

  // Log completion; the native method's removed-row count is not recorded.
  Logger.log('Duplicates removed using native method.');
}
