/**
 * Installable spreadsheet "On edit" trigger for optional maintenance tools.
 * Keep this separate from onEdit(e), which handles queue status changes.
 * Only a single-cell user edit of Automation_Tools!G7 to ON requests a sort.
 * Uses a nonwaiting document lock, rechecks the live control, then performs
 * PROCESSING... -> sort -> OFF. Ordinary failures propagate after cleanup.
 * @param {Object} e Spreadsheet edit event; absent/unrelated events are ignored.
 */
function onAutomationToolsEdit(e) {
  if (!e || !e.range) return;

  const range = e.range;
  const sheet = range.getSheet();
  if (sheet.getName() !== 'Automation_Tools' ||
      range.getRow() !== 7 || range.getColumn() !== 7 ||
      range.getNumRows() !== 1 || range.getNumColumns() !== 1 ||
      String(e.value).trim().toUpperCase() !== 'ON') {
    return;
  }

  // Utilities serialize with each other, independently of the queue's script
  // lock. Never wait for another utility or hold the queue lock while sorting.
  const lock = LockService.getDocumentLock();
  if (!lock) {
    throw new Error('Automation tools require a spreadsheet-bound Apps Script project.');
  }
  if (!lock.tryLock(0)) return;

  let started = false;
  try {
    // A delayed/duplicate edit event must not repeat a completed request or
    // override a user who has since switched the control back to OFF.
    if (String(range.getValue()).trim().toUpperCase() !== 'ON') return;

    // Mark the request started before the write so a partial status/flush
    // failure still reaches the reset attempt in finally.
    started = true;
    range.setValue('PROCESSING...');
    SpreadsheetApp.flush();
    sortCurrentFilamentInventory(sheet.getParent());
  } catch (error) {
    Logger.log('[Automation Tools] Filament inventory sort failed: ' + error.toString());
    throw error;
  } finally {
    try {
      // Reset after success or failure so the user can request another run.
      // Scripted writes do not fire edit triggers.
      if (started) {
        range.setValue('OFF');
        SpreadsheetApp.flush();
      }
    } finally {
      // Release even when resetting/flushing OFF throws. Such errors can still
      // leave the displayed control stale; the lock is not a durable job record.
      lock.releaseLock();
    }
  }
}
