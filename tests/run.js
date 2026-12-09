/* Corre todas las suites tests/suites/*.test.js. Uso: node tests/run.js [filtro] */
'use strict';
var fs = require('fs'), path = require('path'), lib = require('./lib');
var dir = path.join(__dirname, 'suites'), filter = process.argv[2] || '';
(async function () {
  var files = fs.readdirSync(dir).filter(function (f) { return /\.test\.js$/.test(f) && f.indexOf(filter) > -1; }).sort();
  var ok = 0, fail = 0;
  for (var i = 0; i < files.length; i++) {
    var name = files[i], local = [];
    var t = { check: function (n, cond, info) { local.push((cond ? 'OK   ' : 'FAIL ') + n + (!cond && info != null ? ' -> ' + String(info).slice(0, 300) : '')); if (cond) ok++; else fail++; } };
    try { await require(path.join(dir, name))(t, lib); }
    catch (e) { local.push('CRASH ' + (e && e.stack || e)); fail++; }
    console.log('\n## ' + name); console.log(local.join('\n'));
  }
  lib.stop();
  console.log('\nTOTAL ok=' + ok + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
})();
