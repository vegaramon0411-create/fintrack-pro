/* Registro corto: 3 pantallas (tu perfil, donde tienes tu dinero [lista armable], todo listo). 50/30/20 por defecto. */
module.exports = async function (t, lib) {
  var r = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w = r.w, d = r.d;
  w.startWizard();
  var shown = function () { return [1, 2, 3].filter(function (i) { return d.getElementById('wp' + i).classList.contains('show'); }).join(','); };
  var primary = function (i) { return d.querySelector('#wp' + i + ' .lg-btn.primary'); };
  var type = function (el, v) { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  var rowEls = function () { return Array.prototype.slice.call(d.querySelectorAll('#wRows .bl-row')); };
  var fill = function (i, name, amt, tgt) {
    var row = rowEls()[i], ins = row.querySelectorAll('input');
    if (name != null) type(ins[0], name);
    if (amt != null) type(ins[1], amt);
    if (tgt != null) type(ins[2], tgt);
  };
  var addChip = function (k) { lib.click(w, d.querySelector('.bl-add button[onclick="addRow(\'' + k + '\')"]')); };

  t.check('el registro tiene 3 pantallas (ya no hay una cuarta)', !!d.getElementById('wp3') && !d.getElementById('wp4') && d.querySelectorAll('.wz-steps .st').length === 3);
  t.check('la pantalla 1 pide solo nombre, ingreso y cada cuanto te pagan', !!d.getElementById('wName') && !!d.getElementById('wIncInput') && !!d.getElementById('wFreq') && !d.getElementById('wCurrency').closest('#wp1'));
  t.check('empieza en la pantalla 1', shown() === '1', shown());

  // ingreso en 0: no avanza
  var inp = d.getElementById('wIncInput');
  type(inp, '0');
  lib.click(w, primary(1));
  t.check('sin ingreso no avanza', shown() === '1', shown());
  type(inp, '4000');

  // quincenal (por defecto) sin fecha: no avanza
  lib.click(w, primary(1));
  t.check('quincenal sin fecha de pago no avanza', shown() === '1', shown());
  t.check('quincenal pide la fecha y no pide dia de la semana', d.getElementById('wAnchorWrap').style.display !== 'none' && d.getElementById('wDayWrap').style.display === 'none');

  // con fecha: avanza y el dia de la semana sale de esa fecha
  var anchor = d.getElementById('wAnchor'); anchor.value = '2026-12-10'; anchor.dispatchEvent(new w.Event('change', { bubbles: true }));
  lib.click(w, primary(1));
  var dn = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  t.check('con la fecha avanza a la pantalla 2', shown() === '2', shown());
  t.check('el dia de pago sale de la fecha (nunca la contradice)', w.W.payDay === dn[new Date('2026-12-10T00:00:00').getDay()], w.W.payDay);

  // semanal: no necesita fecha, pide el dia
  lib.click(w, d.querySelector('#wFreq button[data-f="weekly"]'));
  t.check('semanal muestra el dia y no la fecha', d.getElementById('wDayWrap').style.display !== 'none' && d.getElementById('wAnchorWrap').style.display === 'none');
  lib.click(w, d.querySelector('#wFreq button[data-f="biweekly"]'));

  // ── pantalla 2: lista armable ──
  w.wzGo(2);
  t.check('arranca con 3 filas: cheques, efectivo y ahorro', rowEls().length === 3 && /Cuenta de cheques/.test(rowEls()[0].textContent) && /Efectivo/.test(rowEls()[1].textContent) && /Ahorro libre/.test(rowEls()[2].textContent));
  t.check('hay botones para agregar cuenta, ahorro con nombre, emergencia, meta, inversion y deuda', d.querySelectorAll('.bl-add button').length === 6);
  fill(0, 'SoFi', '6500');
  fill(1, null, '300');
  fill(2, null, '700');
  addChip('cuenta'); fill(3, 'Nu', '1200');
  addChip('ahorro'); fill(4, 'Carro', '500');
  addChip('emerg'); fill(5, null, '1500');
  addChip('meta'); fill(6, 'Vacaciones', '800', '3000');
  addChip('inv'); fill(7, 'VOO', '2000');
  addChip('deuda'); fill(8, 'Visa', '1800');
  t.check('ahora hay 9 filas', rowEls().length === 9, String(rowEls().length));
  t.check('los totales suben: tienes 13,500 y debes 1,800', /13,?500/.test(d.getElementById('wTotHave').textContent) && /1,?800/.test(d.getElementById('wTotOwe').textContent), d.getElementById('wTotHave').textContent + ' / ' + d.getElementById('wTotOwe').textContent);
  lib.click(w, rowEls()[8].querySelector('.rm'));
  t.check('la X quita la fila y baja el total de deudas', rowEls().length === 8 && /\$0/.test(d.getElementById('wTotOwe').textContent), d.getElementById('wTotOwe').textContent);
  addChip('deuda'); fill(8, 'Visa', '1800');

  lib.click(w, primary(2));
  t.check('Continuar lleva a la pantalla 3', shown() === '3', shown());
  var plan = d.getElementById('wPlan').textContent;
  t.check('la pantalla 3 muestra 50/30/20 con montos de su ingreso', /50%/.test(plan) && /30%/.test(plan) && /20%/.test(plan) && /2,?000/.test(plan), plan);

  // terminar
  lib.click(w, primary(3));
  var u = w.FT.user();
  t.check('guarda perfil con 50/30/20 y cheque automatico', u.method === '50/30/20' && u.needsPct === 50 && u.wantsPct === 30 && u.savingsPct === 20 && u.payAuto === true && u.setupDone === true && u.income === 4000, JSON.stringify(u).slice(0, 200));
  t.check('guarda quincenal con su fecha', u.payFreq === 'biweekly' && u.payAnchor === '2026-12-10');
  var ac = w.FT.checking();
  t.check('crea las 3 cuentas con su nombre y monto', ac.length === 3 && ac.some(function (a) { return a.name === 'SoFi' && a.amount === 6500; }) && ac.some(function (a) { return a.name === 'Nu' && a.amount === 1200; }) && ac.some(function (a) { return a.kind === 'cash' && a.amount === 300; }), JSON.stringify(ac));
  var funds = w.FT.savingsFunds();
  var carro = funds.filter(function (f) { return f.name === 'Carro'; })[0];
  t.check('el ahorro con nombre queda en su propio fondo', !!carro && carro.actual === 500, JSON.stringify(funds.map(function (f) { return [f.name, f.actual]; })));
  t.check('el ahorro libre queda en el fondo general', w.FT.savingsBalance() === 1200, String(w.FT.savingsBalance()));
  t.check('el fondo de emergencia se registra', (parseFloat(w.FT.data().emergency) || 0) === 1500, String(w.FT.data().emergency));
  var gl = w.FT.goals();
  t.check('la meta queda en Metas con su objetivo', gl.length === 1 && gl[0].name === 'Vacaciones' && gl[0].saved === 800 && gl[0].target === 3000, JSON.stringify(gl));
  var iv = w.FT.investments('');
  t.check('la inversion se guarda', iv.length === 1 && iv[0].ticker === 'VOO' && iv[0].amount === 2000, JSON.stringify(iv));
  var db = w.FT.debts();
  t.check('la deuda se guarda con su saldo', db.length === 1 && db[0].name === 'Visa' && db[0].balance === 1800, JSON.stringify(db));
  t.check('no manda al paso largo de saldos y no queda como saltado', w.localStorage.getItem('ft_onboarding_saldos_done') === '1' && u.balancesSkipped === false);
  var errs = r.errors.slice();
  r.close();

  // saltar saldos
  var r2 = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w2 = r2.w, d2 = r2.d;
  w2.startWizard();
  lib.click(w2, d2.querySelector('#wFreq button[data-f="monthly"]'));
  w2.goStep2(); w2.wzGo(2);
  lib.click(w2, d2.getElementById('wSkipBal'));
  t.check('"Saltar por ahora" pasa a la pantalla 3 sin crear nada', d2.getElementById('wp3').classList.contains('show'));
  w2.finishSetup();
  var u2 = w2.FT.user();
  t.check('sin saldos: no crea cuentas ni ahorro y queda marcado', (w2.FT.checking() || []).length === 0 && w2.FT.savingsBalance() === 0 && u2.balancesSkipped === true && u2.payFreq === 'monthly', JSON.stringify(u2).slice(0, 160));
  t.check('mensual guarda el dia del mes', String(u2.payDay) === '15', String(u2.payDay));
  var errs2 = r2.errors.slice();
  r2.close();

  // filas vacias no crean nada (solo cuentan las que tienen monto)
  var r3 = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w3 = r3.w, d3 = r3.d;
  w3.startWizard();
  lib.click(w3, d3.querySelector('#wFreq button[data-f="monthly"]'));
  w3.goStep2(); w3.wzGo(2);
  w3.goStep3(); w3.finishSetup();
  t.check('sin escribir montos no se crea ninguna cuenta (aunque no pulses Saltar)', (w3.FT.checking() || []).length === 0 && w3.FT.savingsBalance() === 0 && w3.FT.user().balancesSkipped === true);
  var errs3 = r3.errors.slice();
  r3.close();
  // COP: "1.800" es mil ochocientos (punto de millar); montos negativos no cuentan en los totales
  var r4 = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w4 = r4.w, d4 = r4.d;
  w4.startWizard();
  lib.click(w4, d4.querySelector('#wFreq button[data-f="monthly"]'));
  w4.goStep2(); w4.wzGo(2);
  var cur = d4.getElementById('wCurrency'); cur.value = 'COP'; cur.dispatchEvent(new w4.Event('change', { bubbles: true }));
  var ins = d4.querySelectorAll('#wRows .bl-row')[0].querySelectorAll('input');
  ins[1].value = '1.800'; ins[1].dispatchEvent(new w4.Event('input', { bubbles: true }));
  var ins2 = d4.querySelectorAll('#wRows .bl-row')[1].querySelectorAll('input');
  ins2[1].value = '-500'; ins2[1].dispatchEvent(new w4.Event('input', { bubbles: true }));
  t.check('con COP, 1.800 se lee como mil ochocientos y los negativos no suman', /1,?800/.test(d4.getElementById('wTotHave').textContent) && !/2,?300|1,?300/.test(d4.getElementById('wTotHave').textContent), d4.getElementById('wTotHave').textContent);
  w4.goStep3(); w4.finishSetup();
  t.check('con COP guarda 1800 y el formato latino', (w4.FT.checking()[0] || {}).amount === 1800 && w4.FT.user().numFormat === 'latam' && w4.FT.checking().length === 1, JSON.stringify(w4.FT.checking()));
  var errs4 = r4.errors.slice();
  r4.close();
  t.check('sin errores en el registro corto', errs.length === 0 && errs2.length === 0 && errs3.length === 0 && errs4.length === 0, errs.concat(errs2, errs3, errs4).join(' | '));
};
