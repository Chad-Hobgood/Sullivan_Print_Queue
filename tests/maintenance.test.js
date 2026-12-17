const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAppsScript } = require('./helpers/apps-script');

function cleanup(sheet) {
  return loadAppsScript(['Queue Handling/Clean_Empty_Rows.js'], ['cleanupEmptyQueueRows'], {
    QUEUE_SHEET_NAME: 'Form_Responses', Logger: { log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: name => {
      assert.equal(name, 'Form_Responses');
      return sheet;
    } }) },
  }).cleanupEmptyQueueRows();
}

test('cleanup deletes blank K statuses from bottom to top and retains pending/active requests', () => {
  const statuses = [[''], ['Authorization Pending'], ['  '], ['In Queue'], ['Completed'], ['']];
  const deleted = [];
  cleanup({
    getLastRow: () => 7,
    getRange: (...range) => {
      assert.deepEqual(range, [2, 11, 6, 1]);
      return { getValues: () => statuses };
    },
    deleteRow: row => deleted.push(row),
  });
  assert.deepEqual(deleted, [7, 4, 2]);
});

test('cleanup does nothing for a missing or header-only queue', () => {
  cleanup(null);
  cleanup({ getLastRow: () => 1 });
});

function deduplicate(sheet) {
  return loadAppsScript(['Archiving/Remove_Archive_Duplicate_Rows.js'], ['removeDuplicateArchiveRows'], {
    Logger: { log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: name => {
      assert.equal(name, 'Archive');
      return sheet;
    } }) },
  }).removeDuplicateArchiveRows();
}

test('archive deduplication delegates to native removal with A:V as the comparison key', () => {
  const calls = [];
  deduplicate({ getLastRow: () => 5, getDataRange: () => ({
    removeDuplicates: columns => calls.push(columns),
  }) });
  assert.deepEqual(calls, [Array.from({ length: 22 }, (_, index) => index + 1)]);
});

test('archive deduplication skips missing and header-only sheets', () => {
  deduplicate(null);
  deduplicate({ getLastRow: () => 1 });
});
