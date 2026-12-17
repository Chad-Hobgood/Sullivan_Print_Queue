/**
 * Made by Chadwick Hobgood, Engineering lead, 1/25/2026
 * 
 * Deletes queue rows whose K status is empty or whitespace, scanning bottom-up.
 * Other cells are not checked: a row with submission data but blank K is removed.
 * No queue lock or age guard is acquired; coordinate this schedule with intake.
 * QUEUE_SHEET_NAME comes from 0-Authorize_Script.js. Missing sheet is a no-op.
 * */
function cleanupEmptyQueueRows() {
  // Limit deletion to the configured queue sheet; never touch other sheets here.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(QUEUE_SHEET_NAME);
  
  if (!sheet) {
    Logger.log(`Queue sheet named "${QUEUE_SHEET_NAME}" not found. Aborting cleanup.`);
    return;
  }
  // Status alone defines emptiness for this utility, not the whole row.
  const statusColumn = 11; // Column K (Status)
  const lastRow = sheet.getLastRow();
  
  // Preserve row 1 by reading only data statuses.
  if (lastRow > 1) {
    // Get values from Column K, starting from row 2 down to the last row.
    const range = sheet.getRange(2, statusColumn, lastRow - 1, 1);
    const values = range.getValues();
    
    // Loop backwards to handle row deletions correctly.
    for (let i = values.length - 1; i >= 0; i--) {
      // String conversion and trim also treat whitespace-only status as blank.
      if (String(values[i][0]).trim() === '') {
        // Delete the row if it's empty. Row index is (i + 2).
        sheet.deleteRow(i + 2);
        Logger.log(`Deleted empty row ${i + 2} from ${QUEUE_SHEET_NAME}.`);
      }
    }
  }

  Logger.log(`Completed Operation`);
}
