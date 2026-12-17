/**
 * Publishes available filament names to the target sheet's student view.
 * Intended for a daily time-driven trigger.
 * Reads A:D from row 8, requires numeric B > 100, and excludes the two note
 * phrases in D using case-sensitive substring matching. Replaces only D13 down.
 * Shares destination constants with Publish_Live_Queue_View.js; missing sheets
 * throw. Source sorting/publishing are not coordinated through a shared lock.
 */
function publishStudentFilamentInventory() {
  const source = SpreadsheetApp.getActiveSpreadsheet()
    .getSheetByName('Current_Filament_Inventory');
  if (!source) {
    throw new Error('Source sheet not found: Current_Filament_Inventory');
  }

  const target = SpreadsheetApp.openById(DATA_PUBLISHING_TARGET_SPREADSHEET_ID)
    .getSheetByName(DATA_PUBLISHING_TARGET_SHEET_NAME);
  if (!target) {
    throw new Error(`Target sheet not found: ${DATA_PUBLISHING_TARGET_SHEET_NAME}`);
  }

  const sourceLastRow = source.getLastRow();
  const inventoryRows = sourceLastRow >= 8
    ? source.getRange(8, 1, sourceLastRow - 7, 4).getValues()
    : [];
  // Exactly 100 is unavailable; numeric strings are accepted by Number().
  // Preserve source order, including repeated names, among qualifying records.
  const excludedNotes = ['Ignore in Student View', 'Special Filament Request'];
  const availableNames = inventoryRows
    .filter(row => Number(row[1]) > 100)
    .filter(row => !excludedNotes.some(note => String(row[3] || '').includes(note)))
    .map(row => [row[0]]);

  // D13 is independent of the queue publisher's A:B projection on the same sheet.
  const outputStartRow = 13;
  const requiredLastRow = outputStartRow + availableNames.length - 1;
  if (requiredLastRow > target.getMaxRows()) {
    target.insertRowsAfter(target.getMaxRows(), requiredLastRow - target.getMaxRows());
  }

  // Remove names from the previous run, including entries that no longer qualify.
  const targetLastRow = target.getLastRow();
  if (targetLastRow >= outputStartRow) {
    target.getRange(outputStartRow, 4, targetLastRow - outputStartRow + 1, 1).clearContent();
  }
  if (availableNames.length > 0) {
    target.getRange(outputStartRow, 4, availableNames.length, 1).setValues(availableNames);
  }

  Logger.log(`Published ${availableNames.length} filament names to ${DATA_PUBLISHING_TARGET_SHEET_NAME}.`);
}
