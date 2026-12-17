const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAppsScript } = require('./helpers/apps-script');

const steps = ['updateAssistantMetrics', 'Printer_wear_leveling', 'Request_and_Completion_Distribution',
  'updateTopTenDashboards', 'updateFlagReasonCounts', 'updateProjectTypeCounts', 'updateTimeDelayAnalysis'];

function logging(failure) {
  const state = { calls: [], logs: [], errors: [] };
  const globals = Object.fromEntries(steps.map(name => [name, () => {
    state.calls.push(name);
    if (name === failure) throw new Error('Report unavailable');
  }]));
  const api = loadAppsScript(['Logging/Run_Logging_Updates.js'], ['runLoggingUpdates'], {
    ...globals, Logger: { log: message => state.logs.push(message) },
    console: { error: message => state.errors.push(message) },
  });
  return { state, api };
}

test('logging handler runs all seven writers once in the documented order', () => {
  const f = logging();
  f.api.runLoggingUpdates();
  assert.deepEqual(f.state.calls, steps);
  assert.match(f.state.logs.at(-1), /Completed at/);
  assert.deepEqual(f.state.errors, []);
});

test('logging handler reports failure and stops before running subsequent writers', () => {
  const f = logging(steps[2]);
  assert.throws(() => f.api.runLoggingUpdates(), /Report unavailable/);
  assert.deepEqual(f.state.calls, steps.slice(0, 3));
  assert.match(f.state.errors[0], /Request_and_Completion_Distribution failed: Report unavailable/);
  assert.ok(!f.state.logs.some(message => message.includes('Completed at')));
});

const project = loadAppsScript(['Logging/Project_Type_Counts.js'],
  ['getAcademicYearMonths_', 'getCurrentProjectTypes_']);

test('academic year spans August through July across both sides of the boundary', () => {
  for (const [reference, startYear] of [[new Date(2026, 6, 31), 2025], [new Date(2026, 7, 1), 2026]]) {
    const months = project.getAcademicYearMonths_(reference);
    assert.equal(months.length, 12);
    assert.deepEqual(months.map(date => [date.getFullYear(), date.getMonth(), date.getDate()]),
      Array.from({ length: 12 }, (_, index) => {
        const expected = new Date(startYear, 7 + index, 1);
        return [expected.getFullYear(), expected.getMonth(), 1];
      }));
  }
});

test('project type configuration trims, deduplicates, and ignores blank values', () => {
  const types = project.getCurrentProjectTypes_({
    getLastRow: () => 10,
    getRange: (...range) => {
      assert.deepEqual(range, [5, 2, 6, 1]);
      return { getValues: () => [[' Class '], ['Class'], ['Personal'], [''], [null], ['  ']] };
    },
  });
  assert.deepEqual(types, ['Class', 'Personal']);
  assert.deepEqual(project.getCurrentProjectTypes_({ getLastRow: () => 4 }), []);
});
