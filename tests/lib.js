/* Arnés de pruebas jsdom de FinTrack Pro.
   Sirve la app desde la raíz del repo y carga cada página en jsdom con un usuario
   sembrado en localStorage. Sin red: fetch siempre falla (offline). */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');
var JSDOM = require('jsdom').JSDOM, VirtualConsole = require('jsdom').VirtualConsole;

var ROOT = path.resolve(__dirname, '..');
var TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
var server = null, base = '';

function start() {
  if (server) return Promise.resolve(base);
  return new Promise(function (res) {
    server = http.createServer(function (req, resp) {
      var p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      var f = path.join(ROOT, p);
      if (f.indexOf(ROOT) !== 0 || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { resp.writeHead(404); resp.end('404'); return; }
      resp.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(resp);
    }).listen(0, '127.0.0.1', function () { base = 'http://127.0.0.1:' + server.address().port; res(base); });
  });
}
function stop() { if (server) { server.close(); server = null; } }

function localISO(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return localISO(d); }

/** Semilla base: usuario con configuración completa. o.hogar=true agrega un hogar conectado con "Sofi". */
function seedScript(o) {
  o = o || {};
  var user = Object.assign({ name: 'Ramon Vega', email: 'ramon@test.com', income: 2800, payFreq: 'weekly', payDay: 'friday', lang: 'es', currency: 'USD', savingsPct: 20, needsPct: 50, wantsPct: 30, createdAt: '2026-01-01T00:00:00.000Z' }, o.user || {});
  var kv = {
    ft_user: JSON.stringify(user), ft_user_setup: '1', ft_lang: 'es',
    ft_data: JSON.stringify({ transactions: [], emergency: 0 }),
    ft_ik_snooze: localISO(), ft_hogar_review_ack: 'x', ft_onboarding_saldos_done: '1'
  };
  if (o.hogar) kv.ft_hogar = JSON.stringify({ connected: true, partnerName: 'Sofi', partnerEmail: 'sofi@test.com', mode: '5050', payPctHogar: 50, saveHogarPct: 10, myEmail: user.email, myName: user.name, connectedAt: '2026-01-01T00:00:00.000Z' });
  Object.keys(o.ls || {}).forEach(function (k) { kv[k] = typeof o.ls[k] === 'string' ? o.ls[k] : JSON.stringify(o.ls[k]); });
  return 'localStorage.clear();sessionStorage.clear();' + Object.keys(kv).map(function (k) { return 'localStorage.setItem(' + JSON.stringify(k) + ',' + JSON.stringify(kv[k]) + ');'; }).join('');
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/** Carga una página. Devuelve { w, d, errors, close }. */
async function load(page, o) {
  o = o || {};
  await start();
  var errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', function (e) { var m = String((e && e.message) || e); if (!/Not implemented|Could not load (img|link|script).*(fonts|googleapis|gstatic)/.test(m)) errors.push(m.slice(0, 300)); });
  var dom = await JSDOM.fromURL(base + page, {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse: function (w) {
      w.eval(seedScript(o));
      if (o.extra) w.eval(o.extra);
      w.fetch = function () { return Promise.reject(new Error('offline')); };
      w.scrollTo = function () {}; w.Element.prototype.scrollIntoView = function () {};
      w.addEventListener('error', function (ev) { errors.push('window.onerror: ' + ev.message); });
    }
  });
  await sleep(o.wait || 1800);
  return { w: dom.window, d: dom.window.document, errors: errors, close: function () { dom.window.close(); } };
}

function click(w, el) { if (!el) throw new Error('click: elemento no encontrado'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); }
function btn(d, re) { return Array.prototype.slice.call(d.querySelectorAll('button')).filter(function (b) { return re.test(b.textContent); })[0]; }
function confirmTop(w, d) { var b = Array.prototype.slice.call(d.querySelectorAll('button')).filter(function (x) { return /^\s*(Confirmar|Confirm|Sí[^ ]*|Yes)/i.test(x.textContent); }).pop(); click(w, b); }

module.exports = { start: start, stop: stop, load: load, sleep: sleep, click: click, btn: btn, confirmTop: confirmTop, localISO: localISO, addDays: addDays, seedScript: seedScript };
