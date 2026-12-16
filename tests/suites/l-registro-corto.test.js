/* Registro corto: 3 pantallas (tu perfil, cuanto tienes hoy, todo listo). Saldos opcionales; 50/30/20 por defecto. */
module.exports = async function (t, lib) {
  var r = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w = r.w, d = r.d;
  w.startWizard();
  var shown = function () { return [1, 2, 3].filter(function (i) { return d.getElementById('wp' + i).classList.contains('show'); }).join(','); };
  var primary = function (i) { return d.querySelector('#wp' + i + ' .lg-btn.primary'); };

  t.check('el registro tiene 3 pantallas (ya no hay una cuarta)', !!d.getElementById('wp3') && !d.getElementById('wp4') && d.querySelectorAll('.wz-steps .st').length === 3);
  t.check('la pantalla 1 pide solo nombre, ingreso y cada cuanto te pagan', !!d.getElementById('wName') && !!d.getElementById('wIncInput') && !!d.getElementById('wFreq') && !d.getElementById('wCurrency').closest('#wp1'));
  t.check('empieza en la pantalla 1', shown() === '1', shown());

  // ingreso en 0: no avanza
  var inp = d.getElementById('wIncInput');
  inp.value = '0'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  lib.click(w, primary(1));
  t.check('sin ingreso no avanza', shown() === '1', shown());
  inp.value = '4000'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));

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

  // pantalla 2 -> 3 con saldos
  w.wzGo(2);
  d.getElementById('wBalCheck').value = '1500'; d.getElementById('wBalCheck').dispatchEvent(new w.Event('input', { bubbles: true }));
  d.getElementById('wBalCash').value = '200'; d.getElementById('wBalCash').dispatchEvent(new w.Event('input', { bubbles: true }));
  d.getElementById('wBalSav').value = '800'; d.getElementById('wBalSav').dispatchEvent(new w.Event('input', { bubbles: true }));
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
  t.check('crea cuenta de cheques y efectivo con lo escrito', ac.length === 2 && ac.some(function (a) { return a.amount === 1500 && a.kind === 'checking'; }) && ac.some(function (a) { return a.amount === 200 && a.kind === 'cash'; }), JSON.stringify(ac));
  t.check('registra el ahorro inicial', w.FT.savingsBalance() === 800, String(w.FT.savingsBalance()));
  t.check('ya no manda al paso largo de saldos', w.localStorage.getItem('ft_onboarding_saldos_done') === '1' && u.balancesSkipped === false);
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
  t.check('sin errores en el registro corto', errs.length === 0 && errs2.length === 0, errs.concat(errs2).join(' | '));
};
