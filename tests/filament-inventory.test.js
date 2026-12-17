const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAppsScript } = require('./helpers/apps-script');

function setup({ lastRow = 10, lastColumn = 6, missing = false } = {}) {
  const state = { activeReads: 0, ranges: [], sorts: [], logs: [] };
  const sheet = {
    getLastRow: () => lastRow,
    getLastColumn: () => lastColumn,
    getRange: (...range) => {
      state.ranges.push(range);
      return { sort: options => state.sorts.push(options) };
    },
  };
  const spreadsheet = { getSheetByName: name => {
    assert.equal(name, 'Current_Filament_Inventory');
    return missing ? null : sheet;
  } };
  const api = loadAppsScript(['Queue_Utils/Sort_Current_Filament_Inventory.js'],
    ['sortCurrentFilamentInventory'], {
      SpreadsheetApp: { getActiveSpreadsheet: () => { state.activeReads++; return spreadsheet; } },
      Logger: { log: message => state.logs.push(message) },
    });
  return { state, api, spreadsheet, sheet };
}

test('manual sorter uses active spreadsheet and sorts every used column below row 7', () => {
  const f = setup();
  f.api.sortCurrentFilamentInventory();
  assert.equal(f.state.activeReads, 1);
  assert.deepEqual(f.state.ranges, [[8, 1, 3, 6]]);
  assert.deepEqual(f.state.sorts, [{ column: 1, ascending: true }]);
});

test('sorter uses supplied spreadsheet without reading the active spreadsheet', () => {
  const f = setup({ lastRow: 8, lastColumn: 1 });
  f.api.sortCurrentFilamentInventory(f.spreadsheet);
  assert.equal(f.state.activeReads, 0);
  assert.deepEqual(f.state.ranges, [[8, 1, 1, 1]]);
});

test('empty, header-only, and zero-column inventory do not request an invalid range', () => {
  for (const dimensions of [{ lastRow: 0 }, { lastRow: 7 }, { lastColumn: 0 }]) {
    const f = setup(dimensions);
    f.api.sortCurrentFilamentInventory();
    assert.deepEqual(f.state.ranges, []);
    assert.deepEqual(f.state.sorts, []);
  }
});

test('missing inventory fails with the sheet name before attempting a sort', () => {
  const f = setup({ missing: true });
  assert.throws(() => f.api.sortCurrentFilamentInventory(), /Sheet not found: Current_Filament_Inventory/);
  assert.deepEqual(f.state.ranges, []);
});

test('native sort failures propagate to the caller', () => {
  const f = setup();
  const failure = new Error('Spreadsheet unavailable');
  f.sheet.getRange = () => ({ sort: () => { throw failure; } });
  assert.throws(() => f.api.sortCurrentFilamentInventory(), error => error === failure);
});
