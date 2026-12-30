/* Reparto del ahorro en varias partes + monto editable + inversion por plataforma (jun: p3). */
module.exports = async function (t, lib) {
  var today = lib.localISO();
  var base = { ls: { ft_user: { name: 'Ramon', email: 'r@t.com', lang: 'es', currency: 'USD', income: 3000, payFreq: 'biweekly', payAuto: false, setupDone: true, savingsPct: 20 }, ft_user_setup: '1' } };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ── modelo: partes normalizadas ──
  var r = await lib.load('/dashboard.html', clone(base)); var w = r.w, FT = w.FT;
  t.check('sin reparto guardado hay una sola parte (100%)', FT.savingsParts({}).length === 1 && FT.savingsParts({}).p === undefined && FT.savingsParts({})[0].p === 100 && FT.savingsParts({})[0].k === 'libre');
  var ps = FT.savingsParts({ savingsParts: [{ k: 'emerg', p: 10 }, { k: 'inv:Fidelity', p: 50 }, { k: 'libre', p: 99 }] });
  t.check('la ultima parte siempre es el resto (suma 100)', ps.length === 3 && ps[2].p === 40 && ps[0].p + ps[1].p + ps[2].p === 100, JSON.stringify(ps));
  t.check('destino de inversion: general y con plataforma', FT.savingsDestInfo('inv:').inv === true && /general/i.test(FT.savingsDestInfo('inv:').n) && /Fidelity/.test(FT.savingsDestInfo('inv:Fidelity').n));

  // ── cheque dividido: $1000, 20% = $200 → 28 emergencia, 100 Fidelity, resto (72) Ahorro libre ──
  var o = clone(base); o.ls.ft_user.savingsParts = [{ k: 'emerg', p: 14 }, { k: 'inv:Fidelity', p: 50 }, { k: 'libre', p: 36 }];
  r = await lib.load('/dashboard.html', o); w = r.w; FT = w.FT;
  var rc = FT.recordCheque({ monto: 1000, tipo: 'nuevo' });
  t.check('el cheque aparta 200 en total', rc && rc.autoSaved === 200, rc && rc.autoSaved);
  var txs = FT.txs().filter(function (x) { return x.type === 'ahorro' || x.type === 'inversion'; });
  var emg = txs.filter(function (x) { return x.dest === 'emergencia'; })[0], inv = txs.filter(function (x) { return x.type === 'inversion'; })[0], lib1 = txs.filter(function (x) { return x.dest === 'libre'; })[0];
  t.check('3 movimientos: Emergencia 28, inversion Fidelity 100, Ahorro libre 72', txs.length === 3 && emg && emg.amount === 28 && inv && inv.amount === 100 && lib1 && lib1.amount === 72, JSON.stringify(txs.map(function (x) { return [x.type, x.amount]; })));
  t.check('la inversion crea una posicion de aportes de Fidelity', FT.investments('').filter(function (i) { return i.aporte && i.platform === 'Fidelity' && i.amount === 100; }).length === 1);
  t.check('el aviso dice los destinos', /Emergencia|emergencia/.test(rc.autoDestName) && /Fidelity/.test(rc.autoDestName) || /3 destinos/.test(rc.autoDestName), rc.autoDestName);
  t.check('la emergencia subio 28', Math.abs(FT.emergencyBalance() - 28) < 0.01, FT.emergencyBalance());

  // segundo cheque: la posicion de Fidelity se fusiona (una sola)
  var rc2 = FT.recordCheque({ monto: 1000, tipo: 'nuevo' });
  var fid = FT.investments('').filter(function (i) { return i.platform === 'Fidelity'; });
  t.check('dos cheques: una sola posicion de Fidelity con 200', fid.length === 1 && fid[0].amount === 200, JSON.stringify(fid.map(function (x) { return x.amount; })));

  // deshacer: borrar la inversion del primer cheque resta 100 de la posicion
  FT.deleteTx(inv.id);
  fid = FT.investments('').filter(function (i) { return i.platform === 'Fidelity'; });
  t.check('borrar el aporte resta de la posicion (queda 100)', fid.length === 1 && fid[0].amount === 100, JSON.stringify(fid.map(function (x) { return x.amount; })));
  FT.deleteTx(FT.txs().filter(function (x) { return x.type === 'inversion'; })[0].id);
  t.check('al llegar a 0 la posicion se quita', FT.investments('').filter(function (i) { return i.platform === 'Fidelity'; }).length === 0);

  // ── redondeo: 100 en 3 partes iguales ──
  var o2 = clone(base); o2.ls.ft_user.savingsPct = 10; o2.ls.ft_user.savingsParts = [{ k: 'emerg', p: 33.33 }, { k: 'inv:', p: 33.33 }, { k: 'libre', p: 33.34 }];
  r = await lib.load('/dashboard.html', o2); FT = r.w.FT;
  var rr = FT.recordCheque({ monto: 1000, tipo: 'nuevo' });
  var sum = FT.txs().filter(function (x) { return x.type === 'ahorro' || x.type === 'inversion'; }).reduce(function (s, x) { return s + x.amount; }, 0);
  t.check('con redondeo, las partes suman exacto lo apartado (100)', Math.abs(sum - 100) < 0.005, sum);
  t.check('inversion general queda en una posicion sin plataforma', FT.investments('').filter(function (i) { return i.aporte && i.platform === ''; }).length === 1);

  // ── deshacer el cheque entero (aviso del cheque automatico) quita todas las partes ──
  var o3 = clone(base); o3.ls.ft_user.savingsParts = [{ k: 'emerg', p: 50 }, { k: 'inv:SoFi', p: 25 }, { k: 'libre', p: 25 }]; o3.ls.ft_user.payAuto = false;
  r = await lib.load('/dashboard.html', o3); FT = r.w.FT;
  var rc3 = FT.recordCheque({ monto: 1000, tipo: 'nuevo' });
  var row = FT.cheques().filter(function (c) { return String(c.id) === String(rc3.chequeId); })[0];
  t.check('el cheque guarda los ids de todas las partes', row && row.autoSavIds && row.autoSavIds.length === 3, row && JSON.stringify(row.autoSavIds));
  FT.set('ft_autochq_notice', { ids: [rc3.chequeId], n: 1, at: new Date().toISOString() });
  FT.undoAutoCheque();
  t.check('deshacer el cheque quita ahorro, inversion y posicion', FT.txs().filter(function (x) { return x.type === 'ahorro' || x.type === 'inversion'; }).length === 0 && FT.investments('').length === 0 && Math.abs(FT.emergencyBalance()) < 0.01);

  // ── pantalla del reparto: monto editable y partes ──
  r = await lib.load('/perfil.html', clone(base)); w = r.w; var d = r.d; FT = w.FT;
  FT.openReparto({}); await sleep(300);
  var amt = d.getElementById('rpsA');
  t.check('el monto del ahorro es tocable', amt && /rp-amt/.test(amt.className), amt && amt.className);
  var before = /\d/.test(amt.textContent);
  amt.click(); await sleep(50);
  var inp = amt.querySelector('input');
  t.check('al tocar el monto sale una caja para escribirlo', !!inp);
  inp.value = '250'; inp.blur(); await sleep(80);
  var spTxt = d.querySelector('[data-v=sp]').textContent;
  t.check('escribir $250 de un cheque de $1,500 ajusta el % (16.67%)', /16\.67/.test(spTxt) && /250/.test(d.getElementById('rpsA').textContent), spTxt + ' / ' + d.getElementById('rpsA').textContent);
  t.check('hay un enlace discreto "Repartir en varias partes"', d.getElementById('rpSplit') && /varias partes/.test(d.getElementById('rpSplit').textContent));
  t.check('hay un circulo de ayuda con ejemplo', !!d.querySelector('.rp-help'));
  d.querySelector('.rp-help').click(); await sleep(100);
  t.check('la ayuda da un ejemplo con tus numeros', /Ejemplo/.test(d.body.textContent) && /\$1,500/.test(d.body.textContent));
  FT.closeTop(); await sleep(50);
  d.getElementById('rpSplit').click(); await sleep(150);
  t.check('la hoja de partes abre con el total y el interruptor $ | %', /Repartir mi ahorro/.test(d.body.textContent) && d.querySelectorAll('.sp-seg button').length === 2);
  d.querySelector('[data-add]').click(); await sleep(100);
  var opts = d.querySelectorAll('[data-dk]');
  var hasInvGen = Array.prototype.some.call(opts, function (b) { return b.getAttribute('data-dk') === 'inv:'; });
  t.check('al agregar parte se ve Inversion general y Otra plataforma', hasInvGen && Array.prototype.some.call(opts, function (b) { return b.getAttribute('data-dk') === '__new'; }));
  Array.prototype.filter.call(opts, function (b) { return b.getAttribute('data-dk') === 'emerg'; })[0].click(); await sleep(100);
  var inputs = d.querySelectorAll('.sp-in');
  t.check('la parte nueva trae una caja con su monto y el resto se calcula solo', inputs.length === 1 && /resto/i.test(d.body.textContent));
  inputs[0].value = '28'; inputs[0].dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(80);
  t.check('escribir $28 deja el resto en $222 (de $250)', /222/.test(d.querySelector('#spBox').textContent), d.querySelector('#spBox').textContent.slice(0, 300));
  inputs = d.querySelectorAll('.sp-in'); inputs[0].value = '9999'; inputs[0].dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(80);
  t.check('no deja pasarse del total: el resto queda en 0', /\$0/.test(Array.prototype.slice.call(d.querySelectorAll('#spBox .sp-row')).pop().querySelector('.v').textContent), d.querySelector('#spBox').textContent.slice(0, 300));
  inputs = d.querySelectorAll('.sp-in'); inputs[0].value = '28'; inputs[0].dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(50);
  // listo
  Array.prototype.filter.call(d.querySelectorAll('button'), function (b) { return /^Listo$/.test(b.textContent.trim()); }).pop().click(); await sleep(120);
  t.check('al terminar, el reparto dice "Repartido en 2 partes"', /Repartido en 2 partes/.test(d.getElementById('rpDest').textContent), d.getElementById('rpDest').textContent);
  Array.prototype.filter.call(d.querySelectorAll('button'), function (b) { return /^Guardar$/.test(b.textContent.trim()); }).pop().click(); await sleep(150);
  var u = FT.user();
  t.check('se guardan las partes del usuario (28 y el resto en Ahorro libre)', Array.isArray(u.savingsParts) && u.savingsParts.length === 2 && u.savingsParts[0].k === 'emerg' && Math.abs(u.savingsParts[0].p - 11.2) < 0.05 && u.savingsParts[1].k === 'libre', JSON.stringify(u.savingsParts));
  t.check('el % guardado es el del monto escrito', Math.abs(u.savingsPct - 16.67) < 0.01, u.savingsPct);

  // ── Inversiones: por plataforma + mover ──
  var o4 = clone(base);
  o4.ls.ft_investments = [{ id: 'ap_general', ticker: 'General', type: 'other', shares: 1, avgPrice: 420, curPrice: 420, amount: 420, platform: '', aporte: true, modo: 'nueva', fecha: today }, { id: 'i_1', ticker: 'VOO', type: 'etf', shares: 2, avgPrice: 100, curPrice: 110, amount: 200, platform: 'Fidelity', modo: 'yaLaTenia', fecha: today }];
  r = await lib.load('/inversiones.html', o4); w = r.w; d = r.d; FT = w.FT; await sleep(300);
  t.check('Inversiones muestra "Por plataforma" con General y Fidelity', /Por plataforma/.test(d.body.textContent) && /Inversión general/.test(d.body.textContent) && /Fidelity/.test(d.body.textContent));
  var mv = d.querySelector('[data-mv]');
  t.check('Inversion general tiene boton "Mover a…"', !!mv);
  mv.click(); await sleep(150);
  var sel = d.getElementById('mvP'); sel.value = 'Fidelity'; d.getElementById('mvA').value = '100';
  Array.prototype.filter.call(d.querySelectorAll('button'), function (b) { return /^Mover$/.test(b.textContent.trim()); }).pop().click(); await sleep(150);
  var inv2 = FT.investments('');
  var gen = inv2.filter(function (i) { return i.id === 'ap_general'; })[0], fa = inv2.filter(function (i) { return i.aporte && i.platform === 'Fidelity'; })[0];
  t.check('mover 100: General baja a 320 y Fidelity recibe 100', gen && gen.amount === 320 && fa && fa.amount === 100, JSON.stringify(inv2.map(function (i) { return [i.id, i.amount]; })));
  var tot = inv2.reduce(function (s, i) { return s + (parseFloat(i.shares) || 1) * (parseFloat(i.curPrice) || 0); }, 0);
  t.check('el total del portafolio no cambia al mover (420 + 220)', Math.abs(tot - 640) < 0.01, tot);

  // ── revision independiente: deshacer un cheque despues de 'Mover a…' no duplica dinero ──
  var o5 = clone(base); o5.ls.ft_user.savingsParts = [{ k: 'inv:', p: 60 }, { k: 'libre', p: 40 }];
  r = await lib.load('/dashboard.html', o5); FT = r.w.FT;
  FT.recordCheque({ monto: 1000, tipo: 'nuevo' });
  var invTx = FT.txs().filter(function (x) { return x.type === 'inversion'; })[0];
  t.check('a Inversion general llegan 120', invTx && invTx.amount === 120 && FT.investments('')[0].amount === 120);
  FT.investAporteRemove('ap_general', 120); FT.investAporte('Fidelity', 120, today);   // lo mismo que hace "Mover a…"
  FT.deleteTx(invTx.id);
  var restoAp = FT.investments('').reduce(function (s2, i) { return s2 + (parseFloat(i.amount) || 0); }, 0);
  t.check('deshacer el cheque despues de mover: el total invertido baja a 0 (no se duplica)', Math.abs(restoAp) < 0.005, restoAp);
  FT.investAporte('Fidelity', 50, today); FT.investAporte('fidelity ', 25, today);
  t.check('Fidelity y fidelity son la misma plataforma', FT.investments('').filter(function (i) { return i.aporte; }).length === 1);
  FT.investAporte('General', 10, today); FT.investAporte('S&P', 10, today); FT.investAporte('S-P', 10, today);
  var ids = FT.investments('').filter(function (i) { return i.aporte; }).map(function (i) { return i.id; });
  t.check('una plataforma llamada General o nombres con simbolos no chocan con otra posicion', ids.length === 4 && ids.indexOf('ap_general') < 0, JSON.stringify(ids));
  // partes mal guardadas (suman mas de 100) se normalizan
  var bad = FT.savingsParts({ savingsParts: [{ k: 'emerg', p: 70 }, { k: 'libre', p: 60 }, { k: 'inv:', p: 10 }] });
  t.check('si las partes suman mas de 100 se ajustan y nunca reparten de mas', bad[0].p + bad[1].p + bad[2].p <= 100.001 && bad[2].p >= 0, JSON.stringify(bad));

  // ── escape de nombres de plataforma ──
  var o6 = clone(base);
  o6.ls.ft_investments = [{ id: 'ap_x', ticker: 'X', type: 'other', shares: 1, avgPrice: 5, curPrice: 5, amount: 5, platform: '<img src=x onerror="window.__xss=1">', aporte: true, modo: 'nueva', fecha: today }];
  r = await lib.load('/inversiones.html', o6); await sleep(300);
  t.check('un nombre de plataforma con HTML no se ejecuta', r.d.querySelectorAll('#root img').length === 0 && !r.w.__xss, r.d.querySelectorAll('#root img').length);
};
