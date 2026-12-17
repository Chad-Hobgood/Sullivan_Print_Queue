/**
 * Recovers Completed/Flagged rows more than one minute after submission (A).
 * Uses the queue script lock and scans upward because finalization deletes rows.
 * Requires a recipient; pending authorization and Processing... rows are skipped.
 * Archival errors can leave Processing... behind because the helper logs rather
 * than reports failure. Staff must investigate before retrying such rows.
 */
function processAnyRemainingStatusItems() {
  // A missing queue is a no-op for this scheduled maintenance path.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(QUEUE_SHEET_NAME);
  if (!sheet) return;

  // Yield this run if intake or a status edit keeps the script lock busy.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;

  // Release the acquired lock even if a read/write or finalization fails.
  try {
    const lastRow = sheet.getLastRow(); // Row 1 is the queue header.
    if (lastRow <= 1) return; // No request rows to recover.

    // Read once for eligibility and notification data; recheck live K before
    // claiming a candidate. No status-edit timestamp is recorded for the buffer.
    const data = sheet.getRange(1, 1, lastRow, sheet.getLastColumn()).getValues();
    const now = new Date().getTime();
    const safetyBufferMs = 60000; // 1 minute safety buffer

    // Start at the bottom and exclude the header at index 0. Status matching
    // tolerates case/whitespace, but the archived snapshot is not normalized.
    for (let i = data.length - 1; i >= 1; i--) {
      const rowData = data[i];
      const status = String(rowData[10]).toLowerCase().trim();
      const submissionTime = new Date(rowData[0]).getTime(); // Column A
      
      // Age is measured strictly from submission A, not from the latest edit.
      // An invalid submission timestamp produces NaN and fails this comparison.
      if ((status === 'completed' || status === 'flagged') && (now - submissionTime > safetyBufferMs)) {
        const physicalRow = i + 1; // Convert the zero-based snapshot index to a sheet row.
        const recipient = normalizeQueueEmail_(rowData[2]); // Column C
        // A missing address needs staff review; do not append repeated archive
        // copies while trying to send an email without a recipient.
        if (!recipient) continue;
        
        // Check that K is still final before writing the processing marker.
        const currentStatus = sheet.getRange(physicalRow, 11).getValue().toString().toLowerCase().trim();
        if (currentStatus === 'completed' || currentStatus === 'flagged') {
           sheet.getRange(physicalRow, 11).setValue('Processing...'); 
           SpreadsheetApp.flush(); // Publish the marker before beginning side effects.

           // Pass the pre-marker snapshot so Archive retains the final status.
           // A caught helper failure does not restore K or trigger another retry.
           archiveRowAndSendEmail(sheet, physicalRow, status, recipient, rowData);
           SpreadsheetApp.flush(); // Commit any archive writes and source deletion.
        }
      }
    }
  } catch (e) {
    // Existing behavior: errors stop this sweep and are logged, not propagated.
    Logger.log("Error in Sweeper: " + e.toString());
  } finally { // Runs after success, early return, or a caught failure.
    lock.releaseLock(); // Allow cooperating intake/edit executions to proceed.
  }
}
