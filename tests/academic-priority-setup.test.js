const { test } = require('node:test');
const assert = require('node:assert/strict');
const { academicPriorityFixture } = require('./helpers/academic-priority');

test('priority setup installs one edit trigger and one minute sweep, with notes and an owner notice', () => {
  const f = academicPriorityFixture();
  f.api.setupAcademicPriority();
  assert.deepEqual(f.state.triggers.map(trigger => [trigger.getHandlerFunction(), trigger.getEventType()]),
    [['onAcademicPriorityEdit', 'edit'], ['runAcademicPrioritySweep', 'clock']]);
  assert.equal(f.state.props.ACADEMIC_PRIORITY_SPREADSHEET_ID, 'fixture-workbook');
  assert.match(f.state.notes.G5, /every minute/);
  assert.equal(f.state.sent.length, 1);
  assert.match(f.state.sent[0].body, /2 triggers created/);
  assert.equal(f.state.control, 'OFF');
  assert.equal(f.state.locked, false);
});

test('rerunning priority setup removes duplicate or mismatched own triggers and preserves unrelated handlers', () => {
  const f = academicPriorityFixture();
  const unrelated = f.trigger('onAutomationToolsEdit', 'edit');
  f.state.triggers = [unrelated, f.trigger('onAcademicPriorityEdit', 'edit'),
    f.trigger('onAcademicPriorityEdit', 'edit'), f.trigger('runAcademicPrioritySweep', 'edit'),
    f.trigger('runAcademicPrioritySweep', 'clock')];
  f.api.setupAcademicPriority();
  assert.equal(f.state.triggers.length, 3);
  assert.ok(f.state.triggers.includes(unrelated));
  assert.match(f.state.sent[0].body, /0 triggers created, 2 duplicate/);
  f.api.setupAcademicPriority();
  assert.equal(f.state.triggers.length, 3);
  assert.match(f.state.sent[1].body, /0 triggers created, 0 duplicate/);
});

test('priority setup honors an existing ON control and leaves repeated setup deadlines unchanged', () => {
  const f = academicPriorityFixture();
  f.state.control = 'ON';
  f.api.setupAcademicPriority();
  const deadline = f.stored().expiresAt;
  f.state.now += 86400000;
  f.api.setupAcademicPriority();
  assert.equal(f.state.control, 'ON');
  assert.equal(f.stored().expiresAt, deadline);
  assert.equal(f.state.triggers.length, 2);
});

test('priority setup rejects missing workbook, required sheets, or owner identity before installing triggers', () => {
  for (const [property, value, message] of [
    ['activeMissing', true, /spreadsheet-bound/], ['missingTools', true, /Setup requires/],
    ['missingQueue', true, /Setup requires/], ['owner', '', /owner email is unavailable/],
  ]) {
    const f = academicPriorityFixture();
    f.state[property] = value;
    assert.throws(() => f.api.setupAcademicPriority(), message);
    assert.deepEqual(f.state.triggers, []);
    assert.deepEqual(f.state.props, {});
  }
});

test('priority setup rejects incompatible G5 validation before creating triggers', () => {
  for (const type of ['list', 'checkbox']) {
    const f = academicPriorityFixture();
    f.state.validationType = type;
    f.state.validation = ['ON', 'OFF'];
    assert.throws(() => f.api.setupAcademicPriority(), /G5 (dropdown must include|must use a dropdown)/);
    assert.deepEqual(f.state.triggers, []);
    assert.deepEqual(f.state.props, {});
  }
});
