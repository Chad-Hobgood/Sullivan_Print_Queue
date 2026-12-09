/**
 * Made by Chadwick Hobgood, Engineering lead, 1/25/2026
 * 
 * This function is triggered by a form submission. It adds the
 * VLOOKUP formulas to columns T and U, then checks live roster membership.
 * Unauthorized submissions are flagged, archived, and emailed under the queue lock.
 *
 * @param {Object} e The event object containing information about the form submission.
 */
function onFormSubmit(e) {
  const sheet = e.range.getSheet();
  const newRow = e.range.getRow();
  if (sheet.getName() !== QUEUE_SHEET_NAME || newRow <= 1) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    // Retain the request for review if the roster/configuration cannot be read.
    // A nonblank status also protects it from blank-status cleanup.
    sheet.getRange(newRow, 11).setValue('Authorization Pending');
  
    // Define the formulas. The row reference will be automatically updated by Google Sheets.
    const formulaT = '=IFERROR(VLOOKUP(M' + newRow + ', \'Current Printer Information\'!A:C, 3, FALSE), "In Queue or NA")';
    const formulaU = '=IFERROR(VLOOKUP(M' + newRow + ', \'Current Printer Information\'!A:C, 2, FALSE), "In Queue or NA")';
  
    // Set the formulas in the correct columns.
    sheet.getRange(newRow, 20).setFormula(formulaT); // Column T
    sheet.getRange(newRow, 21).setFormula(formulaU); // Column U

    const recipient = normalizeQueueEmail_(sheet.getRange(newRow, 3).getValue());
    if (isAuthorizedPrintUser_(recipient)) {
      sheet.getRange(newRow, 11).setValue('In Queue');
      return;
    }

    const toolsSheet = sheet.getParent().getSheetByName('Automation_Tools');
    if (!toolsSheet) throw new Error('Sheet not found: Automation_Tools');
    const flagReason = String(toolsSheet.getRange('C18').getValue()).trim();
    if (!flagReason) throw new Error('Authorization flag reason is missing in Automation_Tools C18');

    sheet.getRange(newRow, 11, 1, 2).setValues([['Flagged', flagReason]]);
    SpreadsheetApp.flush();

    // Scripted edits do not fire onEdit; finalize explicitly. Blank emails stay
    // flagged in the queue for staff review because there is no email recipient.
    if (recipient) {
      const rowData = sheet.getRange(newRow, 1, 1, sheet.getLastColumn()).getValues()[0];
      archiveRowAndSendEmail(sheet, newRow, 'flagged', recipient, rowData);
    }
  } finally {
    lock.releaseLock();
  }
}
