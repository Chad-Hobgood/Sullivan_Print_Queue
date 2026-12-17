const assert = require('node:assert/strict');
const { loadAppsScript } = require('./apps-script');

/** Isolated clock, persistent properties, controls, owner mail, locks, and triggers. */
function academicPriorityFixture({ realSorter = false } = {}) {
  const state = {
    now: new Date(2026, 11, 17, 10).getTime(), control: 'OFF', deadline: '',
    notes: {}, formats: {}, writes: [], props: {}, sent: [], logs: [], triggers: [],
    owner: 'automation@example.com', locked: false, lockAvailable: true,
    sortCalls: 0, flushes: [], sortError: false, mailError: false,
    stopDuringSort: false, defer: false, missingTools: false, missingQueue: false,
    flushError: false, activeMissing: false, opened: [], rows: [], queueMoves: [],
    validation: ['ON', 'OFF', 'PROCESSING..'], validationType: 'list',
  };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [state.now])); }
    static now() { return state.now; }
    static [Symbol.hasInstance](value) { return value instanceof Date; }
  }
  const tools = { getName: () => 'Automation_Tools', getParent: () => spreadsheet,
    getRange: address => {
      assert.ok(['G5', 'I5'].includes(address));
      const range = {
        getSheet: () => tools, getRow: () => 5, getColumn: () => address === 'G5' ? 7 : 9,
        getNumRows: () => 1, getNumColumns: () => 1,
        getValue: () => {
          if (address === 'I5' && state.offOnDeadlineRead) {
            state.offOnDeadlineRead = false;
            state.control = 'OFF';
          }
          return address === 'G5' ? state.control : state.deadline;
        },
        getDataValidation: () => state.validation === null ? null : {
          getCriteriaType: () => state.validationType,
          getCriteriaValues: () => state.validationType === 'range'
            ? [{ getValues: () => state.validation.map(value => [value]) }, true] : [state.validation, true],
        },
        setValue: value => {
          if (address === 'G5' && state.validation && !state.validation.includes(value)) {
            throw new Error('G5 data validation rejected ' + value);
          }
          state.writes.push([address, value]);
          if (address === 'G5') state.control = value;
          else state.deadline = value;
          return range;
        },
        setNote: note => { state.notes[address] = note; return range; },
        setNumberFormat: format => { state.formats[address] = format; return range; },
      };
      return range;
    },
  };
  const queue = {
    getLastRow: () => state.rows.length + 1, getLastColumn: () => 30,
    getRange: (row, column, count, width) => ({ row, count,
      getValues: () => state.rows.slice(row - 2, row - 2 + count).map(cells => cells.slice(column - 1, column - 1 + width)),
    }),
    moveRows: (range, destination) => {
      assert.equal(state.locked, true);
      assert.match(state.control, /^PROCESSING(?:\.+|\u2026)$/i);
      state.queueMoves.push([range.row, range.count, destination]);
      state.rows.splice(destination - 2, 0, ...state.rows.splice(range.row - 2, range.count));
    },
  };
  const spreadsheet = {
    getId: () => 'fixture-workbook', getUrl: () => 'https://example.com/fixture',
    getSheetByName: name => {
      if (name === 'Automation_Tools') return state.missingTools ? null : tools;
      assert.equal(name, 'Form_Responses');
      return state.missingQueue ? null : queue;
    },
  };
  const lock = {
    waitLock: timeout => {
      assert.equal(timeout, 30000);
      assert.equal(state.locked, false);
      if (!state.lockAvailable) throw new Error('Lock timed out');
      state.locked = true;
    },
    tryLock: timeout => {
      assert.equal(timeout, 0);
      assert.equal(state.locked, false);
      state.locked = state.lockAvailable;
      return state.locked;
    },
    releaseLock: () => { assert.equal(state.locked, true); state.locked = false; },
  };
  function trigger(name, type, source = 'fixture-workbook') {
    return { getHandlerFunction: () => name, getEventType: () => type, getTriggerSourceId: () => source };
  }
  const scriptApp = {
    EventType: { ON_EDIT: 'edit', CLOCK: 'clock' },
    getProjectTriggers: () => state.triggers.slice(),
    deleteTrigger: item => state.triggers.splice(state.triggers.indexOf(item), 1),
    newTrigger: name => {
      let type, source;
      const builder = {
        timeBased: () => { type = 'clock'; return builder; },
        everyMinutes: minutes => { assert.equal(minutes, 1); return builder; },
        forSpreadsheet: sheet => { assert.equal(sheet, spreadsheet); source = sheet.getId(); return builder; },
        onEdit: () => { type = 'edit'; return builder; },
        create: () => { const item = trigger(name, type, source); state.triggers.push(item); return item; },
      };
      return builder;
    },
  };
  const properties = {
    getProperty: key => state.props[key] === undefined ? null : state.props[key],
    setProperty: (key, value) => { state.props[key] = value; return properties; },
  };
  const globals = {
    Date: Clock, QUEUE_SHEET_NAME: 'Form_Responses',
    PropertiesService: { getScriptProperties: () => properties },
    LockService: { getScriptLock: () => lock, getDocumentLock: () => { throw new Error('Priority must use queue script lock'); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => state.owner }) },
    MailApp: {
      getRemainingDailyQuota: () => 100,
      sendEmail: mail => { if (state.mailError) throw new Error('Mail unavailable'); state.sent.push(mail); },
    },
    Logger: { log: message => state.logs.push(message) }, ScriptApp: scriptApp,
    SpreadsheetApp: {
      DataValidationCriteria: { VALUE_IN_LIST: 'list', VALUE_IN_RANGE: 'range' },
      getActiveSpreadsheet: () => state.activeMissing ? null : spreadsheet,
      openById: id => { assert.equal(id, 'fixture-workbook'); state.opened.push(id); return spreadsheet; },
      flush: () => {
        state.flushes.push(state.control);
        if (state.flushError && /^PROCESSING(?:\.+|\u2026)$/i.test(state.control)) {
          state.flushError = false;
          throw new Error('Flush failed');
        }
      },
    },
    sortAcademicPriorityQueue_: (sheet, canContinue) => {
      assert.equal(sheet, queue);
      assert.equal(state.locked, true);
      assert.match(state.control, /^PROCESSING(?:\.+|\u2026)$/i);
      assert.equal(state.flushes.at(-1), state.control);
      state.sortCalls++;
      if (state.stopDuringSort) state.control = 'OFF';
      if (state.expireDuringSort) state.now = stored().expiresAt;
      if (state.exhaustBudget) state.now += 25000;
      state.canContinue = canContinue();
      if (state.sortError) throw new Error('Sort failed');
      return { moves: 1, deferred: state.defer || !state.canContinue };
    },
  };
  if (realSorter) delete globals.sortAcademicPriorityQueue_;
  const files = ['Queue_Utils/Academic_Priority_Control.js', 'Queue_Utils/Setup_Academic_Priority.js'];
  if (realSorter) files.push('Queue_Utils/Sort_Academic_Priority_Queue.js');
  const api = loadAppsScript(files, ['onAcademicPriorityEdit', 'runAcademicPrioritySweep', 'updateAcademicPriority_',
    'getAcademicPriorityDeadline_', 'setupAcademicPriority'], globals);
  const stored = () => JSON.parse(state.props['ACADEMIC_PRIORITY_STATE_fixture-workbook']);
  const edit = (value, cell = 'G5', oldValue = state.control) => {
    if (cell === 'G5') state.control = value;
    else state.deadline = value;
    api.onAcademicPriorityEdit({ range: tools.getRange(cell), value, oldValue });
  };
  const sweep = () => api.updateAcademicPriority_(spreadsheet);
  return { state, api, tools, spreadsheet, trigger, stored, edit, sweep };
}

module.exports = { academicPriorityFixture };
