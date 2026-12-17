/** Central test handler. Discovers new suites on every run, including watch restarts. */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
if (args.some(arg => arg !== '--watch') || args.length > 1) {
  console.error('Usage: node tests/run-tests.js [--watch]');
  process.exit(1);
}
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error('The local test tools require Node.js 22 or newer.');
  process.exit(1);
}

/** Finds all nested suites on each invocation; helper modules are not test cases. */
function discover(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? discover(file) : entry.name.endsWith('.test.js') ? [file] : [];
  }).sort();
}

const watch = args.includes('--watch');
const files = watch ? [] : discover(__dirname);
if (!watch && files.length === 0) {
  console.error('No *.test.js suites were found in tests/.');
  process.exit(1);
}

// Watch explicit directories: Apps Script is loaded with readFileSync rather
// than require(), so dependency-based watching would miss source changes.
const nodeArgs = watch
  ? ['--watch', ...['Code', 'tests', 'package.json'].map(file =>
    '--watch-path=' + path.join(root, file)), __filename]
  : ['--test', ...files];
if (!watch) console.log(`Running ${files.length} test suites on ${process.version}.`);
// Use this Node installation and repository root regardless of the caller's cwd.
// Inherit terminal output so both assertion failures and watch restarts are visible.
const result = spawnSync(process.execPath, nodeArgs, { cwd: root, stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1); // Startup errors/signals must not appear successful.
