/**
 * Runs all logging updates in one Apps Script execution.
 *
 * Use one time-driven trigger for this handler instead of separate triggers
 * for each logging function. Keep the individual functions available for
 * independent maintenance and manual execution.
 * Errors are logged and rethrown immediately; later writers are not attempted.
 * Earlier sheet writes remain committed, so a failed run can leave mixed freshness.
 */
function runLoggingUpdates() {
  const startedAt = new Date();
  Logger.log(`[Logging Handler] Started at ${startedAt.toISOString()}.`);

  // Each writer refreshes its assigned dashboard block; no rollback or snapshot
  // coordinates these writes with the separately scheduled dashboard publisher.
  const steps = [
    ['updateAssistantMetrics', updateAssistantMetrics],
    ['Printer_wear_leveling', Printer_wear_leveling],
    ['Request_and_Completion_Distribution', Request_and_Completion_Distribution],
    ['updateTopTenDashboards', updateTopTenDashboards],
    ['updateFlagReasonCounts', updateFlagReasonCounts],
    ['updateProjectTypeCounts', updateProjectTypeCounts],
    ['updateTimeDelayAnalysis', updateTimeDelayAnalysis],
  ];

  steps.forEach(([name, step], index) => {
    const stepStartedAt = new Date();
    Logger.log(
      `[Logging Handler] Step ${index + 1}/${steps.length} started: ${name} ` +
      `at ${stepStartedAt.toISOString()}.`,
    );

    // Keep each writer's duration and failing step visible in execution logs.
    try {
      step();
      const stepFinishedAt = new Date();
      Logger.log(
        `[Logging Handler] Step ${index + 1}/${steps.length} finished: ${name} ` +
        `at ${stepFinishedAt.toISOString()}.`,
      );
    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      Logger.log(
        `[Logging Handler] Step ${index + 1}/${steps.length} failed: ${name}. ` +
        `Error: ${message}`,
      );
      console.error(`[Logging Handler] ${name} failed: ${message}`);
      throw error;
    }
  });

  const finishedAt = new Date();
  Logger.log(`[Logging Handler] Completed at ${finishedAt.toISOString()}.`);
}
