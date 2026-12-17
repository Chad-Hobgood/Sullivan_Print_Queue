/**
 * Read the live roster on every submission; do not cache membership between runs.
 * Current_Roster column D contains authorized email addresses.
 * The trigger owner needs read access to this separate spreadsheet.
 */
const AUTHORIZED_USER_ROSTER_SPREADSHEET_ID = '1Dka0vN0agkMPPL1JIHRnJBXHtxX-r9wUc64YGornzdE';

/** Returns a trimmed, lowercase comparison key; falsy input becomes blank. */
function normalizeQueueEmail_(email) {
  return String(email || '').trim().toLowerCase();
}

/**
 * Checks a nonblank email against all used rows of live Current_Roster column D.
 * No alias expansion, cache, or retry is applied; access/missing-sheet errors
 * propagate so intake can retain Authorization Pending for staff review.
 * @param {*} email Submitted address; normalized using the same rule as roster cells.
 * @return {boolean} Whether a normalized, nonblank exact match exists.
 */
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
  // Blank submissions never match blank roster entries.
  return submittedEmail !== '' && rosterEmails.some(([rosterEmail]) =>
    normalizeQueueEmail_(rosterEmail) === submittedEmail);
}
