const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { sourceFiles } = require('./helpers/apps-script');

test('all Apps Script files parse, including the extensionless distribution script', () => {
  for (const file of sourceFiles()) {
    new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file });
  }
});

test('all Apps Script files load together in one project namespace', () => {
  const files = sourceFiles();
  const source = files.map(file => fs.readFileSync(file, 'utf8')).join('\n');
  // No services are injected: loading declarations must not write sheets/send mail.
  new vm.Script(source, { filename: path.basename(process.cwd()) }).runInNewContext({}, { timeout: 1000 });
});
