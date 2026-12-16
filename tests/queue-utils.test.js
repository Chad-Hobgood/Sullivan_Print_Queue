/** Run with Node: node tests/queue-utils.test.js. No external dependencies. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sources = [
  'Queue_Utils/Sort_Current_Filament_Inventory.js',
  'Queue_Utils/On_Automation_Tools_Edit.js',
  'Queue Handling/On_Edit.js',
].map(file => fs.readFileSync(path.join(__dirname, '../Code', file), 'utf8')).join('\n');

function setup() {
  const state = {
    value: 'ON', writes: [], events: [], lockAvailable: true, locked: false,
    lockCalls: 0, sortCalls: 0, missingInventory: false, sortError: false,
    rows: [['Zulu', 20, 'z-note'], ['Alpha', 10, 'a-note']],
  };
  const inventory = {
    getLastRow: () => state.rows.length + 7,
    getLastColumn: () => 3,
    getRange: (row, column, rows, columns) => {
      assert.deepEqual([row, column, rows, columns], [8, 1, state.rows.length, 3]);
      return { sort: options => {
        assert.deepEqual(options, { column: 1, ascending: true });
        assert.equal(state.value, 'PROCESSING...');
        assert.equal(state.locked, true);
        assert.equal(state.events.at(-1), 'flush:PROCESSING...');
        state.sortCalls++;
        if (state.sortError) throw new Error('Sort failed');
        state.rows.sort((a, b) => a[0].localeCompare(b[0]));
      } };
    },
  };
  const spreadsheet = { getSheetByName: name => {
    assert.equal(name, 'Current_Filament_Inventory');
    return state.missingInventory ? null : inventory;
  } };
  const sheet = { getName: () => 'Automation_Tools', getParent: () => spreadsheet };
  const range = {
    getSheet: () => sheet, getRow: () => 7, getColumn: () => 7,
    getNumRows: () => 1, getNumColumns: () => 1,
    getValue: () => state.value,
    setValue: value => { state.value = value; state.writes.push(value); },
  };
  const lock = {
    tryLock: timeout => {
      assert.equal(timeout, 0);
      state.lockCalls++;
      state.locked = state.lockAvailable;
      return state.locked;
    },
    releaseLock: () => { assert.equal(state.locked, true); state.locked = false; },
  };
  const api = new Function('SpreadsheetApp', 'LockService', 'Logger',
    'const QUEUE_SHEET_NAME = "Form_Responses";\n' + sources +
    '\nreturn { onAutomationToolsEdit, onEdit, sortCurrentFilamentInventory };')({
      getActiveSpreadsheet: () => spreadsheet,
      flush: () => state.events.push('flush:' + state.value),
    }, {
      getDocumentLock: () => lock,
      getScriptLock: () => { throw new Error('Utility must never take the queue lock'); },
    }, { log: () => {} });
  return { state, api, range, sheet, event: { range, value: 'ON' } };
}

const tests = {
  'G7 sorts complete data rows, preserves header boundary, flushes status, and resets OFF'() {
    const f = setup();
    f.api.onAutomationToolsEdit(f.event);
    assert.deepEqual(f.state.rows, [['Alpha', 10, 'a-note'], ['Zulu', 20, 'z-note']]);
    assert.deepEqual(f.state.writes, ['PROCESSING...', 'OFF']);
    assert.equal(f.state.events.at(-1), 'flush:OFF');
    assert.equal(f.state.locked, false);
  },
  'unrelated cells/sheets, bulk edits, other values, and missing events do nothing'() {
    const changes = [
      { getSheet: () => ({ getName: () => 'Other' }) },
      { getRow: () => 6 }, { getColumn: () => 6 },
      { getNumRows: () => 2 }, { getNumColumns: () => 2 },
    ];
    for (const change of changes) {
      const f = setup();
      f.api.onAutomationToolsEdit({ range: { ...f.range, ...change }, value: 'ON' });
      assert.equal(f.state.lockCalls, 0);
      assert.deepEqual(f.state.writes, []);
    }
    for (const value of ['OFF', 'PROCESSING...', undefined]) {
      const f = setup();
      f.api.onAutomationToolsEdit({ ...f.event, value });
      f.api.onAutomationToolsEdit();
      f.api.onAutomationToolsEdit({});
      assert.equal(f.state.lockCalls, 0);
    }
  },
  'delayed/duplicate events recheck current value and do not sort again'() {
    for (const value of ['OFF', 'PROCESSING...']) {
      const f = setup();
      f.state.value = value;
      f.api.onAutomationToolsEdit(f.event);
      assert.equal(f.state.sortCalls, 0);
      assert.deepEqual(f.state.writes, []);
      assert.equal(f.state.locked, false);
    }
    const f = setup();
    f.api.onAutomationToolsEdit(f.event);
    f.api.onAutomationToolsEdit(f.event);
    assert.equal(f.state.sortCalls, 1);
  },
  'busy utility lock returns immediately without changing the control'() {
    const f = setup();
    f.state.lockAvailable = false;
    f.api.onAutomationToolsEdit(f.event);
    assert.equal(f.state.lockCalls, 1);
    assert.deepEqual(f.state.writes, []);
    assert.equal(f.state.sortCalls, 0);
  },
  'missing inventory and failed sort reset OFF, release lock, and propagate failure'() {
    for (const problem of ['missingInventory', 'sortError']) {
      const f = setup();
      f.state[problem] = true;
      assert.throws(() => f.api.onAutomationToolsEdit(f.event), /Sheet not found|Sort failed/);
      assert.deepEqual(f.state.writes, ['PROCESSING...', 'OFF']);
      assert.equal(f.state.locked, false);
    }
  },
  'empty inventory is a successful no-op and resets OFF'() {
    const f = setup();
    f.state.rows = [];
    f.api.onAutomationToolsEdit(f.event);
    assert.equal(f.state.sortCalls, 0);
    assert.equal(f.state.value, 'OFF');
    assert.equal(f.state.locked, false);
  },
  'existing queue handler ignores G7; utility handler ignores queue status edits'() {
    const f = setup();
    f.api.onEdit(f.event);
    f.api.onAutomationToolsEdit({ range: {
      ...f.range, getSheet: () => ({ getName: () => 'Form_Responses' }),
      getRow: () => 2, getColumn: () => 11,
    }, value: 'Completed' });
    assert.equal(f.state.lockCalls, 0);
    assert.deepEqual(f.state.writes, []);
  },
};

for (const [name, test] of Object.entries(tests)) {
  test();
  console.log('PASS ' + name);
}
console.log(`${Object.keys(tests).length} queue utility tests passed.`);
