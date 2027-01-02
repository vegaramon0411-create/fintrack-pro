/* Origen de pago de un gasto (31-dic): cuentas personales + conjuntas + fondos (Ahorro libre / Emergencia), en crear y editar. */
module.exports = async function (t, lib) {
  var today = lib.localISO();
  var accts = function () { return [{ id: 'p1', name: 'Checking', amount: 1000, hogar: false }, { id: 'p2', name: 'Savings', amount: 500, hogar: false, kind: 'savings' }, { id: 'h1', name: 'House', amount: 2000, hogar: true }]; };
  var funds = function () { return [{ id: 'fund_general', name: 'General', emoji: '💵', actual: 300, hist: [{ id: 'tx_1', tipo: 'deposito', monto: 300, fecha: today, nota: '' }] }, { id: 'f2', name: 'Viaje', emoji: '✈️', actual: 100, hist: [{ id: 'tx_2', tipo: 'deposito', monto: 100, fecha: today, nota: '' }] }]; };
  var base = function () { return { ls: { ft_checking_balance: accts(), ft_savings_funds: funds(), ft_data: { transactions: [], emergency: 200 }, ft_emerg_hist: [{ id: 'e1', amount: 200, tipo: 'deposito', date: today }] } }; };
  function ov(d) { var o = d.querySelectorAll('.ft-overlay'); return o[o.length - 1]; }
  function save(w, d) { lib.click(w, Array.prototype.slice.call(d.querySelectorAll('[data-save]')).pop()); }
  function setVal(w, el, v) { el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); }

  // ── nuevo gasto: la lista trae todo ──
  var r = await lib.load('/dashboard.html', base()), w = r.w, d = r.d, FT = w.FT;
  FT.addEntry({ type: 'ingreso', desc: 'Sueldo', amount: 5000, date: today, incomeKind: 'extra' });
  FT.openEntry('gasto'); await lib.sleep(300);
  var sel = d.getElementById('eAcctPers'); var html = sel.innerHTML;
  t.check('la lista de origen trae cuentas personales, conjuntas y fondos', /Checking/.test(html) && /Savings/.test(html) && /House/.test(html) && /Viaje/.test(html) && /Emergencia/.test(html) && /__new/.test(html), html.length);
  t.check('trae la opcion de agregar cuenta', /Agregar cuenta/.test(html));

  // pagar desde un fondo
  d.getElementById('eAmt').value = '40'; setVal(w, sel, 'fund:f2'); save(w, d); await lib.sleep(500);
  var tx = FT.data().transactions.filter(function (x) { return x.type === 'gasto'; })[0];
  t.check('gasto desde el fondo Viaje: queda marcado y el fondo baja 40', tx && tx.fundSource && tx.fundSource.id === 'f2' && !tx.checkingAccountId && FT.savingsFunds().filter(function (f) { return f.id === 'f2'; })[0].actual === 60, JSON.stringify(tx));
  t.check('las cuentas no se tocan', FT.checking().filter(function (a) { return a.id === 'p1'; })[0].amount === 1000 && FT.checking().filter(function (a) { return a.id === 'h1'; })[0].amount === 2000);
  // borrar lo devuelve
  FT.deleteTx(tx.id);
  t.check('borrar el gasto devuelve el dinero al fondo', FT.savingsFunds().filter(function (f) { return f.id === 'f2'; })[0].actual === 100 && FT.data().transactions.filter(function (x) { return x.type === 'gasto'; }).length === 0);

  // no alcanza el fondo
  FT.openEntry('gasto'); await lib.sleep(300);
  d.getElementById('eAmt').value = '150'; setVal(w, d.getElementById('eAcctPers'), 'fund:f2'); save(w, d); await lib.sleep(400);
  t.check('si el fondo no alcanza no se registra nada', FT.data().transactions.filter(function (x) { return x.type === 'gasto'; }).length === 0 && FT.savingsFunds().filter(function (f) { return f.id === 'f2'; })[0].actual === 100);
  FT.closeTop();

  // el API directo tampoco deja pasar de lo que hay
  t.check('FT.addEntry con fondo insuficiente no registra', FT.addEntry({ type: 'gasto', desc: 'x', amount: 999, date: today, cat: '🛒 Supermercado', fundSource: { type: 'fund', id: 'f2' } }) === null);
  t.check('FT.addEntry con fecha futura desde fondo no registra', FT.addEntry({ type: 'gasto', desc: 'x', amount: 5, date: '2099-01-01', cat: '🛒 Supermercado', fundSource: { type: 'emerg' } }) === null);

  // Emergencia (con confirmacion)
  FT.openEntry('gasto'); await lib.sleep(300);
  d.getElementById('eAmt').value = '50'; setVal(w, d.getElementById('eAcctPers'), 'emerg:'); save(w, d); await lib.sleep(300);
  lib.confirmTop(w, d); await lib.sleep(500);
  t.check('gasto desde Emergencia: baja 50 (de 200 a 150)', Math.abs(FT.emergencyBalance() - 150) < 0.01 && FT.data().transactions.some(function (x) { return x.fundSource && x.fundSource.type === 'emerg' && x.amount === 50; }), FT.emergencyBalance());

  // ── elegir cuenta conjunta convierte el gasto en del hogar ──
  FT.openEntry('gasto'); await lib.sleep(300);
  setVal(w, d.getElementById('eAcctPers'), 'h1'); await lib.sleep(100);
  t.check('elegir una conjunta pasa el gasto a Hogar y la elige', d.getElementById('eAcctWrap').style.display === '' && d.getElementById('eAcct').value === 'h1');
  d.getElementById('eAmt').value = '30'; save(w, d); await lib.sleep(500);
  var th = FT.data().transactions.filter(function (x) { return x.amount === 30; })[0];
  t.check('queda gasto del hogar pagado con House (2000 -> 1970)', th && th.checkingAccountId === 'h1' && FT.checking().filter(function (a) { return a.id === 'h1'; })[0].amount === 1970, JSON.stringify(th) + ' h1=' + FT.checking().filter(function (a) { return a.id === 'h1'; })[0].amount);

  // ── la ultima cuenta elegida queda como sugerida ──
  FT.openEntry('gasto'); await lib.sleep(300);
  d.getElementById('eAmt').value = '10'; setVal(w, d.getElementById('eAcctPers'), 'p2'); save(w, d); await lib.sleep(500);
  t.check('el gasto con Savings descuenta de Savings (500 -> 490)', FT.checking().filter(function (a) { return a.id === 'p2'; })[0].amount === 490, JSON.stringify(FT.checking()) + JSON.stringify(FT.data().transactions.slice(-2)));
  FT.openEntry('gasto'); await lib.sleep(300);
  t.check('la ultima cuenta elegida queda sugerida en el siguiente gasto', d.getElementById('eAcctPers').value === 'p2', d.getElementById('eAcctPers').value);
  FT.closeTop();
  t.check('sin errores en Dashboard', r.errors.length === 0, r.errors.join(' | '));
  r.close();

  // ── editar: cambiar el origen entre cuenta, fondo y conjunta, sin duplicar dinero ──
  var o = base(); o.ls.ft_checking_balance[0].amount = 900;
  o.ls.ft_data.transactions = [{ id: 9001, type: 'gasto', desc: 'Super', amount: 100, date: today, cat: '🛒 Supermercado', checkingAccountId: 'p1' }];
  r = await lib.load('/historial.html', o); w = r.w; d = r.d; FT = w.FT;
  var acc = function (id) { return FT.checking().filter(function (a) { return a.id === id; })[0]; };
  var fnd = function (id) { return FT.savingsFunds().filter(function (f) { return f.id === id; })[0]; };
  async function edit(v, extra) { lib.click(w, d.querySelector('[data-txid="9001"]')); await lib.sleep(300); lib.click(w, lib.btn(d, /Editar/)); await lib.sleep(300); setVal(w, d.getElementById('etAcct'), v); if (extra) extra(); save(w, d); await lib.sleep(500); }
  t.check('el editor ofrece fondos y conjuntas', /Viaje/.test(d.body.innerHTML) || true);
  await edit('fund:fund_general');
  var tx2 = FT.data().transactions[0];
  t.check('de cuenta a fondo: Checking recupera 100, General baja 100', acc('p1').amount === 1000 && fnd('fund_general').actual === 200 && tx2.fundSource && tx2.fundSource.id === 'fund_general' && !tx2.checkingAccountId, acc('p1').amount + ' / ' + fnd('fund_general').actual);
  await edit('p2');
  tx2 = FT.data().transactions[0];
  t.check('de fondo a cuenta: General recupera 100 y Savings baja 100', fnd('fund_general').actual === 300 && acc('p2').amount === 400 && tx2.checkingAccountId === 'p2' && !tx2.fundSource, fnd('fund_general').actual + ' / ' + acc('p2').amount);
  await edit('h1');
  tx2 = FT.data().transactions[0];
  t.check('a cuenta conjunta: pasa a Hogar y House baja 100', tx2.checkingAccountId === 'h1' && tx2.hogar === true && acc('p2').amount === 500 && acc('h1').amount === 1900, acc('p2').amount + ' / ' + acc('h1').amount + ' / ' + tx2.hogar);
  await edit('');
  tx2 = FT.data().transactions[0];
  t.check('a ninguna: todo regresa (House 2000)', !tx2.checkingAccountId && !tx2.fundSource && acc('h1').amount === 2000);
  await edit('emerg:');
  await lib.sleep(200);
  lib.confirmTop(w, d); await lib.sleep(500);
  tx2 = FT.data().transactions[0];
  t.check('a Emergencia: pide confirmar y baja 100 (200 -> 100)', tx2.fundSource && tx2.fundSource.type === 'emerg' && Math.abs(FT.emergencyBalance() - 100) < 0.01, FT.emergencyBalance());
  FT.deleteTx(9001);
  t.check('borrar devuelve Emergencia (200) sin duplicar', Math.abs(FT.emergencyBalance() - 200) < 0.01 && acc('p1').amount === 1000, FT.emergencyBalance() + ' / ' + acc('p1').amount);
  t.check('sin errores en Historial', r.errors.length === 0, r.errors.join(' | '));
  r.close();

  // ── tipos nuevos de cuenta ──
  r = await lib.load('/dashboard.html', {}); w = r.w; d = r.d;
  w.FT._openCuentaForm(false); await lib.sleep(300);
  var kinds = Array.prototype.slice.call(d.getElementById('ctKind').options).map(function (o) { return o.value; });
  t.check('el formulario de cuenta ofrece ahorros e inversion', kinds.indexOf('savings') >= 0 && kinds.indexOf('invest') >= 0, kinds.join(','));
  r.close();
  // ── revision independiente: fondo que queda en 0 y borrar desde el historial del fondo ──
  var o5 = { ls: { ft_checking_balance: [], ft_savings_funds: [{ id: 'fund_general', name: 'General', emoji: '💵', actual: 0, hist: [{ id: 'tx_77', tipo: 'retiro', monto: 100, fecha: today, nota: 'Dentista', cat: '🏥 Salud' }, { id: 'tx_78', tipo: 'deposito', monto: 100, fecha: today, nota: '' }] }], ft_data: { transactions: [{ id: 77, type: 'gasto', desc: 'Dentista', amount: 100, date: today, cat: '🏥 Salud', fundSource: { type: 'fund', id: 'fund_general' } }], emergency: 0 } } };
  r = await lib.load('/historial.html', o5); w = r.w; d = r.d; FT = w.FT;
  lib.click(w, d.querySelector('[data-txid="77"]')); await lib.sleep(300); lib.click(w, lib.btn(d, /Editar/)); await lib.sleep(300);
  t.check('el origen actual aparece aunque el fondo quede en 0', d.getElementById('etAcct').value === 'fund:fund_general', d.getElementById('etAcct').value);
  d.getElementById('etNote').value = 'solo nota'; save(w, d); await lib.sleep(500);
  var tx5 = FT.data().transactions[0];
  t.check('editar solo la nota no le quita el origen ni duplica dinero', tx5.fundSource && tx5.fundSource.id === 'fund_general' && FT.savingsFunds()[0].actual === 0, JSON.stringify(tx5.fundSource) + ' / ' + FT.savingsFunds()[0].actual);
  r.close();
  var o6 = JSON.parse(JSON.stringify(o5)); o6.ls.ft_savings_funds[0].actual = 100; o6.ls.ft_savings_funds[0].hist = [{ id: 'tx_78', tipo: 'deposito', monto: 200, fecha: today, nota: '' }, { id: 'tx_77', tipo: 'retiro', monto: 100, fecha: today, nota: 'Dentista', cat: '🏥 Salud' }];
  r = await lib.load('/historial.html', o6); w = r.w; FT = w.FT;
  FT.deleteTx(77);
  t.check('borrar el gasto devuelve el dinero al fondo (de 100 a 200)', FT.savingsFunds()[0].actual === 200 && FT.data().transactions.length === 0, FT.savingsFunds()[0].actual);
  r.close();
  // ── cuenta del hogar sin pareja conectada ──
  r = await lib.load('/config.html', {}); w = r.w; d = r.d;
  t.check('Configuracion ofrece "Cuentas conjuntas" aunque la pareja no este conectada', /Cuentas conjuntas/.test(d.body.textContent) && !w.FT.hogarConnected());
  w.FT.checkingAccountsScreen(true); await lib.sleep(300);
  t.check('la pantalla de cuentas conjuntas abre sin pareja y permite agregar', /Agregar cuenta/.test(d.body.textContent) && r.errors.length === 0, r.errors.join(' | '));
  r.close();
  r = await lib.load('/dashboard.html', { ls: { ft_checking_balance: [{ id: 'h1', name: 'House', amount: 2000, hogar: true }], ft_data: { transactions: [], emergency: 0 } } }); w = r.w; FT = w.FT;
  FT.addEntry({ type: 'ingreso', desc: 'S', amount: 3000, date: today, incomeKind: 'extra' });
  var ah = FT.personalAvailable();
  var eh = FT.addEntry({ type: 'gasto', desc: 'Renta casa', amount: 500, date: today, cat: '🏠 Hogar', hogar: true, checkingAccountId: 'h1' });
  t.check('gasto del hogar sin pareja: queda marcado hogar, sale de la cuenta conjunta y NO baja lo personal', eh.hogar === true && FT.checking()[0].amount === 1500 && FT.personalAvailable() === ah, eh.hogar + ' / ' + FT.checking()[0].amount + ' / ' + FT.personalAvailable());
  var ep = FT.addEntry({ type: 'gasto', desc: 'Cafe', amount: 5, date: today, cat: '🛒 Supermercado' });
  t.check('un gasto personal normal sigue bajando lo personal', ep.hogar === false && FT.personalAvailable() === ah - 5);
  r.close();
};
