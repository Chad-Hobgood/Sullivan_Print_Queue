const { test } = require('node:test');
const assert = require('node:assert/strict');
const { academicPriorityFixture } = require('./helpers/academic-priority');

test('G5 ON persists priority, publishes six-month deadline in I5, and emails the effective account', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  assert.equal(f.state.control, 'ON');
  assert.equal(f.stored().enabled, true);
  assert.equal(f.state.deadline.getTime(), f.api.getAcademicPriorityDeadline_(new Date(f.state.now)).getTime());
  assert.equal(f.state.sortCalls, 1);
  assert.equal(f.state.sent.length, 1);
  assert.equal(f.state.sent[0].to, 'automation@example.com');
  assert.match(f.state.sent[0].body, /Turned ON/);
  assert.equal('htmlBody' in f.state.sent[0], false);
  assert.match(f.state.notes.G5, /FIFO/);
  assert.match(f.state.notes.I5, /Scheduled automatic shutoff/);
  assert.equal(f.state.locked, false);
});

test('priority sweeps use the exact processing label allowed by list dropdown validation', () => {
  for (const processing of ['PROCESSING..', 'PROCESSING...', 'PROCESSING....', 'PROCESSING\u2026']) {
    const f = academicPriorityFixture();
    f.state.validation = ['ON', 'OFF', processing];
    f.edit('ON');
    assert.ok(f.state.flushes.includes(processing));
    assert.equal(f.state.control, 'ON');
    assert.equal(f.state.sortCalls, 1);
    // A prior execution may have timed out while this exact label was displayed.
    f.state.control = processing;
    f.sweep();
    assert.equal(f.state.control, 'ON');
    assert.equal(f.stored().enabled, true);
    assert.equal(f.state.sortCalls, 2);
    assert.equal(f.state.sent.length, 1);
    assert.equal(f.state.locked, false);
  }
});

test('priority sweeps support range-backed processing dropdowns without changing validation', () => {
  const f = academicPriorityFixture();
  f.state.validationType = 'range';
  f.state.validation = ['ON', 'OFF', 'PROCESSING....', ''];
  f.edit('ON');
  assert.ok(f.state.flushes.includes('PROCESSING....'));
  assert.equal(f.state.sortCalls, 1);
  assert.equal(f.state.control, 'ON');
  assert.deepEqual(f.state.validation, ['ON', 'OFF', 'PROCESSING....', '']);
});

test('incompatible priority dropdowns fail before processing writes or queue movement', () => {
  const f = academicPriorityFixture();
  f.state.validation = ['ON', 'OFF'];
  assert.throws(() => f.edit('ON'), /G5 dropdown must include/);
  assert.equal(f.state.sortCalls, 0);
  assert.equal(f.state.control, 'ON');
  assert.ok(!f.state.writes.some(([cell, value]) => cell === 'G5' && String(value).startsWith('PROCESSING')));
  assert.match(f.state.notes.G5, /G5 dropdown must include/);
  assert.equal(f.state.locked, false);
});

test('priority sweeps retain the original processing label when G5 has no validation', () => {
  const f = academicPriorityFixture();
  f.state.validation = null;
  f.edit('ON');
  assert.ok(f.state.flushes.includes('PROCESSING..'));
  assert.equal(f.state.control, 'ON');
  assert.equal(f.state.sortCalls, 1);
});

test('recurring sweeps and duplicate ON events retain the original deadline without routine emails', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  const deadline = f.stored().expiresAt;
  f.state.now += 3600000;
  f.sweep();
  f.api.onAcademicPriorityEdit({ range: f.tools.getRange('G5'), value: 'ON', oldValue: 'OFF' });
  assert.equal(f.stored().expiresAt, deadline);
  assert.equal(f.state.control, 'ON');
  assert.equal(f.state.sent.length, 1);
  assert.equal(f.state.sortCalls, 3);
});

test('scheduled shutoff disables priority at the deadline and never reactivates automatically', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  const deadline = f.stored().expiresAt;
  f.state.now = deadline;
  f.sweep();
  f.sweep();
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.stored().enabled, false);
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  assert.equal(f.state.sortCalls, 1);
  assert.equal(f.state.sent.length, 2);
  assert.match(f.state.sent[1].body, /Automatically turned OFF/);
  assert.equal(f.stored().stoppedAt, deadline);
});

test('manual OFF clears the scheduled timestamp, and a later ON starts a fresh six-month period', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  const original = f.stored().expiresAt;
  f.state.now += 86400000;
  f.edit('OFF');
  f.sweep();
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  assert.equal(f.state.sortCalls, 1);
  assert.match(f.state.sent[1].body, /Turned OFF/);
  assert.match(f.state.sent[1].body, /Scheduled shutoff: Not scheduled/);
  assert.match(f.state.notes.I5, /Actually stopped at/);
  f.edit('ON');
  assert.ok(f.stored().expiresAt > original);
  assert.equal(f.state.deadline.getTime(), f.stored().expiresAt);
  assert.equal(f.state.sent.length, 3);
});

test('six-month anniversaries clamp month ends and retain time of day', () => {
  const f = academicPriorityFixture();
  for (const [start, year, month, day] of [
    [new Date(2026, 7, 31, 13, 45), 2027, 1, 28],
    [new Date(2027, 7, 31, 13, 45), 2028, 1, 29],
    [new Date(2026, 11, 17, 13, 45), 2027, 5, 17],
  ]) {
    const result = f.api.getAcademicPriorityDeadline_(start);
    assert.deepEqual([result.getFullYear(), result.getMonth(), result.getDate(), result.getHours(), result.getMinutes()],
      [year, month, day, 13, 45]);
  }
});

test('unrelated, missing, and bulk edit events do not touch priority controls', () => {
  const f = academicPriorityFixture();
  f.api.onAcademicPriorityEdit();
  f.api.onAcademicPriorityEdit({});
  const range = f.tools.getRange('G5');
  for (const changes of [
    { getRow: () => 7 }, { getColumn: () => 8 }, { getNumRows: () => 2 }, { getNumColumns: () => 2 },
    { getSheet: () => ({ getName: () => 'Other' }) },
  ]) f.api.onAcademicPriorityEdit({ range: { ...range, ...changes }, value: 'ON' });
  assert.deepEqual(f.state.props, {});
  assert.deepEqual(f.state.writes, []);
  assert.deepEqual(f.state.sent, []);
});

test('stale ON edit cannot override a newer OFF control value', () => {
  const f = academicPriorityFixture();
  f.api.onAcademicPriorityEdit({ range: f.tools.getRange('G5'), value: 'ON', oldValue: 'OFF' });
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.state.sortCalls, 0);
  assert.equal(f.state.sent.length, 1);
  assert.match(f.state.sent[0].body, /observed; current state reconciled to OFF/);
});

test('OFF edit events stop priority even when a sweep already restored live G5 to ON', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  f.api.onAcademicPriorityEdit({ range: f.tools.getRange('G5'), value: 'OFF', oldValue: 'ON' });
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.stored().enabled, false);
  assert.equal(f.stored().expiresAt, null);
  assert.equal(f.state.deadline, '');
  assert.equal(f.state.sortCalls, 1);
  assert.match(f.state.sent[1].body, /Turned OFF/);
  assert.equal(f.state.locked, false);
});

test('OFF selected during initial control rendering is preserved before queue movement', () => {
  const f = academicPriorityFixture();
  f.state.offOnDeadlineRead = true;
  f.edit('ON');
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.stored().enabled, false);
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  assert.equal(f.state.sortCalls, 0);
  assert.match(f.state.sent[0].body, /Turned OFF by a control edit before the sweep/);
  assert.equal(f.state.locked, false);
});

test('manual PROCESSING.. and I5 edits are reported and restored without extending the deadline', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  const deadline = f.stored().expiresAt;
  f.edit('PROCESSING..');
  assert.equal(f.state.control, 'ON');
  f.edit('2099-01-01', 'I5');
  assert.equal(f.state.deadline.getTime(), deadline);
  assert.equal(f.stored().expiresAt, deadline);
  assert.equal(f.state.sent.length, 3);
  assert.match(f.state.sent[1].body, /G5 edit/);
  assert.match(f.state.sent[2].body, /I5 was edited/);
});

test('I5 edits while no enabled period exists are cleared and reported', () => {
  const f = academicPriorityFixture();
  f.edit('2099-01-01', 'I5');
  assert.equal(f.state.deadline, '');
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.state.sortCalls, 0);
  assert.match(f.state.sent[0].body, /I5 was edited/);
});

test('scripted control or deadline changes are reconciled and emailed by the next sweep', () => {
  const f = academicPriorityFixture();
  f.state.control = 'ON';
  f.sweep();
  const deadline = f.stored().expiresAt;
  f.state.deadline = new Date(2099, 0, 1);
  f.sweep();
  assert.equal(f.state.deadline.getTime(), deadline);
  assert.match(f.state.sent[1].body, /outside the controller/);
  f.state.control = 'OFF';
  f.sweep();
  assert.equal(f.stored().enabled, false);
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  assert.match(f.state.sent[2].body, /Turned OFF/);
});

test('invalid G5 values disable sorting and notify the owner', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  f.edit('unexpected');
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.stored().enabled, false);
  assert.equal(f.state.deadline, '');
  assert.equal(f.state.sortCalls, 1);
  assert.match(f.state.sent[1].body, /Invalid G5/);
});

test('busy queue lock defers scheduled priority without changing cells or sending mail', () => {
  const f = academicPriorityFixture();
  f.state.control = 'ON';
  f.state.lockAvailable = false;
  f.sweep();
  assert.deepEqual(f.state.props, {});
  assert.deepEqual(f.state.writes, []);
  assert.deepEqual(f.state.sent, []);
  assert.equal(f.state.locked, false);
});

test('OFF entered during movement cancels further work and is not overwritten by ON cleanup', () => {
  const f = academicPriorityFixture();
  f.state.stopDuringSort = true;
  f.edit('ON');
  assert.equal(f.state.canContinue, false);
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.stored().enabled, false);
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  assert.match(f.state.sent[0].body, /control edit during the sweep/);
  assert.equal(f.state.locked, false);
});

test('expiry during movement cancels further work and resets G5 to OFF', () => {
  const f = academicPriorityFixture();
  f.state.expireDuringSort = true;
  f.edit('ON');
  assert.equal(f.state.canContinue, false);
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.stored().enabled, false);
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  assert.match(f.state.sent[0].body, /scheduled shutoff/);
});

test('a sweep exceeding its movement budget pauses without disabling the six-month period', () => {
  const f = academicPriorityFixture();
  f.state.exhaustBudget = true;
  f.edit('ON');
  assert.equal(f.state.canContinue, false);
  assert.equal(f.state.control, 'ON');
  assert.equal(f.stored().enabled, true);
  assert.equal(f.stored().lastError, '');
  assert.equal(f.state.locked, false);
});

test('sort failures reset processing to ON, release lock, and report only new errors until recovery', () => {
  const f = academicPriorityFixture();
  f.state.sortError = true;
  assert.throws(() => f.edit('ON'), /Sort failed/);
  assert.equal(f.state.control, 'ON');
  assert.equal(f.state.locked, false);
  assert.match(f.state.notes.G5, /Last sweep error: Sort failed/);
  assert.equal(f.state.sent.length, 1);
  assert.throws(() => f.sweep(), /Sort failed/);
  assert.equal(f.state.sent.length, 1);
  f.state.sortError = false;
  f.sweep();
  assert.equal(f.stored().lastError, '');
  assert.equal(f.state.sent.length, 2);
  assert.match(f.state.sent[1].body, /recovered/);
});

test('processing flush failures restore ON, preserve the deadline, and release the queue lock', () => {
  const f = academicPriorityFixture();
  f.state.flushError = true;
  assert.throws(() => f.edit('ON'), /Flush failed/);
  assert.equal(f.state.control, 'ON');
  assert.equal(f.state.locked, false);
  assert.equal(f.stored().enabled, true);
  assert.equal(f.state.sortCalls, 0);
  assert.match(f.state.sent[0].body, /Flush failed/);
});

test('mail failures retain pending notices for retry even after priority is OFF', () => {
  const f = academicPriorityFixture();
  f.state.mailError = true;
  assert.throws(() => f.edit('ON'), /Mail unavailable/);
  assert.equal(f.state.control, 'ON');
  assert.equal(f.state.locked, false);
  assert.ok(f.stored().pending.length);
  assert.match(f.state.notes.G5, /Email delivery pending/);
  assert.throws(() => f.edit('OFF'), /Mail unavailable/);
  assert.equal(f.stored().enabled, false);
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  f.state.mailError = false;
  f.sweep();
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.state.sent.length, 1);
  assert.match(f.state.sent[0].body, /Turned ON/);
  assert.match(f.state.sent[0].body, /Turned OFF/);
  assert.deepEqual(f.stored().pending, []);
});

test('unavailable effective email retains notices without discarding the enabled period', () => {
  const f = academicPriorityFixture();
  f.state.owner = '';
  assert.throws(() => f.edit('ON'), /running account email is unavailable/);
  assert.equal(f.state.control, 'ON');
  assert.ok(f.stored().pending.length);
  assert.equal(f.state.locked, false);
});

test('policy version changes send a configuration notice without renewing the deadline', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  const previous = f.stored();
  previous.version = 'old';
  f.state.props['ACADEMIC_PRIORITY_STATE_fixture-workbook'] = JSON.stringify(previous);
  f.sweep();
  assert.equal(f.stored().expiresAt, previous.expiresAt);
  assert.match(f.state.sent[1].body, /Policy changed from old to 3/);
});

test('upgrading an already disabled period clears its legacy deadline without repeated correction mail', () => {
  const f = academicPriorityFixture();
  f.edit('ON');
  const legacy = f.stored();
  legacy.enabled = false;
  legacy.stoppedAt = f.state.now;
  legacy.version = '2';
  f.state.props['ACADEMIC_PRIORITY_STATE_fixture-workbook'] = JSON.stringify(legacy);
  f.state.control = 'OFF';
  f.sweep();
  assert.equal(f.state.deadline, '');
  assert.equal(f.stored().expiresAt, null);
  assert.equal(f.stored().stoppedAt, legacy.stoppedAt);
  assert.equal(f.state.sortCalls, 1);
  assert.equal(f.state.sent.length, 2);
  assert.match(f.state.sent[1].body, /Scheduled shutoff: Not scheduled/);
  f.sweep();
  assert.equal(f.state.deadline, '');
  assert.equal(f.state.sent.length, 2);
});

test('missing sheets fail clearly and always release an acquired queue lock', () => {
  const f = academicPriorityFixture();
  f.state.missingTools = true;
  assert.throws(() => f.sweep(), /Sheet not found: Automation_Tools/);
  assert.equal(f.state.locked, false);
  f.state.missingTools = false;
  f.state.missingQueue = true;
  assert.throws(() => f.edit('ON'), /Sheet not found: Form_Responses/);
  assert.equal(f.state.control, 'ON');
  assert.equal(f.state.locked, false);
});

test('scheduled entry point requires setup and opens the configured workbook explicitly', () => {
  const f = academicPriorityFixture();
  assert.throws(() => f.api.runAcademicPrioritySweep(), /Run setupAcademicPriority/);
  f.state.props.ACADEMIC_PRIORITY_SPREADSHEET_ID = 'fixture-workbook';
  f.api.runAcademicPrioritySweep();
  assert.deepEqual(f.state.opened, ['fixture-workbook']);
  assert.equal(f.state.sortCalls, 0);
});

test('enabled controller and real sorter continuously integrate incoming rows, then stop moving after OFF', () => {
  const f = academicPriorityFixture({ realSorter: true });
  const row = (name, offset, type, status = 'In Queue') => {
    const cells = Array(30).fill('');
    cells[0] = new Date(f.state.now + offset);
    cells[3] = name; cells[6] = type; cells[10] = status;
    return cells;
  };
  const personal = row('personal', -3000, 'Personal');
  const academic = row('academic', -2000, 'Academic/Club Project');
  f.state.rows.push(personal, academic);
  f.edit('ON');
  assert.deepEqual(f.state.rows, [academic, personal]);
  const incoming = row('incoming', -1000, 'Academic/Club Project', '');
  f.state.rows.push(incoming);
  f.sweep();
  assert.deepEqual(f.state.rows, [academic, personal, incoming]);
  incoming[10] = 'In Queue';
  f.sweep();
  assert.deepEqual(f.state.rows, [academic, incoming, personal]);
  f.edit('OFF');
  const later = row('later', 0, 'Academic/Club Project');
  f.state.rows.push(later);
  f.sweep();
  assert.deepEqual(f.state.rows, [academic, incoming, personal, later]);
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.state.sent.length, 2);
});
