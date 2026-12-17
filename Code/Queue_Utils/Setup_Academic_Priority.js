/**
 * Installs this utility's edit trigger and one-minute sweep for the current owner.
 * Run once from the spreadsheet-bound Apps Script editor after deploying both
 * academic-priority modules and the sorter. Reruns retain one matching trigger
 * per handler for this owner, without touching queue/G7/reporting triggers.
 * Different owners cannot see/remove each other's installable triggers; use one
 * automation account. Setup initializes notes and emails a configuration notice.
 */
function setupAcademicPriority() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('Run setupAcademicPriority() in the spreadsheet-bound project.');
  if (!spreadsheet.getSheetByName('Automation_Tools') || !spreadsheet.getSheetByName(QUEUE_SHEET_NAME)) {
    throw new Error('Setup requires Automation_Tools and ' + QUEUE_SHEET_NAME + '.');
  }
  // Check the actual dropdown before installing recurring work; preserve its
  // existing validation, colors, and configured processing-label punctuation.
  getAcademicPriorityProcessingValue_(spreadsheet.getSheetByName('Automation_Tools').getRange('G5'));
  if (!Session.getEffectiveUser().getEmail()) throw new Error('The automation owner email is unavailable.');
  MailApp.getRemainingDailyQuota(); // Request mail permission without sending a test message.
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let created = 0;
  let removed = 0;
  try {
    const handlers = [
      { name: 'onAcademicPriorityEdit', type: ScriptApp.EventType.ON_EDIT },
      { name: 'runAcademicPrioritySweep', type: ScriptApp.EventType.CLOCK },
    ];
    const triggers = ScriptApp.getProjectTriggers();
    for (const handler of handlers) {
      let retained = false;
      for (const trigger of triggers.filter(item => item.getHandlerFunction() === handler.name)) {
        const matching = trigger.getEventType() === handler.type &&
          (handler.type === ScriptApp.EventType.CLOCK || trigger.getTriggerSourceId() === spreadsheet.getId());
        if (matching && !retained) retained = true;
        else { ScriptApp.deleteTrigger(trigger); removed++; }
      }
      if (!retained) {
        const builder = ScriptApp.newTrigger(handler.name);
        if (handler.type === ScriptApp.EventType.CLOCK) builder.timeBased().everyMinutes(1).create();
        else builder.forSpreadsheet(spreadsheet).onEdit().create();
        created++;
      }
    }
    PropertiesService.getScriptProperties().setProperty(ACADEMIC_PRIORITY_SPREADSHEET_KEY, spreadsheet.getId());
  } finally {
    lock.releaseLock();
  }
  updateAcademicPriority_(spreadsheet, { kind: 'setup', message:
    `Setup refreshed: ${created} triggers created, ${removed} duplicate/mismatched triggers removed. One-minute sweep and G5/I5 edit monitoring configured.` });
}
