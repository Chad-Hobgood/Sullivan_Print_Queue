const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAppsScript } = require('./helpers/apps-script');

function setup({ lastRow = 3, lastColumn = 2, maxRows = 2, maxColumns = 1,
  targetLastRow = 18, missingSource = false, missingTarget = false } = {}) {
  const state = { reads: [], clears: [], writes: [], growth: [], opened: [], sourceNames: [], targetNames: [] };
  const source = {
    getLastRow: () => lastRow, getLastColumn: () => lastColumn,
    getRange: (...range) => {
      state.reads.push(range);
      return { getValues: () => {
        if (range[0] === 8) return state.inventory;
        if (range[1] === 4) return [['=HYPERLINK("unsafe")'], ['Second part']];
        if (range[1] === 11) return [['In Queue'], ['Completed']];
        return [['Metric', 'Count'], ['Requests', 42], ['', 0]];
      } };
    },
  };
  const target = {
    getLastRow: () => targetLastRow, getMaxRows: () => maxRows, getMaxColumns: () => maxColumns,
    insertRowsAfter: (...args) => { state.growth.push(['rows', ...args]); maxRows += args[1]; },
    insertColumnsAfter: (...args) => { state.growth.push(['columns', ...args]); maxColumns += args[1]; },
    clearContents: () => state.clears.push('all'),
    getRange: (...range) => ({
      clearContent: () => state.clears.push(range),
      setValues: values => state.writes.push({ range, values }),
      setRichTextValues: values => state.writes.push({ range, richText: values }),
    }),
  };
  const api = loadAppsScript([
    'Data_Publishing/Publish_Live_Queue_View.js',
    'Data_Publishing/Publish_Student_Filament_Inventory.js',
    'Data_Publishing/Publish_Print_Queue_Data.js',
  ], ['publishLiveQueueView', 'publishStudentFilamentInventory', 'publishPrintQueueData'], {
    QUEUE_SHEET_NAME: 'Form_Responses', Logger: { log() {} },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getSheetByName: name => {
        state.sourceNames.push(name);
        return missingSource ? null : source;
      } }),
      openById: id => {
        state.opened.push(id);
        return { getSheetByName: name => {
          state.targetNames.push(name);
          return missingTarget ? null : target;
        } };
      },
      newRichTextValue: () => ({ setText: text => ({ build: () => ({ text }) }) }),
    },
  });
  return { state, api };
}

test('live queue publishes aligned D/K values as text/status, grows sheet, and clears only A:B', () => {
  const f = setup();
  f.api.publishLiveQueueView();
  assert.deepEqual(f.state.reads, [[2, 4, 2, 1], [2, 11, 2, 1]]);
  assert.deepEqual(f.state.clears, [[2, 1, 17, 2]]);
  assert.deepEqual(f.state.growth, [['rows', 2, 1]]);
  assert.deepEqual(f.state.writes, [
    { range: [2, 1, 2, 1], richText: [[{ text: '=HYPERLINK("unsafe")' }], [{ text: 'Second part' }]] },
    { range: [2, 2, 2, 1], values: [['In Queue'], ['Completed']] },
  ]);
  assert.deepEqual(f.state.sourceNames, ['Form_Responses']);
  assert.deepEqual(f.state.targetNames, ['Live View']);
  assert.deepEqual(f.state.opened, ['1ImfrODXSZJnrlmCbZWgwmbRJWNhXBaKslvKlgOymGTs']);
});

test('empty queue clears stale output without reading or writing zero rows', () => {
  const f = setup({ lastRow: 1 });
  f.api.publishLiveQueueView();
  assert.deepEqual(f.state.reads, []);
  assert.deepEqual(f.state.writes, []);
  assert.deepEqual(f.state.clears, [[2, 1, 17, 2]]);
});

test('student inventory applies strict stock threshold and both note exclusions; writes only D13 down', () => {
  const f = setup({ lastRow: 16, maxRows: 13 });
  f.state.inventory = [
    ['Available', 101, '', ''], ['Boundary', 100, '', ''], ['Low', 99, '', ''],
    ['Hidden', 500, '', 'Note: Ignore in Student View'],
    ['Special', 500, '', 'Special Filament Request only'],
    ['Numeric string', '120', '', null], ['Invalid stock', 'unknown', '', ''],
    ['Zero', 0, '', ''], ['Blank', '', '', ''],
  ];
  f.api.publishStudentFilamentInventory();
  assert.deepEqual(f.state.reads, [[8, 1, 9, 4]]);
  assert.deepEqual(f.state.clears, [[13, 4, 6, 1]]);
  assert.deepEqual(f.state.writes, [{ range: [13, 4, 2, 1], values: [['Available'], ['Numeric string']] }]);
  assert.deepEqual(f.state.growth, [['rows', 13, 1]]);
  assert.deepEqual(f.state.sourceNames, ['Current_Filament_Inventory']);
  assert.deepEqual(f.state.targetNames, ['Live View']);
});

test('header-only inventory removes stale names without an invalid source range', () => {
  const f = setup({ lastRow: 7, maxRows: 20 });
  f.api.publishStudentFilamentInventory();
  assert.deepEqual(f.state.reads, []);
  assert.deepEqual(f.state.writes, []);
  assert.deepEqual(f.state.clears, [[13, 4, 6, 1]]);
});

test('dashboard publishing copies the full rectangle including blanks and grows both dimensions', () => {
  const f = setup();
  f.api.publishPrintQueueData();
  assert.deepEqual(f.state.reads, [[1, 1, 3, 2]]);
  assert.deepEqual(f.state.clears, ['all']);
  assert.deepEqual(f.state.growth, [['rows', 2, 1], ['columns', 1, 1]]);
  assert.deepEqual(f.state.writes, [{ range: [1, 1, 3, 2], values: [['Metric', 'Count'], ['Requests', 42], ['', 0]] }]);
  assert.deepEqual(f.state.sourceNames, ['Dashboard_Data_Link']);
  assert.deepEqual(f.state.targetNames, ['Print_Queue_Data']);
  assert.deepEqual(f.state.opened, ['14Tf89-Ykxk3q7-kend86jd6PuFRmsbw9c9vO0er8z_U']);
});

test('empty dashboard clears old contents without a zero-size range', () => {
  const f = setup({ lastRow: 0, lastColumn: 0 });
  f.api.publishPrintQueueData();
  assert.deepEqual(f.state.reads, []);
  assert.deepEqual(f.state.writes, []);
  assert.deepEqual(f.state.clears, ['all']);
});

for (const name of ['publishLiveQueueView', 'publishStudentFilamentInventory', 'publishPrintQueueData']) {
  test(`${name} fails before clearing output when source or target is missing`, () => {
    for (const option of ['missingSource', 'missingTarget']) {
      const f = setup({ [option]: true });
      assert.throws(() => f.api[name](), /sheet not found/i);
      assert.deepEqual(f.state.clears, []);
      assert.deepEqual(f.state.writes, []);
    }
  });
}
