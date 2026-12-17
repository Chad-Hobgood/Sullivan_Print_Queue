const fs = require('node:fs');
const path = require('node:path');

const codeDirectory = path.resolve(__dirname, '../../Code');

/** Recursively includes executable source, even the legacy extensionless report file. */
function sourceFiles(directory = codeDirectory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    // The request/completion distribution script currently has no extension.
    return entry.isDirectory() ? sourceFiles(file)
      : entry.name.endsWith('.js') || path.extname(entry.name) === '' ? [file] : [];
  }).sort();
}

/**
 * Loads selected source in one scope without changing production module structure.
 * names selects declarations to expose; globals provides explicit service doubles.
 * This simulates shared declarations, not Google service behavior or isolation.
 */
function loadAppsScript(files, names, globals = {}) {
  const source = files.map(file => fs.readFileSync(path.join(codeDirectory, file), 'utf8')).join('\n');
  // Google Apps Script shares a global namespace rather than CommonJS exports.
  // Inject doubles explicitly; never supply real Google services here.
  return new Function(...Object.keys(globals), source + '\nreturn { ' + names.join(', ') + ' };')(
    ...Object.values(globals),
  );
}

module.exports = { sourceFiles, loadAppsScript };
