/* A1: el diálogo "Vincular a cuenta" refleja el vínculo al instante, permite desvincular,
   la página del fondo dice a qué cuenta está vinculado, y eliminar la cuenta no deja vínculos huérfanos. */
module.exports = async function (t, lib) {
  var accts = [{ id: 'c1', name: 'Mi checking', amount: 1000, hogar: false }];
  var funds = [{ id: 'fund_general', name: 'General', emoji: '💵', actual: 200, meta: 0, hist: [{ id: 'tx_1', tipo: 'deposito', monto: 200, fecha: '2026-11-01' }] }];
  var r = await lib.load('/midinero.html', { ls: { ft_checking_balance: accts, ft_savings_funds: funds, ft_data: { transactions: [], emergency: 350 } } });
  var w = r.w, d = r.d;
  var sheet = function () { var s = d.querySelectorAll('.ft-sheet-body'); return s[s.length - 1]; };
  lib.click(w, d.querySelector('[data-manage]')); await lib.sleep(300);
  lib.click(w, d.querySelector('[data-edit="c1"],[data-menu="c1"],[data-acct-menu="c1"]')); await lib.sleep(300);
  lib.click(w, Array.prototype.slice.call(d.querySelectorAll('[data-act="vault"]')).pop()); await lib.sleep(400);
  t.check('se abre "Vincular a Mi checking"', /Vincular a Mi checking/.test(d.body.textContent));
  lib.click(w, sheet().querySelector('[data-link^="emerg"]')); await lib.sleep(400);
  var s2 = sheet(), unlink = s2.querySelector('[data-link^="emerg"][data-mode="off"]');
  t.check('al vincular, la fila cambia a Desvincular sin cerrar el diálogo', !!unlink && /Desvincular/.test(unlink.textContent), s2.textContent.slice(0, 300));
  t.check('aparece la sección YA VINCULADOS', /Ya vinculados/i.test(s2.textContent));
  var ac = function () { return w.FT.checking()[0]; };
  t.check('el libre baja 350 y el TOTAL de la cuenta no cambia', ac().amount === 650 && Math.abs(w.FT.accountTotal(ac()) - 1000) < 0.01, ac().amount + ' / ' + w.FT.accountTotal(ac()));
  t.check('al reabrir sigue vinculada (se lee bien después de guardar)', w.FT.emergencyAccountId() === 'c1' && w.FT.accountVaults('c1').length === 1);
  lib.click(w, s2.querySelector('[data-link^="emerg"][data-mode="off"]')); await lib.sleep(400);
  t.check('al desvincular revierte al instante y libera el saldo', ac().amount === 1000 && w.FT.emergencyAccountId() === null && !!sheet().querySelector('[data-link^="emerg"][data-mode="on"]'), ac().amount);
  // vincular el fondo General y la emergencia para las pruebas siguientes
  lib.click(w, sheet().querySelector('[data-link^="fund"]')); await lib.sleep(300);
  lib.click(w, sheet().querySelector('[data-link^="emerg"]')); await lib.sleep(300);
  t.check('dos fondos vinculados: libre 450, total 1000', ac().amount === 450 && Math.abs(w.FT.accountTotal(ac()) - 1000) < 0.01, ac().amount);
  r.close();
  // página del fondo de emergencia: dice a qué cuenta está vinculado y deja desvincular
  var lsNow = { ft_checking_balance: [{ id: 'c1', name: 'Mi checking', amount: 650, hogar: false }], ft_emerg_account_id: '"c1"', ft_data: { transactions: [], emergency: 350 } };
  var r2 = await lib.load('/emergencia.html', { ls: lsNow }); var w2 = r2.w, d2 = r2.d;
  t.check('la página de Emergencia dice "Vinculado a Mi checking"', /Vinculado a Mi checking/.test(d2.body.textContent), d2.body.textContent.slice(0, 200));
  lib.click(w2, d2.querySelector('[data-unlink]')); await lib.sleep(300); lib.confirmTop(w2, d2); await lib.sleep(400);
  t.check('desvincular desde la página del fondo libera el saldo', w2.FT.checking()[0].amount === 1000 && w2.FT.emergencyAccountId() === null, w2.FT.checking()[0].amount);
  t.check('se lee también un vínculo guardado con el formato viejo (sin comillas)', (function () { w2.localStorage.setItem('ft_emerg_account_id', 'c1'); return w2.FT.emergencyAccountId() === 'c1'; })());
  r2.close();
  // eliminar una cuenta con fondos vinculados: los fondos quedan intactos y sin referencia huérfana
  var lsDel = { ft_checking_balance: [{ id: 'c9', name: 'Vieja', amount: 0, hogar: false }], ft_savings_funds: [{ id: 'fund_general', name: 'General', emoji: '💵', actual: 200, accountId: 'c9', hist: [] }], ft_emerg_account_id: '"c9"', ft_data: { transactions: [], emergency: 350 },
    ft_recurring: [{ id: 'r1', kind: 'ahorro', amount: 10, freq: 'monthly', nextDate: '2099-01-01', checkingAccountId: 'c9' }] };
  var r3 = await lib.load('/midinero.html', { ls: lsDel }); var w3 = r3.w, d3 = r3.d;
  lib.click(w3, d3.querySelector('[data-manage]')); await lib.sleep(300);
  lib.click(w3, d3.querySelector('[data-edit="c9"],[data-menu="c9"],[data-acct-menu="c9"]')); await lib.sleep(300);
  lib.click(w3, Array.prototype.slice.call(d3.querySelectorAll('[data-act="del"]')).pop()); await lib.sleep(300);
  t.check('el aviso de eliminar menciona que los fondos conservan su dinero', /se quedan con su dinero/.test(d3.body.textContent));
  lib.confirmTop(w3, d3); await lib.sleep(400);
  var f3 = w3.FT.savingsFunds()[0];
  t.check('la cuenta se elimina', !w3.FT.checking().some(function (a) { return a.id === 'c9'; }));
  t.check('los fondos quedan intactos y sin vínculo', f3.actual === 200 && f3.accountId == null && w3.FT.emergencyBalance() === 350 && w3.FT.emergencyAccountId() === null, JSON.stringify(f3));
  t.check('los recurrentes ya no apuntan a la cuenta eliminada', w3.FT.recurring()[0].checkingAccountId == null);
  t.check('sin errores', r.errors.concat(r2.errors, r3.errors).length === 0, r.errors.concat(r2.errors, r3.errors).join(' | '));
  r3.close();
};
