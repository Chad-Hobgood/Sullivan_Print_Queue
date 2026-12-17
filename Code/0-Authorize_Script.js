/**
 * Shared queue configuration and manual authorization entry point.
 * Original author: Chad Hobgood, Engineering lead, 2025.
 *
 * All files in Code/ share the Apps Script project namespace. This constant is
 * consumed by intake, status edits, recovery, cleanup, and queue publishing.
 * Operational setup belongs in docs/triggers-and-operations.md; account quotas
 * and deployed permissions must be checked in the running Apps Script project.
 */


const QUEUE_SHEET_NAME = "Form_Responses"; // Shared by callers; other sheet names remain local.

/**
 * Requests email/Sheets permissions by reading quota and external sheet names.
 * Run manually as the trigger owner. This does not install triggers, send mail,
 * or check the separate Print_Queue_Data destination's accessibility.
 */
function authorizeScript() {
  // Reading quota requires mail authorization without sending a test message.
  MailApp.getRemainingDailyQuota();

  // Data_Publishing uses openById() to write to a separate spreadsheet.
  // Opening it here requests the additional Google Sheets authorization.
  SpreadsheetApp.openById(DATA_PUBLISHING_TARGET_SPREADSHEET_ID).getName();

  // Form intake reads the live authorization roster in a separate spreadsheet.
  // The trigger owner must have at least viewer access to this spreadsheet.
  SpreadsheetApp.openById(AUTHORIZED_USER_ROSTER_SPREADSHEET_ID).getName();

  Logger.log('Authorization function executed. Please check the permissions pop-up.');
}
