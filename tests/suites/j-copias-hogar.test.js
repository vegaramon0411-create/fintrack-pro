/* Copias del hogar: guardar al salir, ver/restaurar sin duplicar, aviso cuando la pareja sale, "Borrar todo" las elimina. */
module.exports = async function (t, lib) {
  var today = lib.localISO();
  var txs = [{ id: 1, type: 'gasto', desc: 'Renta', amount: 500, date: today, cat: '🏠 Renta / Hipoteca', hogar: true }, { id: 2, type: 'gasto', desc: 'Mio', amount: 20, date: today, cat: '📦 Otros' }];
  var r = await lib.load('/hogar.html', { hogar: true, ls: { ft_data: { transactions: txs, emergency: 0 }, ft_checking_balance: [{ id: 'h1', name: 'House', amount: 1200, hogar: true }, { id: 'p1', name: 'Mi checking', amount: 300, hogar: false }] } });
  var w = r.w, d = r.d, calls = [];
  w.fetch = function (u) { calls.push(String(u)); return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ success: true }); } }); };
  w.FT.gas = function (a, p) { calls.push(a); return Promise.resolve({ success: true }); };

  var s = w.FT.hogarBackupMake('left');
  t.check('la copia guarda solo lo compartido (cuenta conjunta y movimientos del hogar), no lo personal', s && s.accounts.length === 1 && s.accounts[0].id === 'h1' && s.txs.length === 1 && s.txs[0].id === 1);
  t.check('la copia queda en la lista del telefono', w.FT.hogarBackups().length === 1);

  // salir con copia
  w.leaveHousehold(); await lib.sleep(200);
  var btn = lib.btn(d, /Guardar copia y salir/);
  t.check('salir del hogar ofrece guardar copia', !!btn);
  lib.click(w, btn); await lib.sleep(300);
  t.check('salir con copia: queda desconectado, con 2 copias y se avisa al servidor', !w.FT.hogarConnected() && w.FT.hogarBackups().length === 2 && calls.indexOf('leaveHogar') >= 0, JSON.stringify(calls));
  t.check('tras salir se ve la opcion "Copias del hogar"', /Copias del hogar \(2\)/.test(d.getElementById('root').textContent));

  // restaurar no duplica
  w.FT.set('ft_data', { transactions: [txs[1]], emergency: 0 }); w.FT.set('ft_checking_balance', [{ id: 'p1', name: 'Mi checking', amount: 300, hogar: false }]);
  w.FT.hogarBackupRestore(s.id);
  var n1 = w.FT.data().transactions.length, a1 = w.FT.checking().length;
  w.FT.hogarBackupRestore(s.id);
  t.check('restaurar devuelve la cuenta conjunta y el gasto del hogar', n1 === 2 && a1 === 2 && w.FT.checking().some(function (a) { return a.id === 'h1' && a.amount === 1200; }));
  t.check('restaurar dos veces no duplica nada', w.FT.data().transactions.length === 2 && w.FT.checking().length === 2);

  // la pantalla de copias
  w.FT.openHogarBackups(); await lib.sleep(200);
  t.check('la pantalla de copias lista las copias con Restaurar / Descargar / Borrar', d.querySelectorAll('[data-hb]').length === 2 && d.querySelectorAll('[data-hb-act="restore"]').length === 2);
  // botones reales (antes Restaurar y Borrar no hacian nada)
  w.FT.set('ft_data', { transactions: [txs[1]], emergency: 0 });
  lib.click(w, d.querySelector('[data-hb-act="restore"]')); await lib.sleep(400);
  lib.click(w, lib.btn(d, /^Restaurar$/)); await lib.sleep(400);
  t.check('el boton Restaurar de la pantalla si restaura', w.FT.data().transactions.some(function (x) { return x.id === 1; }));
  w.FT.openHogarBackups(); await lib.sleep(200);
  var nb = w.FT.hogarBackups().length;
  lib.click(w, d.querySelector('[data-hb-act="del"]')); await lib.sleep(400);
  lib.click(w, lib.btn(d, /^Borrar$/)); await lib.sleep(400);
  t.check('el boton Borrar de la pantalla si borra la copia', w.FT.hogarBackups().length === nb - 1);

  // aviso de que la pareja salio
  w.FT.saveHogar({ connected: true, partnerName: 'Sofi', partnerEmail: 'sofi@test.com', mode: '5050' });
  w.FT.checkPartner = function () { return Promise.resolve({ closed: true, connected: false }); };
  w.sessionStorage.removeItem('ft_hc_ts'); w.FT._hcBusy = false;
  var before = w.FT.hogarBackups().length;
  w.FT.hogarClosedCheck(); await lib.sleep(300);
  var guardar = lib.btn(d, /Guardar copia/);
  t.check('si la pareja salio, lo primero que ves es el aviso con opcion de guardar copia', !!guardar && /El hogar se cerr/.test(d.body.textContent));
  lib.click(w, guardar); await lib.sleep(300);
  t.check('al guardar la copia se cierra el hogar de este lado y se agrega la copia', !w.FT.hogarConnected() && w.FT.hogarBackups().length === before + 1 && calls.indexOf('ackClosed') >= 0);

  // si el servidor no dice closed, no pasa nada
  w.FT.saveHogar({ connected: true, partnerName: 'Sofi', partnerEmail: 'sofi@test.com', mode: '5050' });
  w.FT.checkPartner = function () { return Promise.resolve({ connected: true, partnerEmail: 'sofi@test.com' }); };
  w.sessionStorage.removeItem('ft_hc_ts');
  w.FT.hogarClosedCheck(); await lib.sleep(300);
  t.check('con el hogar vivo no sale ningun aviso', w.FT.hogarConnected() && !lib.btn(d, /Continuar sin copia/));

  // Borrar todo elimina las copias
  w.FT.clearAllData && w.FT.clearAllData();
  t.check('"Borrar todo" tambien borra las copias del hogar', w.FT.hogarBackups().length === 0);
  t.check('sin errores en copias del hogar', r.errors.length === 0, r.errors.join(' | '));
  r.close();
};
