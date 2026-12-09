/** Run with Node: node tests/queue-handling.test.js. No external dependencies. */
function runQueueHandlingTests(sources) {
  const results = [];
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const test = (name, run) => {
    run();
    results.push(name);
  };
  const unauthorizedReason = 'Not Currently Authorized User';
  const contact = 'eng-vil-lab-gradasst@ncsu.edu';

  function setup(email = 'student@ncsu.edu') {
    const state = {
      roster: [['student@ncsu.edu']], rosterReads: 0,
      rosterError: false, missingRoster: false, reason: unauthorizedReason,
      reasonList: [unauthorizedReason, 'Slicing issue'], sent: [], warnings: [],
      archived: [], deleted: [], events: [], locked: false, mailError: false,
    };
    const row = Array(30).fill('');
    row[0] = new Date(Date.now() - 120000);
    row[2] = email;
    const queue = {
      getName: () => 'Form_Responses', getParent: () => spreadsheet,
      getLastColumn: () => row.length, getLastRow: () => 2,
      getRange: (r, c, rows = 1, columns = 1) => ({
        getValue: () => row[c - 1],
        getValues: () => r === 1 ? [Array(30).fill(''), row.slice()] : [row.slice(c - 1, c - 1 + columns)],
        setValue: value => { row[c - 1] = value; },
        setValues: values => { values[0].forEach((value, index) => { row[c - 1 + index] = value; }); },
        setFormula: value => { row[c - 1] = value; },
      }),
      deleteRow: r => { state.deleted.push(r); state.events.push('delete'); },
    };
    const tools = {
      getRange: address => ({
        getValue: () => { check(address === 'C18', 'Unexpected configuration cell'); return state.reason; },
        getValues: () => { check(address === 'C5:C', 'Unexpected reason range'); return state.reasonList.map(value => [value]); },
      }),
    };
    const archive = {
      appendRow: values => { state.archived.push(values.slice()); state.events.push('append'); },
      getLastRow: () => state.archived.length + 1,
      getRange: (r, c, rows, columns) => ({
        setValue: value => { check(c === 23 && value instanceof Date, 'Missing archive timestamp W'); },
        setFormulas: values => { check(c === 26 && columns === 5 && values[0].length === 5, 'Missing archive duration formulas'); },
      }),
    };
    const spreadsheet = {
      getSheetByName: name => ({ Form_Responses: queue, Automation_Tools: tools, Archive: archive })[name],
    };
    const SpreadsheetApp = {
      flush: () => {}, getActiveSpreadsheet: () => spreadsheet,
      openById: id => {
        check(id === '1Dka0vN0agkMPPL1JIHRnJBXHtxX-r9wUc64YGornzdE', 'Wrong roster spreadsheet');
        state.rosterReads++;
        if (state.rosterError) throw new Error('Roster access denied');
        return { getSheetByName: name => {
          check(name === 'Current_Roster', 'Wrong roster sheet');
          return state.missingRoster ? null : {
            getLastRow: () => state.roster.length,
            getRange: (r, c, rows, columns) => {
              check(r === 1 && c === 4 && rows === state.roster.length && columns === 1, 'Wrong roster range');
              return { getValues: () => state.roster };
            },
          };
        } };
      },
    };
    const lock = {
      waitLock: () => { check(!state.locked, 'Lock already held'); state.locked = true; },
      tryLock: () => { state.locked = true; return true; },
      releaseLock: () => { state.locked = false; },
    };
    const api = new Function('SpreadsheetApp', 'LockService', 'MailApp', 'Logger', 'console',
      'const QUEUE_SHEET_NAME = "Form_Responses";\n' + Object.values(sources).join('\n') +
      '\nreturn { onFormSubmit, onEdit, buildPrintNotification_, archiveRowAndSendEmail, processAnyRemainingStatusItems };')(
      SpreadsheetApp, { getScriptLock: () => lock },
      { sendEmail: message => {
        if (state.mailError) throw new Error('Mail unavailable');
        state.sent.push(message); state.events.push('email');
      } },
      { log: () => {} }, { warn: message => state.warnings.push(message) });
    return { state, row, queue, tools, api, submit: () => api.onFormSubmit({ range: {
      getSheet: () => queue, getRow: () => 2,
    } }) };
  }

  test('Authorized emails match case/whitespace and preserve intake formulas', () => {
    const f = setup('  STUDENT@NCSU.EDU ');
    f.state.roster = [[''], [' Student@ncsu.edu ']];
    f.submit();
    check(f.row[10] === 'In Queue', 'Authorized request was not queued');
    check(f.row[19].includes('VLOOKUP(M2') && f.row[20].includes('VLOOKUP(M2'), 'Lookup formulas lost');
    check(!f.state.sent.length && !f.state.archived.length && !f.state.locked, 'Unexpected finalization or held lock');
  });
  test('Unauthorized submission flags, archives, emails, then deletes', () => {
    const f = setup('outsider@ncsu.edu');
    f.submit();
    check(f.row[10] === 'Flagged' && f.row[11] === unauthorizedReason, 'Wrong flag/status');
    check(f.state.archived[0][10] === 'Flagged' && f.state.archived[0][11] === unauthorizedReason, 'Archive lost flag');
    check(f.state.events.join(',') === 'append,email,delete', 'Incorrect side-effect order');
    const mail = f.state.sent[0];
    check(mail.to === 'outsider@ncsu.edu' && mail.body.includes(contact), 'Wrong recipient/contact');
    check(mail.htmlBody.includes('mailto:' + contact) && mail.htmlBody.includes(unauthorizedReason), 'Missing HTML reason/contact');
    check(!f.state.locked, 'Lock not released');
  });
  test('Membership is refreshed for each submission', () => {
    const f = setup();
    f.submit();
    f.state.roster = [['other@ncsu.edu']];
    f.submit();
    check(f.state.rosterReads === 2 && f.row[10] === 'Flagged', 'Stale roster membership used');
  });
  test('Roster failure or missing sheet retains pending request without email/archive/delete', () => {
    for (const problem of ['rosterError', 'missingRoster']) {
      const f = setup();
      f.state[problem] = true;
      let failed = false;
      try { f.submit(); } catch (error) { failed = true; }
      check(failed && f.row[10] === 'Authorization Pending', 'Roster failure did not stop authorization');
      f.api.processAnyRemainingStatusItems();
      check(!f.state.archived.length && !f.state.sent.length && !f.state.deleted.length && !f.state.locked, 'Failure caused side effects or held lock');
    }
  });
  test('Missing C18 retains pending status; configured C18 is used dynamically', () => {
    const f = setup('outsider@ncsu.edu');
    f.state.reason = '';
    let failed = false;
    try { f.submit(); } catch (error) { failed = true; }
    check(failed && f.row[10] === 'Authorization Pending' && !f.state.archived.length, 'Blank reason accepted');
    f.state.reason = 'Roster membership required';
    f.state.reasonList.push(f.state.reason);
    f.submit();
    check(f.row[11] === f.state.reason && f.state.sent[0].body.includes(contact), 'C18 configuration not honored');
  });
  test('Empty roster authorizes nobody; blank email stays flagged for staff review', () => {
    const empty = setup();
    empty.state.roster = [];
    empty.submit();
    check(empty.row[10] === 'Flagged', 'Empty roster granted membership');
    const blank = setup('  ');
    blank.state.roster = [['']];
    blank.submit();
    blank.api.processAnyRemainingStatusItems();
    check(blank.row[10] === 'Flagged' && !blank.state.archived.length && !blank.state.sent.length, 'Blank email was processed');
  });
  test('Completion retains pickup location, windows, and policy in both email formats', () => {
    const f = setup();
    f.row[10] = 'Completed';
    f.api.archiveRowAndSendEmail(f.queue, 2, 'completed', f.row[2], f.row);
    const mail = f.state.sent[0];
    for (const content of [mail.body, mail.htmlBody]) {
      check(['EV Studio/Lounge', '72 hours', '96 hours', 'discarded'].every(text => content.includes(text)), 'Completion policy lost');
      check(!content.includes(contact), 'Authorization note leaked into completion email');
    }
  });
  test('Ordinary flags retain lab-assistant instructions without authorization note', () => {
    const f = setup();
    f.row[11] = 'Slicing issue';
    const mail = f.api.buildPrintNotification_('flagged', f.row, f.tools);
    check(mail.body.includes('Slicing issue') && mail.body.includes('lab assistant'), 'Flag details lost');
    check(!mail.body.includes(contact) && !mail.htmlBody.includes(contact), 'Authorization note leaked into ordinary flag');
  });
  test('Manual status edits use the shared authorization notification', () => {
    const f = setup();
    f.row[10] = 'Flagged';
    f.row[11] = unauthorizedReason;
    f.api.onEdit({ range: {
      getSheet: () => f.queue, getRow: () => 2, getColumn: () => 11, getNumRows: () => 1,
    } });
    check(f.state.sent.length === 1 && f.state.sent[0].body.includes(contact), 'Edit notification missed authorization note');
    check(f.state.deleted.length === 1 && !f.state.locked, 'Edit did not finalize/release lock');
  });
  test('Recovery uses the shared email and archives Flagged rather than Processing...', () => {
    const f = setup();
    f.row[10] = 'Flagged';
    f.row[11] = unauthorizedReason;
    f.api.processAnyRemainingStatusItems();
    check(f.state.archived[0][10] === 'Flagged', 'Recovery archived temporary status');
    check(f.state.sent[0].htmlBody.includes('mailto:' + contact), 'Recovery notification missed authorization note');
    check(f.state.deleted.length === 1 && !f.state.locked, 'Recovery did not finalize/release lock');
  });
  test('Submissions on other sheets or the header do nothing', () => {
    const f = setup();
    for (const [name, row] of [['Other sheet', 2], ['Form_Responses', 1]]) {
      f.api.onFormSubmit({ range: {
        getSheet: () => ({ getName: () => name }), getRow: () => row,
      } });
    }
    check(!f.state.rosterReads && !f.row[10] && !f.state.locked, 'Unrelated submission processed');
  });
  test('Sheet text is HTML-escaped; unknown flags show a fallback and log a warning', () => {
    const f = setup();
    const reason = '<img src=x onerror="alert(1)"> & \'review\'';
    f.row[11] = reason;
    f.state.reasonList.push(reason);
    const mail = f.api.buildPrintNotification_('flagged', f.row, f.tools);
    check(mail.body.includes(reason) && mail.htmlBody.includes('&lt;img'), 'HTML escaping/plain text incorrect');
    check(!mail.htmlBody.includes('<img') && mail.htmlBody.includes('&amp;'), 'Unsafe sheet markup in email');
    f.row[11] = 'Unknown reason';
    const fallback = f.api.buildPrintNotification_('flagged', f.row, f.tools);
    check(fallback.body.includes('requires review') && f.state.warnings.length === 1, 'Unknown reason behavior lost');
  });
  test('Email failure leaves the flagged source row intact for recovery', () => {
    const f = setup('outsider@ncsu.edu');
    f.state.mailError = true;
    f.submit();
    check(f.row[10] === 'Flagged' && !f.state.deleted.length && !f.state.locked, 'Failed email deleted request or held lock');
  });
  return results;
}

if (typeof module !== 'undefined' && require.main === module) {
  const fs = require('node:fs');
  const path = require('node:path');
  const directory = path.join(__dirname, '../Code/Queue Handling');
  const sources = Object.fromEntries(fs.readdirSync(directory)
    .filter(name => name.endsWith('.js'))
    .map(name => [name, fs.readFileSync(path.join(directory, name), 'utf8')]));
  const results = runQueueHandlingTests(sources);
  results.forEach(name => console.log('PASS ' + name));
  console.log(`${results.length} tests passed`);
}
