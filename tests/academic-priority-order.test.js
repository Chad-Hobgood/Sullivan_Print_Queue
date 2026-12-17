const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAppsScript } = require('./helpers/apps-script');
const api = loadAppsScript(['Queue_Utils/Sort_Academic_Priority_Queue.js'],
  ['getAcademicPriorityOrder_', 'sortAcademicPriorityQueue_']);

function record(name, minute, type = 'Personal', status = 'In Queue') {
  const cells = Array(30).fill('');
  cells[0] = new Date(2026, 11, 17, 10, minute);
  cells[3] = name;
  cells[6] = type;
  cells[10] = status;
  cells[19] = '=VLOOKUP(M2,Printers,3,FALSE)';
  return { cells, validation: name + '-validation', note: name + '-note', format: name + '-format' };
}

function sheetFixture(records) {
  const state = { records: records.slice(), moves: [] };
  const sheet = {
    getLastRow: () => state.records.length + 1,
    getLastColumn: () => 30,
    getRange: (row, column, count, width) => ({ row, column, count, width,
      getValues: () => state.records.slice(row - 2, row - 2 + count).map(record => record.cells.slice(0, width)),
    }),
    moveRows: (range, destination) => {
      assert.ok(range.row >= 2 && destination >= 2 && range.row > destination);
      state.moves.push([range.row, range.count, destination]);
      const moved = state.records.splice(range.row - 2, range.count);
      state.records.splice(destination - 2, 0, ...moved);
    },
  };
  return { state, sheet };
}

test('academic priority groups precede personal projects, with FIFO and stable timestamp ties', () => {
  const records = [record('personal-new', 4), record('academic-new', 3, 'Academic/Club Project'),
    record('academic-old', 1, ' academic/club project '), record('personal-old', 0),
    record('academic-tie', 1, 'ACADEMIC/CLUB PROJECT'), record('similar label', 0, 'Academic Project')];
  const original = records.map(record => record.cells.slice());
  assert.deepEqual(api.getAcademicPriorityOrder_(records.map(record => record.cells)), [2, 4, 1, 3, 5, 0]);
  assert.deepEqual(records.map(record => record.cells), original);
});

test('priority sweep moves full records and contiguous blocks while preserving header and row metadata', () => {
  const personal = record('personal', 0);
  const first = record('first-academic', 1, 'Academic/Club Project');
  const second = record('second-academic', 2, 'Academic/Club Project');
  const f = sheetFixture([personal, first, second]);
  assert.deepEqual(api.sortAcademicPriorityQueue_(f.sheet, () => true), { moves: 1, deferred: false });
  assert.deepEqual(f.state.moves, [[3, 2, 2]]);
  assert.deepEqual(f.state.records, [first, second, personal]);
  assert.equal(f.state.records[0], first);
  assert.equal(f.state.records[0].cells[19], '=VLOOKUP(M2,Printers,3,FALSE)');
});

test('already ordered, single-record, and empty queues require no native moves', () => {
  for (const records of [[], [record('only', 0)],
    [record('academic', 1, 'Academic/Club Project'), record('personal', 0)]]) {
    const f = sheetFixture(records);
    assert.deepEqual(api.sortAcademicPriorityQueue_(f.sheet, () => true), { moves: 0, deferred: false });
    assert.deepEqual(f.state.moves, []);
  }
});

test('priority sweep defers blank-status intake rows without moving any records', () => {
  const f = sheetFixture([record('new submission', 0, 'Personal', '  '), record('academic', 1, 'Academic/Club Project')]);
  assert.deepEqual(api.sortAcademicPriorityQueue_(f.sheet, () => true), { moves: 0, deferred: true });
  assert.deepEqual(f.state.moves, []);
});

test('priority ordering rejects invalid timestamps and missing queue columns before moving rows', () => {
  for (const timestamp of ['', '2026-12-17', new Date('invalid'), null]) {
    const bad = record('bad', 0);
    bad.cells[0] = timestamp;
    const f = sheetFixture([bad]);
    assert.throws(() => api.sortAcademicPriorityQueue_(f.sheet, () => true), /submission timestamp/);
    assert.deepEqual(f.state.moves, []);
  }
  const f = sheetFixture([record('short schema', 0)]);
  f.sheet.getLastColumn = () => 7;
  assert.throws(() => api.sortAcademicPriorityQueue_(f.sheet, () => true), /A through K/);
});

test('priority sweep honors cancellation and propagates native move failures', () => {
  const f = sheetFixture([record('personal', 0), record('academic', 1, 'Academic/Club Project')]);
  assert.deepEqual(api.sortAcademicPriorityQueue_(f.sheet, () => false), { moves: 0, deferred: true });
  assert.deepEqual(f.state.moves, []);
  f.sheet.moveRows = () => { throw new Error('Move failed'); };
  assert.throws(() => api.sortAcademicPriorityQueue_(f.sheet, () => true), /Move failed/);
});

test('priority row moves preserve every record and FIFO invariants across varied permutations', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const records = Array.from({ length: 12 }, (_, index) => record(String(index), index % 5,
      index % 3 === 0 ? 'Academic/Club Project' : 'Personal'));
    let random = seed;
    for (let index = records.length - 1; index > 0; index--) {
      random = (random * 16807) % 2147483647;
      const other = random % (index + 1);
      [records[index], records[other]] = [records[other], records[index]];
    }
    const f = sheetFixture(records);
    api.sortAcademicPriorityQueue_(f.sheet, () => true);
    assert.deepEqual(new Set(f.state.records), new Set(records));
    let seenPersonal = false;
    const lastTime = [-Infinity, -Infinity];
    const lastOriginal = [-1, -1];
    for (const entry of f.state.records) {
      const group = entry.cells[6] === 'Academic/Club Project' ? 0 : 1;
      if (group === 1) seenPersonal = true;
      else assert.equal(seenPersonal, false);
      const time = entry.cells[0].getTime();
      assert.ok(time >= lastTime[group]);
      if (time === lastTime[group]) assert.ok(records.indexOf(entry) > lastOriginal[group]);
      lastTime[group] = time;
      lastOriginal[group] = records.indexOf(entry);
    }
    assert.equal(api.sortAcademicPriorityQueue_(f.sheet, () => true).moves, 0);
  }
});
