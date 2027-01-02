/* Asesor de compras: la app calcula cifras y veredicto; la IA solo explica. Reglas de "Mi asistente", reporte, chat con origen del dinero. */
module.exports = async function (t, lib) {
  var ls = { ft_checking_balance: [{ id: 'c1', name: 'Checking', amount: 3000, hogar: false }, { id: 's1', name: 'Savings', amount: 6000, hogar: false, kind: 'savings' }, { id: 'h1', name: 'House', amount: 2000, hogar: true }],
    ft_data: { transactions: [], emergency: 5000 } };
  var r = await lib.load('/scanner.html', { ls: ls });
  var w = r.w, d = r.d, FT = w.FT;
  FT.savePlan('premium', 'ramon@test.com');
  var u = FT.user(); u.income = 4000; u.payFreq = 'weekly'; u.payDay = 'thursday'; FT.saveUser(u);
  FT.addEntry({ type: 'ingreso', desc: 'Cheque', amount: 2000, date: lib.localISO(), incomeKind: 'cheque' });

  var src = FT.purchaseSources();
  t.check('origenes: cuentas, emergencia y a meses', src.some(function (x) { return x.key === 'c1' && x.bal === 3000; }) && src.some(function (x) { return x.type === 'emerg' && x.bal === 5000; }) && src.some(function (x) { return x.type === 'months'; }), JSON.stringify(src.map(function (x) { return x.key; })));

  var c = FT.purchaseCalc({ desc: 'Audifonos', amount: 100, key: 'c1' });
  t.check('compra chica de la cuenta: SI', c && c.verdict === 'si' && c.balAfter === 2900, c && c.verdict + ' ' + JSON.stringify(c.reasons));
  c = FT.purchaseCalc({ desc: 'TV', amount: 9000, key: 'c1' });
  t.check('no alcanza: MEJOR NO', c.verdict === 'no' && c.reasons.some(function (x) { return /No alcanza/.test(x.text); }));
  c = FT.purchaseCalc({ desc: 'Viaje', amount: 500, key: 'emerg:' });
  t.check('emergencia con regla por defecto: MEJOR NO', c.verdict === 'no' && /emergencia/i.test(c.reasons[0].text));
  var ru = FT.aiRules(); ru.noEmerg = false; FT.saveAiRules(ru);
  c = FT.purchaseCalc({ desc: 'Viaje', amount: 500, key: 'emerg:' });
  t.check('emergencia sin la regla: SI CON AJUSTE', c.verdict === 'ajuste', c.verdict);
  ru = FT.aiRules(); ru.noEmerg = true; ru.waitOn = true; ru.waitOver = 300; ru.waitDays = 30; FT.saveAiRules(ru);
  c = FT.purchaseCalc({ desc: 'Bici', amount: 400, key: 'c1' });
  t.check('regla de esperar 30 dias: SI CON AJUSTE', c.verdict === 'ajuste' && c.reasons.some(function (x) { return /30 d/.test(x.text); }), JSON.stringify(c.reasons));
  c = FT.purchaseCalc({ desc: 'Bici', amount: 100, key: 'c1' });
  t.check('bajo el monto de la regla no aplica', c.verdict === 'si');
  c = FT.purchaseCalc({ desc: 'Laptop', amount: 1200, key: 'months:', months: 6, apr: 0 });
  t.check('a meses sin interes: pago = monto/meses', c.months === 6 && Math.abs(c.plan.monthly - 200) < 0.005 && c.plan.interest === 0 && c.firstOut === 200);
  c = FT.purchaseCalc({ desc: 'Laptop', amount: 1200, key: 'months:', months: 12, apr: 24 });
  t.check('a meses con interes suma interes', c.plan.interest > 100 && c.plan.total > 1200 && c.reasons.some(function (x) { return x.sev === 'info'; }));
  t.check('monto cero no calcula', FT.purchaseCalc({ amount: 0, key: 'c1' }) === null && FT.purchaseCalc({ amount: 5, key: 'nada' }) === null);
  // pagos que salen antes del cheque se reservan
  var soon = new Date(); soon.setDate(soon.getDate() + 1); var soonIso = FT.date(soon, 'ISO');
  FT.saveSubs([{ id: 1, name: 'Renta', amount: 2700, freq: 'monthly', date: soonIso }]);
  var pdays = FT.nextPayday();
  c = FT.purchaseCalc({ desc: 'Bici', amount: 500, key: 'c1' });
  t.check('reserva los pagos antes del cheque y avisa', pdays && pdays >= soon ? (c.reserved === 2700 && c.afterReserved < 0 && c.verdict === 'ajuste') : true, JSON.stringify({ r: c.reserved, a: c.afterReserved, v: c.verdict, pd: String(pdays) }));
  FT.saveSubs([]);

  var ctx = FT.buildFinanceContext();
  t.check('el contexto de la IA trae las cuentas y las reglas del usuario', /Checking \$3,000/.test(ctx) && /REGLAS DEL USUARIO/.test(ctx) && /fondo de emergencia/.test(ctx), (ctx.match(/REGLAS[^\n]*/) || [''])[0]);
  var facts = FT.purchaseFacts(FT.purchaseCalc({ desc: 'Bici', amount: 400, key: 'c1' }));
  t.check('los datos para la IA traen el veredicto de la app', /VEREDICTO DE LA APP/.test(facts) && /400/.test(facts));

  // Mi asistente (pantalla)
  FT.openAiRules(); await lib.sleep(150);
  t.check('Mi asistente muestra las reglas', !!d.getElementById('arEm') && d.getElementById('arWait').checked === true);
  d.getElementById('arGoal').value = 'Viaje a Japon'; d.querySelector('.arC').value = 'No comprar a meses';
  lib.btn(d, /Guardar/).click(); await lib.sleep(150);
  t.check('guarda la meta y las reglas propias', FT.aiRules().goal === 'Viaje a Japon' && FT.aiRules().custom[0] === 'No comprar a meses');

  // Reporte
  FT.purchaseReport(FT.purchaseCalc({ desc: 'Bici', amount: 400, key: 'c1' })); await lib.sleep(100);
  var rep = d.getElementById('ftRep');
  t.check('el reporte se abre con veredicto y alternativas', rep && /Bici/.test(rep.textContent) && /Alternativas/.test(rep.textContent) && /no asesoría/.test(rep.textContent));
  d.getElementById('ftRepX').click(); t.check('el reporte se cierra', !d.getElementById('ftRep'));

  // Chat: la IA detecta la compra -> la app pregunta el origen -> calcula -> IA explica
  w.setTab('chat');
  w.__calls = [];
  w.fetch = function (url, init) {
    var body = JSON.parse(init.body); w.__calls.push(body);
    var isBuy = /ASESOR DE COMPRAS/.test(body.context);
    var out = isBuy ? { success: true, reply: JSON.stringify({ reply: 'Te explico: si puedes, queda en orden.', entries: [] }) }
      : { success: true, reply: JSON.stringify({ reply: 'Va.', entries: [], purchase: { desc: 'Audifonos', amount: 150, months: null, apr: null } }) };
    return Promise.resolve({ ok: true, json: function () { return Promise.resolve(out); } });
  };
  await w.chSend('me puedo comprar unos audifonos de 150?'); await lib.sleep(200);
  t.check('el chat pregunta de donde saldria el dinero con chips reales', /De dónde saldría/.test(d.getElementById('chBuy').textContent) && d.querySelectorAll('.ch-src').length >= 4);
  var chip = [].slice.call(d.querySelectorAll('.ch-src')).filter(function (b) { return /Checking/.test(b.textContent); })[0];
  chip.click(); await lib.sleep(400);
  var card = d.getElementById('chBuy').textContent;
  t.check('sale la tarjeta de veredicto con cifras y el boton del reporte', /SÍ/.test(card) && /Ver reporte/.test(card) && /\$2,850/.test(card), card);
  t.check('la IA recibe las cifras calculadas y explica', w.__calls.length === 2 && /VEREDICTO DE LA APP/.test(w.__calls[1].context) && /Te explico/.test(d.getElementById('chMsgs').textContent));
  t.check('sin errores', r.errors.length === 0, r.errors.join(' | '));
  r.close();
};
