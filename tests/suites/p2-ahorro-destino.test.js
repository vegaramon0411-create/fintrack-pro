/* Ahorro automatico: el usuario elige a donde va (Ahorro libre, Emergencia o un ahorro con nombre). */
module.exports = async function (t, lib) {
  var base = { name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD', income: 2800, savingsPct: 20, needsPct: 50, wantsPct: 30, createdAt: new Date().toISOString() };
  var fundsLS = [{ id: 'fund_general', name: 'General', emoji: '💵', meta: 0, rule: null, hist: [], actual: 0 }, { id: 'f_viaje', name: 'Viaje', emoji: '✈️', meta: 0, rule: null, hist: [], actual: 0 }];

  // por defecto: Ahorro libre (todo sigue igual que antes)
  var r = await lib.load('/dashboard.html', { ls: { ft_user: base, ft_savings_funds: fundsLS } });
  var FT = r.w.FT; await lib.sleep(300);
  var c1 = FT.recordCheque({ monto: 700, tipo: 'nuevo' });
  t.check('sin elegir nada va al Ahorro libre', c1.autoSaved === 140 && FT.savingsFunds()[0].actual === 140 && FT.emergencyBalance() === 0, c1.autoSaved + ' / ' + FT.savingsFunds()[0].actual);
  t.check('el aviso dice a donde fue', c1.autoDestName === 'Ahorro libre', c1.autoDestName);
  r.close && r.close();

  // a Emergencia
  r = await lib.load('/dashboard.html', { ls: { ft_user: Object.assign({}, base, { savingsDest: 'emerg' }), ft_savings_funds: fundsLS } });
  FT = r.w.FT; await lib.sleep(300);
  var c2 = FT.recordCheque({ monto: 700, tipo: 'nuevo' });
  t.check('con "emerg" el ahorro entra al fondo de emergencia', FT.emergencyBalance() === 140 && FT.savingsBalance() === 0, FT.emergencyBalance() + ' / ' + FT.savingsBalance());
  var tx = FT.data().transactions.filter(function (x) { return x.type === 'ahorro'; })[0];
  t.check('la transaccion queda como Emergencia', tx && tx.dest === 'emergencia');
  t.check('el aviso dice Fondo de emergencia', c2.autoDestName === 'Fondo de emergencia', c2.autoDestName);
  FT.deleteTx(c2.chequeId && FT.cheques()[0].autoSavId);
  t.check('borrar ese ahorro devuelve Emergencia a 0', FT.emergencyBalance() === 0, FT.emergencyBalance());
  r.close && r.close();

  // a un ahorro con nombre
  r = await lib.load('/dashboard.html', { ls: { ft_user: Object.assign({}, base, { savingsDest: 'fund:f_viaje' }), ft_savings_funds: fundsLS } });
  FT = r.w.FT; await lib.sleep(300);
  var c3 = FT.recordCheque({ monto: 700, tipo: 'nuevo' });
  var fv = FT.savingsFunds().find(function (f) { return f.id === 'f_viaje'; }), fg = FT.savingsFunds().find(function (f) { return f.id === 'fund_general'; });
  t.check('con un ahorro con nombre entra a ese fondo', fv.actual === 140 && fg.actual === 0, fv.actual + ' / ' + fg.actual);
  t.check('el aviso dice Viaje', c3.autoDestName === 'Viaje');
  FT.deleteTx(FT.cheques()[0].autoSavId);
  t.check('borrarlo lo quita de Viaje', FT.savingsFunds().find(function (f) { return f.id === 'f_viaje'; }).actual === 0);
  r.close && r.close();

  // el fondo elegido ya no existe: cae en Ahorro libre y no se pierde dinero
  r = await lib.load('/dashboard.html', { ls: { ft_user: Object.assign({}, base, { savingsDest: 'fund:ya_no_existe' }), ft_savings_funds: fundsLS } });
  FT = r.w.FT; await lib.sleep(300);
  var c4 = FT.recordCheque({ monto: 700, tipo: 'nuevo' });
  t.check('si el fondo ya no existe cae en Ahorro libre', FT.savingsFunds().find(function (f) { return f.id === 'fund_general'; }).actual === 140 && c4.autoDestName === 'Ahorro libre');
  r.close && r.close();

  // la hoja: boton "Va a", lista y guardado
  r = await lib.load('/perfil.html', { ls: { ft_user: base, ft_savings_funds: fundsLS } });
  FT = r.w.FT; var d = r.d; await lib.sleep(300);
  FT.openReparto({}); await lib.sleep(250);
  var btn = d.getElementById('rpDest');
  t.check('la hoja muestra la linea "Va a" con Ahorro libre', !!btn && /Va a/.test(btn.textContent) && /Ahorro libre/.test(btn.textContent), btn && btn.textContent);
  lib.click(r.w, btn); await lib.sleep(250);
  var opts = d.querySelectorAll('[data-dk]');
  t.check('la lista ofrece Ahorro libre, Emergencia, Viaje, Inversion general y Otra plataforma', opts.length === 5 && /mergencia/i.test(opts[1].textContent) && /Viaje/.test(opts[2].textContent), opts.length);
  lib.click(r.w, opts[1]); await lib.sleep(250);
  t.check('elegir Emergencia cambia la linea', /mergencia/i.test(d.getElementById('rpDest').textContent));
  t.check('la lista se cierra y la hoja sigue abierta', !d.querySelector('[data-dk]') && !!d.getElementById('rpDest'));
  // guardar
  var save = Array.prototype.slice.call(d.querySelectorAll('button')).filter(function (b) { return /^Guardar$/.test(b.textContent.trim()); })[0];
  lib.click(r.w, save); await lib.sleep(250);
  t.check('al guardar queda en el perfil', FT.user().savingsDest === 'emerg', FT.user().savingsDest);
  t.check('sin errores', r.errors.length === 0, r.errors.join(' | '));
  r.close && r.close();
};
