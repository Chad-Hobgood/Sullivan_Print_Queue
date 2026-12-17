/**
 * Made by Chadwick Hobgood, Engineering lead, 1/25/2026
 * 
 * Finalizes one request in append -> timestamp/formulas -> email -> delete order.
 * The caller holds the queue script lock; this helper does not acquire one.
 * Operations are not transactional or idempotent. Caught errors are logged
 * without rethrowing, so a retry may duplicate an archive record or email.
 *
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet Source queue sheet.
 * @param {number} editedRow One-based source row to delete after email succeeds.
 * @param {string} status Normalized 'completed' or 'flagged' notification type.
 * @param {string} recipient Email address supplied by the caller.
 * @param {Array<*>} rowData Full row snapshot; K must contain its final status.
 */
function archiveRowAndSendEmail(sheet, editedRow, status, recipient, rowData) {
  // Archive/configuration are resolved against the active bound spreadsheet.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const archiveSheet = ss.getSheetByName('Archive');
  const toolsSheet = ss.getSheetByName('Automation_Tools'); // Flag reason configuration.
  // W is finalization time for both Completed and Flagged, not print-start time.
  const timestampColumn_W = 23; 

  try {
    // 1. Validate email configuration before appending anything to the archive.
    const notification = buildPrintNotification_(status, rowData, toolsSheet);

    // 2. Append the caller snapshot. A later failure does not roll this back.
    archiveSheet.appendRow(rowData);
    const newArchiveRow = archiveSheet.getLastRow();
    
    // 3. Stamp finalization time, including requests flagged without starting.
    archiveSheet.getRange(newArchiveRow, timestampColumn_W).setValue(new Date());
    
    // 4. Z:AD derive elapsed days from A (submitted), V (started), W (finalized).
    // Status comparisons use the capitalization preserved in the row snapshot.
    const formulas = [
      `=IF(K${newArchiveRow}="Completed", V${newArchiveRow}-A${newArchiveRow}, "Not Completed")`,
      `=W${newArchiveRow}-A${newArchiveRow}`,
      `=MAX(Z${newArchiveRow},AA${newArchiveRow})`,
      `=IF(W${newArchiveRow} <>"" , IF(K${newArchiveRow}="Completed", W${newArchiveRow}-V${newArchiveRow}, "Not Completed") , "Not Completed" )`,
      `=IF(W${newArchiveRow} <>"" , IF(K${newArchiveRow}="Completed", W${newArchiveRow}-A${newArchiveRow}, "Not Completed") , "Not Completed" )`
    ];
    archiveSheet.getRange(newArchiveRow, 26, 1, 5).setFormulas([formulas]);

    // 5. Send a styled email with an equivalent plain-text fallback.
    MailApp.sendEmail({
      to: recipient,
      subject: notification.subject,
      body: notification.body,
      htmlBody: notification.htmlBody,
      name: 'Sullivan Lab Assistants',
    });

    // 6. Delete only after email succeeds. A delete failure can cause a later
    // retry to send the same notification again; there is no completion ledger.
    sheet.deleteRow(editedRow);
    
  } catch (error) {
    // Callers receive no success/failure result and cannot automatically undo
    // the sweep's Processing... marker or distinguish a partially finished run.
    Logger.log('Critical Error in Archive/Delete: ' + error.toString());
  }
}
