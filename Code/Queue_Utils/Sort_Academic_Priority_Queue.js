/**
 * Builds a stable row permutation: Academic/Club Project first, then other types;
 * each group is FIFO by submission timestamp A, with current row order for ties.
 * This pure helper never changes its input. Missing/invalid timestamps abort the
 * sweep rather than guessing an order for incomplete form submissions.
 * @param {Array<Array<*>>} rows Queue data rows, excluding the header.
 * @return {number[]} Original zero-based row indexes in the requested order.
 */
function getAcademicPriorityOrder_(rows) {
  return rows.map((row, index) => {
    const submitted = row[0];
    if (!(submitted instanceof Date) || !Number.isFinite(submitted.getTime())) {
      throw new Error(`Queue row ${index + 2} has a missing or invalid submission timestamp in A.`);
    }
    return {
      index,
      priority: String(row[6] || '').trim().toLowerCase() === 'academic/club project' ? 0 : 1,
      submitted: submitted.getTime(),
    };
  }).sort((a, b) => a.priority - b.priority || a.submitted - b.submitted || a.index - b.index)
    .map(entry => entry.index);
}

/**
 * Reorders complete physical rows with native moveRows, leaving row 1 fixed.
 * The caller must hold the queue script lock. Moving rows preserves their cells,
 * formulas, notes, formatting, and validation instead of replacing them with values.
 * Adjacent records already in the desired order are moved together. A partial
 * failure leaves whole records intact and the next sweep recomputes their order.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet Form_Responses.
 * @param {Function} canContinue Called before each move; false pauses further work.
 * @return {{moves: number, deferred: boolean}} Native move count and pause status.
 */
function sortAcademicPriorityQueue_(sheet, canContinue) {
  const rowCount = sheet.getLastRow() - 1;
  if (rowCount < 1) return { moves: 0, deferred: false };
  if (sheet.getLastColumn() < 11) throw new Error('Queue must include columns A through K.');
  const rows = sheet.getRange(2, 1, rowCount, 11).getValues();

  // A newly appended response may be waiting for onFormSubmit and still relies
  // on its event row. Leave the whole queue in place until intake has set K.
  if (rows.some(row => String(row[10] || '').trim() === '')) {
    return { moves: 0, deferred: true };
  }
  const order = getAcademicPriorityOrder_(rows);
  const current = rows.map((_, index) => index);
  let moves = 0;
  for (let target = 0; target < order.length; target++) {
    if (current[target] === order[target]) continue;
    if (!canContinue()) return { moves, deferred: true };
    const from = current.indexOf(order[target], target + 1);
    let count = 1;
    while (from + count < current.length && current[from + count] === order[target + count]) count++;
    // The prefix is fixed, so every move is upward. Destination coordinates are
    // measured before the move, as required by Sheet.moveRows.
    sheet.moveRows(sheet.getRange(from + 2, 1, count, 1), target + 2);
    const moved = current.splice(from, count);
    current.splice(target, 0, ...moved);
    moves++;
  }
  return { moves, deferred: false };
}
