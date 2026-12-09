/**
 * Made by Chadwick Hobgood, Engineering lead, 1/25/2026
 * 
 * Archive a finalized request and send its HTML/plain-text notification.
 * @param Sheet, this is the active sheet that we are working on
 * @param edited row, the row that has been changed
 * @param status, is the row been flagged or completed
 * @param recipent, the person the email needs to be sent to
 * @param rowData, relevant row data, mainly for flagged rows
 */
function archiveRowAndSendEmail(sheet, editedRow, status, recipient, rowData) {
  //get the data for the spreadsheet
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const archiveSheet = ss.getSheetByName('Archive');
  const toolsSheet = ss.getSheetByName('Automation_Tools'); // Updated capitalization
  //these are the columns that we will be looking for in specific 
  const timestampColumn_W = 23; 

  try {
    // 1. Validate email configuration before appending anything to the archive.
    const notification = buildPrintNotification_(status, rowData, toolsSheet);

    // 2. Append the data we already have in memory
    archiveSheet.appendRow(rowData);
    const newArchiveRow = archiveSheet.getLastRow();
    
    // 3. Set completion timestamp
    archiveSheet.getRange(newArchiveRow, timestampColumn_W).setValue(new Date());
    
    // 4. Set formulas in Archive (Z, AA, AB, AC, AD)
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

    // 6. Delete the row from the source sheet
    sheet.deleteRow(editedRow);
    
  } catch (error) {
    Logger.log('Critical Error in Archive/Delete: ' + error.toString());
  }
}
