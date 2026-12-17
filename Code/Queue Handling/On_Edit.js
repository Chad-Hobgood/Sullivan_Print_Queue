/**
 * Made by Chadwick Hobgood, Engineering lead, 1/25/2026
 * 
 * Handles queue edits whose range starts in status column K below the header.
 * Reads live rows under the script lock and works upward so deletions do not
 * shift remaining rows in this batch. In-progress edits stamp V once; final
 * statuses delegate archival/email/deletion. Caught errors are logged only.
 *
 * @param {Object} e Spreadsheet edit event with e.range; required for manual tests.
 */
function onEdit(e) {
  // Use the edited sheet; unrelated sheets and ranges starting outside K exit.
  const range = e.range;
  const sheet = range.getSheet();
  
  // Only process if the edit is on the Queue sheet and targets the Status column (11/K)
  if (sheet.getName() !== QUEUE_SHEET_NAME || range.getColumn() !== 11 || range.getRow() <= 1) {
    return;
  }

  // Cooperate with intake/recovery before reading or deleting queue rows.
  const lock = LockService.getScriptLock();
  try {
    // Wait up to 30 seconds for other instances to finish.
    lock.waitLock(30000); 

    const startRow = range.getRow();
    const numRows = range.getNumRows();
    const emailColumn = 3; 
    const timestampColumn_V = 22;

    // Force any pending spreadsheet changes to complete before reading data
    SpreadsheetApp.flush();

    // Refresh cell values after waiting. The event's row coordinates can still
    // refer to a different request if earlier rows were deleted before the lock.
    const currentValues = sheet.getRange(startRow, 1, numRows, sheet.getLastColumn()).getValues();

    // Iterate backwards through the edited range to maintain index integrity during deletions
    for (let i = numRows - 1; i >= 0; i--) {
      const rowData = currentValues[i];
      const statusValue = String(rowData[10]).toLowerCase().trim(); // Column K
      const physicalRow = startRow + i;

      // Normalize this status label, but preserve an existing start timestamp.
      if (statusValue === 'in progress') {
        // Reports expect the canonical capitalization for this workflow state.
        sheet.getRange(physicalRow, 11).setValue('In Progress');
        const existingTimestamp = rowData[timestampColumn_V - 1];
        // Repeated in-progress edits must not restart elapsed-time measurement.
        if (!existingTimestamp) {
          sheet.getRange(physicalRow, timestampColumn_V).setValue(new Date());
        }
      } 

      // Finalization needs both a recipient and an Archive sheet. The helper
      // receives the row snapshot, including the status as stored in the sheet.
      else if (statusValue === 'completed' || statusValue === 'flagged') {
        const recipient = rowData[emailColumn - 1]; // Column C; not normalized on this path.
        const archiveSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Archive');

        if (recipient && archiveSheet) {  // Otherwise leave the source row for review.
          archiveRowAndSendEmail(sheet, physicalRow, statusValue, recipient, rowData);
          // Flush any writes/deletion; a normal return does not prove archival
          // succeeded because the helper catches its internal errors.
          SpreadsheetApp.flush();
        }
      }
    }
  } catch (error) {
    // Existing behavior: log without rethrowing to the trigger caller.
    Logger.log('Error in onEdit: ' + error.toString());
  } finally {
    lock.releaseLock();
  }
}
