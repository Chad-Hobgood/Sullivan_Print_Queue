/**
 * Read the live roster on every submission; do not cache membership between runs.
 * Current_Roster column D contains authorized email addresses.
 * The trigger owner needs read access to this separate spreadsheet.
 */
const AUTHORIZED_USER_ROSTER_SPREADSHEET_ID = '1Dka0vN0agkMPPL1JIHRnJBXHtxX-r9wUc64YGornzdE';

function normalizeQueueEmail_(email) {
  return String(email || '').trim().toLowerCase();
}

function isAuthorizedPrintUser_(email) {
  const rosterSheet = SpreadsheetApp.openById(AUTHORIZED_USER_ROSTER_SPREADSHEET_ID)
    .getSheetByName('Current_Roster');
  if (!rosterSheet) {
    throw new Error('Authorization roster sheet not found: Current_Roster');
  }

  const lastRow = rosterSheet.getLastRow();
  // Include every used row so membership does not depend on a header layout.
  const rosterEmails = lastRow >= 1
    ? rosterSheet.getRange(1, 4, lastRow, 1).getValues()
    : [];
  const submittedEmail = normalizeQueueEmail_(email);
  return submittedEmail !== '' && rosterEmails.some(([rosterEmail]) =>
    normalizeQueueEmail_(rosterEmail) === submittedEmail);
}
