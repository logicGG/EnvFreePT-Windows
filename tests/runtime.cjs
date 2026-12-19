'use strict';
// Run the same code in the same order as the embedded viewer, excluding the DOM entry point.
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8').replaceAll('\r\n', '\n');
const files = read('web/modules.txt').trim().split(/\s+/);
if (files.pop() !== 'app.js') throw Error('UI entry point must be last');
const version = read('main.go').match(/const version = "([^"]+)"/)[1];
const src = files
  .map((name) => read('web/' + name))
  .join('\n;\n')
  .replaceAll('@@VERSION@@', version);
module.exports = vm.runInThisContext(
  '(()=>{\n' +
    src +
    '\n;return {VERSION,RULESET,TRACKS,CATALOG,STANDARDS,PROFILES,Input,Engine,Plans,Intake,BaselinePair,Vault,compareOriginals,Demo,Report,Office,Handoff,Recovery,Trace};})()',
  { filename: 'envfreept-modules.js' }
);
