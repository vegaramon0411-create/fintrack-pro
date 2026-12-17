/* Captura de saldos: vaults dentro de una cuenta, cuentas conjuntas, varias fotos a la vez, sin doble conteo. */
module.exports = async function (t, lib) {
  var r = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w = r.w, d = r.d, FT = w.FT;
  w.startWizard(); w.wzGo(2);
  var last = function (sel) { var l = d.querySelectorAll(sel); return l[l.length - 1] || null; };
  var save = function () { return last('.ft-modal-foot [data-save]'); };
  var fakeFiles = function (inp, n) { var fs = []; for (var i = 0; i < n; i++) fs.push({ name: 'c' + i + '.png', type: 'image/png' }); Object.defineProperty(inp, 'files', { value: fs, configurable: true }); inp.dispatchEvent(new w.Event('change', { bubbles: true })); };

  // ── las piezas reales existen (los demas tests las reemplazan por simulaciones) ──
  t.check('existen las funciones reales de lectura: _bcRead, _bcAsk, _bcParse, _bcMerge, _bcQuota, _bcLeft', ['_bcRead', '_bcAsk', '_bcParse', '_bcMerge', '_bcQuota', '_bcLeft', '_bcNum'].every(function (k) { return typeof FT[k] === 'function'; }));
  // si leer la imagen truena de golpe, no se queda cargando para siempre
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 0 });
  FT._bcRead = function () { throw new Error('boom'); };
  lib.click(w, d.getElementById('wCapture'));
  fakeFiles(last('.ft-modal-box #bcFile'), 2);
  await lib.sleep(80);
  t.check('si la lectura falla de golpe vuelve a la guia y no queda en "Leyendo..."', !!last('.ft-modal-box .bc-phone') && !save().disabled && FT.get('ft_bc_quota', {}).n === 0);
  FT.closeTop();

  // ── una cuenta de ahorro con vaults: nunca se cuenta el total de la cuenta ──
  var sav = FT._bcParse({ accounts: [
    { name: 'Savings ••••9193', balance: 5006, type: 'ahorro', joint: false, available: 5.8, vaults: [
      { name: 'Credit card', balance: 0.13 }, { name: 'Emergency Fund', balance: 5000.01 }, { name: 'Tarjetas de crédito y vuelos México', balance: 0.06 } ] }
  ] });
  var sum = sav.reduce(function (s, x) { return s + x.a; }, 0);
  t.check('vaults + disponible: una fila por vault y una por lo disponible, sin repetir el total', sav.length === 4 && Math.abs(sum - 5006) < 0.005, JSON.stringify(sav));
  t.check('"Emergency Fund" va a Fondo de emergencia y lo disponible a Ahorro libre', sav[1].t === 'emerg' && sav[3].t === 'libre' && sav[3].a === 5.8 && sav[0].t === 'ahorro');
  t.check('cada vault dice dentro de que cuenta esta, y cuadra', sav.every(function (x) { return x.p === 'Savings' && !x.bad; }));

  // ── conjunta: sus vaults y su disponible quedan con nombre (no se mezclan con tu ahorro libre) ──
  var jt = FT._bcParse({ accounts: [
    { name: 'Joint Savings', balance: 11199.13, type: 'ahorro', joint: true, available: 2822.17, vaults: [
      { name: 'House + Services', balance: 5983.43 }, { name: 'Fencing', balance: 220.96 }, { name: 'Joint Wedding', balance: 2172.57 } ] },
    { name: 'Emergency joint', balance: 10, type: 'cuenta' }
  ] });
  t.check('cuenta conjunta: sus vaults y su disponible suman el saldo y quedan marcados como conjuntos', jt.length === 5 && jt.slice(0, 4).every(function (x) { return x.j && x.t === 'ahorro'; }) && Math.abs(jt.slice(0, 4).reduce(function (s, x) { return s + x.a; }, 0) - 11199.13) < 0.005, JSON.stringify(jt));
  t.check('"joint"/"conjunta" en el nombre tambien la marca como conjunta', jt[4].j === true);

  // ── si no cuadra, se avisa ──
  var bad = FT._bcParse({ accounts: [{ name: 'Ahorros', balance: 1000, type: 'ahorro', available: 100, vaults: [{ name: 'A', balance: 300 }] }] });
  t.check('si los vaults no suman el saldo de la cuenta, se marca para avisar', bad.length === 2 && bad.every(function (x) { return x.bad; }));
  var noAv = FT._bcParse({ accounts: [{ name: 'Ahorros', balance: 1000, type: 'ahorro', vaults: [{ name: 'A', balance: 300 }] }] });
  t.check('sin "disponible", lo que sobra se calcula y cuadra', noAv.length === 2 && noAv[1].a === 700 && !noAv[1].bad);
  t.check('una tarjeta con "vaults" no los usa (solo ahorro y cuentas)', FT._bcParse({ accounts: [{ name: 'Visa', balance: 500, type: 'tarjeta', vaults: [{ name: 'x', balance: 5 }] }] }).length === 1);

  // ── varias fotos: la cuenta que sale en dos se queda con la mas detallada ──
  var home = FT._bcParse({ accounts: [
    { name: 'Checking', balance: 0.22, type: 'cuenta' }, { name: 'Savings', balance: 5006, type: 'ahorro' },
    { name: 'Joint Checking', balance: 874.25, type: 'cuenta', joint: true }, { name: 'Joint Savings', balance: 11199.13, type: 'ahorro', joint: true } ] });
  var m = FT._bcMerge([home, sav, jt.slice(0, 4)]);
  var total = m.reduce(function (s, x) { return s + x.a; }, 0);
  t.check('home + ahorros + conjunta: no se cuenta dos veces ni el ahorro ni el ahorro conjunto', Math.abs(total - (0.22 + 5006 + 874.25 + 11199.13)) < 0.005 && m.length === 1 + 4 + 1 + 4, total + ' / ' + m.length);
  t.check('la misma foto subida dos veces no duplica', FT._bcMerge([sav, sav]).length === 4);

  // ── la hoja: varias fotos a la vez, agrupado, con conjunta ──
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 0 });
  var reads = 0, answers = [home, sav, jt.slice(0, 4)];
  FT._bcRead = function () { return Promise.resolve('AAAA'); };
  FT._bcAsk = function () { return Promise.resolve(answers[reads++]); };
  lib.click(w, d.getElementById('wCapture'));
  var inp = last('.ft-modal-box #bcFile');
  t.check('el selector acepta varias imagenes', inp.hasAttribute('multiple'));
  fakeFiles(inp, 3);
  await lib.sleep(80);
  var box = last('.ft-modal-box'), rows = box.querySelectorAll('.bc-row');
  t.check('lee las 3 fotos y muestra una lista unida', reads === 3 && rows.length === 10, reads + ' / ' + rows.length);
  t.check('cada foto cuenta contra el tope diario', FT.get('ft_bc_quota', {}).n === 3);
  t.check('los vaults dicen "Dentro de" su cuenta', /Dentro de «Savings»/.test(box.textContent) && /Dentro de «Joint Savings»/.test(box.textContent));
  t.check('avisa que las conjuntas se guardan en tu lista por ahora', /conjuntas/.test(box.textContent) && box.querySelectorAll(".bc-j input:checked").length === 5);
  t.check('el tipo se puede cambiar a Ahorro libre y Fondo de emergencia', !!box.querySelector('select option[value="libre"]') && !!box.querySelector('select option[value="emerg"]'));
  // quitar la marca de conjunta en una fila
  var jc = box.querySelector('.bc-j input:checked'); jc.checked = false; jc.dispatchEvent(new w.Event('change', { bubbles: true }));
  lib.click(w, save());
  t.check('al confirmar cierra la hoja', FT._stack.length === 0);
  var K = w.W.rows.map(function (x) { return x.k; });
  t.check('la lista del registro: cuentas, ahorro libre, emergencia y ahorros con nombre', K.indexOf('libre') > -1 && K.indexOf('emerg') > -1 && K.filter(function (k) { return k === 'ahorro'; }).length >= 5 && K.indexOf('cuenta') > -1, K.join(','));
  var jrows = w.W.rows.filter(function (x) { return x.j; });
  t.check('las conjuntas quedan marcadas en la lista, con aviso', jrows.length === 4 && /Conjunta/.test(d.getElementById('wRows').textContent) && /no cuentan en tu dinero personal/.test(d.getElementById('wRows').textContent), String(jrows.length));
  t.check('una conjunta nunca cae en el ahorro libre ni en la emergencia', jrows.every(function (x) { return x.k !== 'libre' && x.k !== 'emerg'; }));
  var have = d.getElementById('wTotHave').textContent.replace(/[^0-9.]/g, '');
  t.check('el total que ves cuadra con tu dinero personal (las conjuntas no cuentan)', Math.abs(parseFloat(have) - (0.22 + 5006 + 874.25)) < 0.011, have);

  // ── al terminar: ahorros con nombre en sus fondos, emergencia, libre ──
  w.goStep3(); w.finishSetup();
  var funds = FT.savingsFunds().map(function (f) { return f.name; });
  t.check('guarda los vaults como fondos con nombre', funds.indexOf('Credit card') > -1 && funds.indexOf('House + Services') < 0, funds.join('|'));
  t.check('los vaults conjuntos esperan en la lista de pendientes del hogar, no en tu dinero', FT.jointPending().length === 4 && FT.jointPending().some(function (x) { return x.name === 'Fencing' && x.p === 'Joint Savings'; }), JSON.stringify(FT.jointPending().map(function (x) { return x.name; })));
  t.check('el vault "Emergency Fund" va al fondo de emergencia', Math.abs(FT.emergencyBalance() - 5000.01) < 0.011);
  t.check('las cuentas guardadas son de uno (no se marca hogar todavia)', FT.checking().length === 2 && FT.checking().every(function (c) { return !c.hogar; }), JSON.stringify(FT.checking().map(function (c) { return c.name; })));

  // ── correcciones de la revision independiente ──
  var A = FT._bcParse({ accounts: [{ name: 'Checking', balance: 2000, type: 'cuenta' }] }), B = FT._bcParse({ accounts: [{ name: 'Checking', balance: 800, type: 'cuenta' }] });
  var mm = FT._bcMerge([A, B]);
  t.check('dos cuentas con el mismo nombre y saldo distinto no se pierden: quedan las dos y se marcan', mm.length === 2 && mm.every(function (x) { return x.dn; }) && mm[0].a + mm[1].a === 2800);
  t.check('el mismo nombre y el mismo saldo en dos fotos si es la misma cuenta', FT._bcMerge([A, A]).length === 1);
  var chase = FT._bcMerge([FT._bcParse({ accounts: [{ name: 'Chase', balance: 500, type: 'cuenta' }] }), FT._bcParse({ accounts: [{ name: 'Chase', balance: 300, type: 'tarjeta' }] })]);
  t.check('una cuenta y una tarjeta con el mismo nombre no se fusionan', chase.length === 2 && !chase[0].dn);
  var n1 = FT._bcParse({ accounts: [{ name: '', balance: 10, type: 'cuenta' }] }), n2 = FT._bcParse({ accounts: [{ name: '', balance: 20, type: 'cuenta' }] });
  t.check('dos cuentas sin nombre en fotos distintas no se fusionan', FT._bcMerge([n1, n2]).length === 2);
  var p1 = FT._bcParse({ accounts: [{ name: 'Ahorros', balance: 600, type: 'ahorro', available: 0, vaults: [{ name: 'A', balance: 100 }, { name: 'B', balance: 200 }, { name: 'C', balance: 300 }] }] });
  var p2 = FT._bcParse({ accounts: [{ name: 'Ahorros', balance: 600, type: 'ahorro', available: 0, vaults: [{ name: 'C', balance: 300 }, { name: 'D', balance: 400 }] }] });
  var pm = FT._bcMerge([p1, p2]);
  t.check('capturas parciales de la misma cuenta se unen sin repetir vaults, y avisa que ahora no cuadra', pm.length === 4 && pm.every(function (x) { return x.bad; }), JSON.stringify(pm.map(function (x) { return x.n + x.a; })));
  t.check('nombres con letras fuera de a-z (ü, ñ) tambien se reconocen', FT._bcKey('Cuenta Ñandú') === 'cuentañandú');
  // el filtro de repetidos de la lista no borra dos vaults iguales de una captura
  w.W.rows = []; w.drawRows();
  FT._bcRead = function () { return Promise.resolve('AAAA'); };
  FT._bcAsk = function () { return Promise.resolve(FT._bcParse({ accounts: [{ name: 'Ahorros', balance: 200, type: 'ahorro', available: 0, vaults: [{ name: '', balance: 100 }, { name: '', balance: 100 }] }] })); };
  lib.click(w, d.getElementById('wCapture'));
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 0 });
  fakeFiles(last('.ft-modal-box #bcFile'), 1);
  await lib.sleep(80);
  lib.click(w, save());
  t.check('dos vaults con el mismo monto en la misma captura se guardan los dos', w.W.rows.length === 2, JSON.stringify(w.W.rows.map(function (x) { return x.n + x.a; })));

  // ── el tope: solo se leen las fotos que quedan ──
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 4 });
  t.check('quedan N capturas segun el tope', FT._bcLeft() === 1);

  var errs = r.errors.slice();
  r.close();
  t.check('sin errores en captura con vaults', errs.length === 0, errs.join(' | '));
};
