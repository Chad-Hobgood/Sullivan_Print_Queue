/**
 * Persistent Academic/Club Project priority control for Automation_Tools!G5.
 * Script properties hold the authoritative six-calendar-month deadline and mail
 * outbox; I5 displays that deadline. Bump the policy version when changing this
 * feature's behavior so the next sweep emails the running account about deployment.
 * Unlike the independent G7 inventory utility, this module moves queue rows and
 * must share the script lock used by intake, status edits, and recovery.
 */
const ACADEMIC_PRIORITY_POLICY_VERSION = '3';
const ACADEMIC_PRIORITY_SPREADSHEET_KEY = 'ACADEMIC_PRIORITY_SPREADSHEET_ID';

/** Routes edits of G5/I5 to the controller; other sheets/cells/events are ignored. */
function onAcademicPriorityEdit(e) {
  if (!e || !e.range) return;
  const range = e.range;
  const sheet = range.getSheet();
  if (sheet.getName() !== 'Automation_Tools' || range.getRow() !== 5 ||
      ![7, 9].includes(range.getColumn()) || range.getNumRows() !== 1 || range.getNumColumns() !== 1) return;
  updateAcademicPriority_(sheet.getParent(), {
    kind: 'edit', cell: range.getColumn() === 7 ? 'G5' : 'I5',
    value: String(e.value === undefined ? '' : e.value),
    oldValue: String(e.oldValue === undefined ? '' : e.oldValue),
  });
}

/** One-minute trigger. OFF runs only reconcile controls and retry queued notices. */
function runAcademicPrioritySweep() {
  const id = PropertiesService.getScriptProperties().getProperty(ACADEMIC_PRIORITY_SPREADSHEET_KEY);
  if (!id) throw new Error('Run setupAcademicPriority() once as the automation owner.');
  updateAcademicPriority_(SpreadsheetApp.openById(id));
}

/** Returns a clamped six-month anniversary using the Apps Script runtime timezone. */
function getAcademicPriorityDeadline_(startedAt) {
  const deadline = new Date(startedAt.getTime());
  const day = deadline.getDate();
  deadline.setDate(1);
  deadline.setMonth(deadline.getMonth() + 6);
  const lastDay = new Date(deadline.getFullYear(), deadline.getMonth() + 1, 0).getDate();
  deadline.setDate(Math.min(day, lastDay));
  return deadline;
}

/** Recognizes processing labels without coupling state recovery to a period count. */
function isAcademicPriorityProcessing_(value) {
  return /^PROCESSING(?:\.+|\u2026)$/i.test(String(value).trim());
}

/**
 * Reads the exact permitted processing label from G5's existing dropdown.
 * Supports list- and range-backed validation without altering the rule or its UI.
 * With no validation, retains the original two-period label. An incompatible
 * rule fails before a processing write so Sheets never receives a rejected label.
 */
function getAcademicPriorityProcessingValue_(control) {
  const rule = control.getDataValidation();
  if (!rule) return 'PROCESSING..';
  const criteria = rule.getCriteriaType();
  const args = rule.getCriteriaValues();
  const types = SpreadsheetApp.DataValidationCriteria;
  let values;
  if (criteria === types.VALUE_IN_LIST) values = args[0];
  else if (criteria === types.VALUE_IN_RANGE) values = args[0].getValues().flat();
  else throw new Error('G5 must use a dropdown containing ON, OFF, and a PROCESSING label.');
  const labels = values.map(value => String(value));
  const processing = labels.find(isAcademicPriorityProcessing_);
  if (!labels.includes('ON') || !labels.includes('OFF') || !processing) {
    throw new Error('G5 dropdown must include ON, OFF, and PROCESSING followed by periods.');
  }
  return processing;
}

/**
 * Applies control transitions, optionally sweeps, then delivers queued audit mail.
 * All state and queue work is serialized under the queue's script lock. Scheduled
 * runs never wait for it; edit/setup calls wait up to 30 seconds. A busy scheduled
 * run simply retries on the next minute. Failures release the lock and propagate.
 */
function updateAcademicPriority_(spreadsheet, change) {
  const lock = LockService.getScriptLock();
  if (change) lock.waitLock(30000);
  else if (!lock.tryLock(0)) return;
  try {
    const tools = spreadsheet.getSheetByName('Automation_Tools');
    if (!tools) throw new Error('Sheet not found: Automation_Tools');
    const control = tools.getRange('G5');
    const deadlineCell = tools.getRange('I5');
    const properties = PropertiesService.getScriptProperties();
    const key = 'ACADEMIC_PRIORITY_STATE_' + spreadsheet.getId();
    const raw = properties.getProperty(key);
    const state = raw ? JSON.parse(raw) : {
      enabled: false, expiresAt: null, stoppedAt: null,
      version: ACADEMIC_PRIORITY_POLICY_VERSION, pending: [], lastError: '',
    };
    if (!Array.isArray(state.pending) || (state.enabled && !Number.isFinite(state.expiresAt))) {
      throw new Error('Academic priority state is invalid; investigate script properties before restarting.');
    }
    const previousDeadline = state.expiresAt;
    const save = () => {
      // An OFF period has no pending shutoff. Apply this invariant on every
      // save, including interrupted sweeps and older disabled state on upgrade.
      if (!state.enabled) state.expiresAt = null;
      properties.setProperty(key, JSON.stringify(state));
    };
    const notice = message => {
      const entry = `${new Date().toISOString()} | ${message}`;
      state.pending.push(entry);
      Logger.log('[Academic Priority] ' + entry);
    };

    if (state.version !== ACADEMIC_PRIORITY_POLICY_VERSION) {
      notice(`Policy changed from ${state.version} to ${ACADEMIC_PRIORITY_POLICY_VERSION}.`);
      state.version = ACADEMIC_PRIORITY_POLICY_VERSION;
    }
    if (change && change.kind === 'setup') notice(change.message);

    // Expiration is authoritative in properties, not in the user-editable I5
    // display. Repeated ON edits/sweeps cannot silently extend an active period.
    // OFF is a stop command even if an earlier sweep reset the cell to ON
    // before this edit trigger acquired the lock. An old ON event, by contrast,
    // must never override the live OFF value and restart a disabled period.
    const offEvent = change && change.kind === 'edit' && change.cell === 'G5' &&
      change.value.trim().toUpperCase() === 'OFF';
    let requested = offEvent ? 'OFF' : String(control.getValue()).trim().toUpperCase();
    const now = new Date();
    if (state.enabled && now.getTime() >= state.expiresAt) {
      state.enabled = false;
      state.stoppedAt = now.getTime();
      requested = 'OFF';
      notice('Automatically turned OFF after six calendar months.');
    } else if (requested === 'ON' && !state.enabled) {
      state.enabled = true;
      state.expiresAt = getAcademicPriorityDeadline_(now).getTime();
      state.stoppedAt = null;
      notice('Turned ON. Scheduled shutoff: ' + new Date(state.expiresAt).toISOString() + '.');
    } else if (requested === 'OFF' && state.enabled) {
      state.enabled = false;
      state.stoppedAt = now.getTime();
      notice('Turned OFF manually or by a scripted control change.');
    } else if (!['ON', 'OFF'].includes(requested) && !isAcademicPriorityProcessing_(requested)) {
      state.enabled = false;
      state.stoppedAt = now.getTime();
      notice('Invalid G5 value ' + JSON.stringify(requested) + '; restored OFF.');
    } else if (isAcademicPriorityProcessing_(requested) && !state.enabled && !(change && change.kind === 'edit')) {
      notice('Unrequested processing value restored to OFF; no enabled period exists.');
    }
    if (change && change.kind === 'edit') {
      const eventValue = change.value.trim().toUpperCase();
      if (change.cell === 'I5') {
        notice('I5 was edited; the authoritative scheduled shutoff was restored. Use OFF then ON to start a new period.');
      } else if (isAcademicPriorityProcessing_(eventValue) || eventValue !== requested) {
        // A delayed event describes an edit even when a newer value has won.
        notice(`G5 edit ${JSON.stringify(change.oldValue)} -> ${JSON.stringify(change.value)} observed; current state reconciled to ${state.enabled ? 'ON' : 'OFF'}.`);
      }
    }
    const displayed = deadlineCell.getValue();
    const displayChanged = previousDeadline === null ? displayed !== ''
      : !(displayed instanceof Date) || displayed.getTime() !== previousDeadline;
    if (raw && state.expiresAt === previousDeadline && displayChanged &&
        !(change && change.cell === 'I5')) {
      // Includes script/API edits, which do not fire spreadsheet edit triggers.
      notice('Scheduled shutoff display I5 changed outside the controller and was restored.');
    }
    save(); // Persist transitions/outbox before any sorting or mail side effects.
    // While enabled, the first render updates notes/I5 only. Writing ON here
    // could overwrite an OFF selected since the initial control read.
    renderAcademicPriority_(tools, state, !state.enabled);
    if (state.enabled && String(control.getValue()).trim().toUpperCase() === 'OFF') {
      state.enabled = false;
      state.stoppedAt = Date.now();
      notice('Turned OFF by a control edit before the sweep.');
      save();
      renderAcademicPriority_(tools, state);
    }

    let sortError = null;
    if (state.enabled) {
      const passEndsAt = Date.now() + 20000; // Stop starting additional moves after 20 seconds.
      try {
        const processing = getAcademicPriorityProcessingValue_(control);
        control.setValue(processing);
        SpreadsheetApp.flush();
        const queue = spreadsheet.getSheetByName(QUEUE_SHEET_NAME);
        if (!queue) throw new Error('Sheet not found: ' + QUEUE_SHEET_NAME);
        const outcome = sortAcademicPriorityQueue_(queue, () =>
          isAcademicPriorityProcessing_(control.getValue()) &&
          Date.now() < state.expiresAt && Date.now() < passEndsAt);
        Logger.log(`[Academic Priority] ${outcome.moves} row moves; deferred=${outcome.deferred}.`);
        if (!outcome.deferred) {
          if (state.lastError) notice('Queue sweeping recovered after: ' + state.lastError);
          state.lastError = '';
        }
      } catch (error) {
        sortError = error;
        const message = String(error.message || error).slice(0, 400);
        if (state.lastError !== message) notice('Queue sweep failed: ' + message);
        state.lastError = message;
      } finally {
        // User edits do not acquire our lock. Honor OFF/invalid input entered
        // during movement instead of overwriting it with the automatic ON reset.
        const live = String(control.getValue()).trim().toUpperCase();
        if (Date.now() >= state.expiresAt || (live !== 'ON' && !isAcademicPriorityProcessing_(live))) {
          state.enabled = false;
          state.stoppedAt = Date.now();
          notice(Date.now() >= state.expiresAt ? 'Automatically turned OFF at scheduled shutoff.'
            : 'Turned OFF by a control edit during the sweep.');
        }
        save();
        renderAcademicPriority_(tools, state);
        SpreadsheetApp.flush();
      }
    }

    // Deliver all pending changes in one plain-text message. On failure the
    // outbox remains persisted for the next minute, including when G5 is OFF.
    try {
      if (state.pending.length) {
        const recipient = String(Session.getEffectiveUser().getEmail() || '').trim();
        if (!recipient) throw new Error('The running account email is unavailable; authorize as the trigger owner.');
        MailApp.sendEmail({
          to: recipient,
          subject: '[Sullivan Print Queue] Academic priority change',
          body: `Spreadsheet: ${spreadsheet.getUrl()}\n` +
            `Academic priority: ${state.enabled ? 'ON' : 'OFF'}\n` +
            `Scheduled shutoff: ${state.expiresAt === null ? 'Not scheduled' : new Date(state.expiresAt).toISOString()}\n\n` +
            state.pending.join('\n'),
        });
        state.pending = [];
        save();
      }
    } catch (error) {
      control.setNote(getAcademicPriorityNote_(state) + '\nEmail delivery pending: ' + String(error.message || error));
      throw error;
    }
    control.setNote(getAcademicPriorityNote_(state));
    if (sortError) throw sortError;
  } finally {
    lock.releaseLock();
  }
}

/** Renders owned controls only; I5 is blank whenever priority is OFF. */
function renderAcademicPriority_(tools, state, writeControl = true) {
  const control = tools.getRange('G5');
  const desired = state.enabled ? 'ON' : 'OFF';
  if (writeControl && control.getValue() !== desired) control.setValue(desired);
  control.setNote(getAcademicPriorityNote_(state));
  const deadline = tools.getRange('I5');
  deadline.setValue(state.expiresAt === null ? '' : new Date(state.expiresAt)).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  deadline.setNote('Scheduled automatic shutoff for Academic/Club Project priority. Displayed in the spreadsheet timezone.\n' +
    'Read-only display: edit G5 to OFF, then ON to start a new six-month period.\n' +
    (state.enabled ? 'The sweep stops at this deadline; no automatic reactivation.'
      : 'Priority is OFF; no automatic shutoff is scheduled.' +
        (state.stoppedAt === null ? '' : '\nActually stopped at ' + new Date(state.stoppedAt).toISOString() + '.')));
}

/** Short user-facing notes explain priority, recurrence, expiration, and current errors. */
function getAcademicPriorityNote_(state) {
  return 'Academic/Club Project priority: ' + (state.enabled ? 'ON' : 'OFF') + '.\n' +
    'While ON, complete queue rows are reordered every minute: Academic/Club Project first, FIFO by submission A within each group.\n' +
    'The dropdown\'s PROCESSING label is temporary; the control returns to ON. Blank-status intake rows defer sorting.\n' +
    'Large queues continue next minute after a 20-second movement budget.\n' +
    'Automatic OFF after six calendar months; scheduled shutoff is in I5 while ON. OFF clears I5, stops future moves, and keeps the current order.\n' +
    'Changes are emailed to the account running the trigger.\n' +
    (state.lastError ? 'Last sweep error: ' + state.lastError + '\n' : '') +
    (state.pending.length ? 'Pending email changes: ' + state.pending.length : '');
}
