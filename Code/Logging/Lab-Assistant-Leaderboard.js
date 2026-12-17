/** 
 * Made by Chadwick Hobgood, Engineering lead, 1/25/2026
 * 
 * Rebuilds Dashboard_Data_Link A:E from configured assistants and Archive A:P.
 * Assistant matching ignores case, while K statuses require canonical labels.
 * The percentage denominator includes every archive row read, not just actions
 * attributed to a configured assistant. Only A:E is cleared; stale rows are removed.
 * Configuration/archive ranges assume at least one assistant and one data row.
*/
function updateAssistantMetrics() {
  // All inputs and output belong to the active operational spreadsheet.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1. Read the current assistant list; empty strings are excluded, but names
  // are neither trimmed nor deduplicated before one result row is made per name.
  const toolsSheet = ss.getSheetByName("Automation_Tools");
  const assistantNames = toolsSheet.getRange("A5:A" + toolsSheet.getLastRow())
                                  .getValues()
                                  .flat()
                                  .filter(name => name !== "");

  // 2. Read once so each assistant is evaluated against the same snapshot.
  const archiveSheet = ss.getSheetByName("Archive");
  const archiveData = archiveSheet.getRange("A2:P" + archiveSheet.getLastRow()).getValues();
  const totalArchiveRows = archiveData.length;

  // 3. Prepare the Dashboard_Data_Link sheet
  // Other reports may already own blocks in this sheet; preserve their cells.
  let dashSheet = ss.getSheetByName("Dashboard_Data_Link");
  if (!dashSheet) {
    dashSheet = ss.insertSheet("Dashboard_Data_Link");
  }
  // 4. Initialize results with headers
  let results = [["Assistant Name", "Completed", "Flagged", "Total Actions", "% of Total Volume"]];

  // 5. Calculate metrics for each assistant
  assistantNames.forEach(assistant => {
    let completedCount = 0;
    let flaggedCount = 0;

    archiveData.forEach(row => {
      const rowAssistant = row[14]; // Column O (15th column, index 14)
      const rowStatus = row[10];    // Column K (11th column, index 10)

      // Check if the name matches (case-insensitive)
      if (rowAssistant && rowAssistant.toString().toLowerCase() === assistant.toString().toLowerCase()) {
        if (rowStatus === "Completed") completedCount++;
        if (rowStatus === "Flagged") flaggedCount++;
      }
    });

    let totalActions = completedCount + flaggedCount;
    // This is a share of all archived requests, not a share of staff actions.
    let percentOfTotal = totalArchiveRows > 0 ? (totalActions / totalArchiveRows) : 0;

    results.push([assistant, completedCount, flaggedCount, totalActions, percentOfTotal]);
  });

  // Clear only this function's A:E output, including any stale rows from a
  // previous run. The other reporting modules own separate column blocks.
  const dashboardLastRow = dashSheet.getLastRow();
  let previousOutputLastRow = 0;
  if (dashboardLastRow > 0) {
    const previousNames = dashSheet.getRange(1, 1, dashboardLastRow, 1).getValues().flat();
    for (let index = previousNames.length - 1; index >= 0; index--) {
      if (previousNames[index] !== "") {
        previousOutputLastRow = index + 1;
        break;
      }
    }
  }
  const rowsToClear = Math.max(previousOutputLastRow, results.length);
  dashSheet.getRange(1, 1, rowsToClear, 5).clearContent();

  // 6. Write results to the sheet
  dashSheet.getRange(1, 1, results.length, 5).setValues(results);
  
  // Format the percentage column
  dashSheet.getRange(2, 5, results.length - 1, 1).setNumberFormat("0.00%");
  
  // Auto-resize columns for readability
  dashSheet.autoResizeColumns(1, 5);
}
