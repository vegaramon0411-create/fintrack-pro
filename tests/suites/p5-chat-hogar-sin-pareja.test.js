/* Chat de captura: con una cuenta conjunta y sin pareja conectada, la tarjeta ofrece Casa/Personal y guarda el gasto como del hogar. */
module.exports = async function (t, lib) {
  var today = lib.localISO();
  var r = await lib.load('/scanner.html', { ls: { ft_checking_balance: [{ id: 'h1', name: 'House', amount: 2000, hogar: true }, { id: 'p1', name: 'Checking', amount: 500, hogar: false }], ft_data: { transactions: [], emergency: 0 } } });
  var w = r.w, d = r.d;
  w.FT.savePlan('premium', 'ramon@test.com');
  t.check('sin pareja conectada pero con cuenta conjunta, el hogar esta activo', !w.FT.hogarConnected() && w.hogOn() === true);
  w.CH.prop = { rows: [{ desc: 'Gasolina', amount: 35.87, date: today, type: 'gasto', cat: 0, hogar: null, skip: false, dup: false, sug: null }], acctId: '' };
  w.chRender();
  t.check('la tarjeta muestra los botones Casa y Personal', d.querySelectorAll('.ch-sc').length === 2);
  w.chScope(0, true); w.chAcct('h1');
  var before = w.FT.checking()[0].amount;
  await w.chSave(); await lib.sleep(300);
  var tx = w.FT.data().transactions.filter(function (x) { return x.desc === 'Gasolina'; })[0];
  t.check('guarda el gasto como del hogar, pagado desde la conjunta', tx && tx.hogar === true && tx.checkingAccountId === 'h1' && Math.abs(w.FT.checking()[0].amount - (before - 35.87)) < 0.005, JSON.stringify(tx));
  t.check('sin errores', r.errors.length === 0, r.errors.join(' | '));
  r.close();
  // sin cuenta conjunta ni pareja: no aparece (no cambia lo de siempre)
  r = await lib.load('/scanner.html', { ls: { ft_checking_balance: [{ id: 'p1', name: 'Checking', amount: 500, hogar: false }] } });
  r.w.CH.prop = { rows: [{ desc: 'Cafe', amount: 5, date: today, type: 'gasto', cat: 0, hogar: false, skip: false, dup: false, sug: null }], acctId: '' }; r.w.chRender();
  t.check('sin hogar no salen los botones Casa/Personal', r.d.querySelectorAll('.ch-sc').length === 0);
  r.close();
};
