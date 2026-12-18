/* Mi dinero con todo adentro (bloque 2): un solo total por proposito, sin contar nada dos veces. */
module.exports = async function (t, lib) {
  var user = { name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD' };
  var accts = [{ id: 'c1', name: 'Checking', amount: 1000, hogar: false }, { id: 'c2', name: 'Carro', amount: 200, hogar: false }, { id: 'j1', name: 'Casa', amount: 900, hogar: true }];
  var funds = [{ id: 'fund_general', name: 'General', emoji: '💵', actual: 65, hist: [], accountId: 'c1' }, { id: 'f2', name: 'Vacaciones', emoji: '🌴', actual: 400, hist: [], accountId: 'c2' }, { id: 'f3', name: 'Boda', emoji: '💍', actual: 300, hist: [] }];
  var ls = { ft_user: user, ft_checking_balance: accts, ft_savings_funds: funds, ft_data: { transactions: [], emergency: 500 }, ft_emerg_account_id: 'c1',
    ft_investments: [{ id: 'i1', ticker: 'VOO', shares: 3, avgPrice: 100, curPrice: 110 }], ft_debts: [{ id: 'd1', type: 'card', balance: 850 }],
    ft_goals: [{ id: 'g1', name: 'Viaje', saved: 50, icon: '✈️', accountId: 'c2' }, { id: 'g2', name: 'Carro nuevo', saved: 25, icon: '🚗' }] };
  var r = await lib.load('/midinero.html', { ls: ls });
  var FT = r.w.FT, d = r.d;
  await lib.sleep(300);
  var M = FT.myMoney();
  var by = {}; M.groups.forEach(function (g) { by[g.k] = g.total; });
  t.check('Disponible = solo lo libre de las cuentas personales (sin la conjunta)', by.disp === 1200, by.disp);
  t.check('Ahorro = todos los fondos y metas, esten o no dentro de una cuenta', by.ahorro === 65 + 400 + 300 + 50 + 25, by.ahorro);
  t.check('Emergencia aparte', by.emerg === 500, by.emerg);
  t.check('Inversiones usan precio actual', by.inv === 330, by.inv);
  // nada doble: total = lo que hay en las cuentas (libre + apartado) + lo que no esta dentro de ninguna cuenta + inversiones
  var enCuentas = accts.filter(function (a) { return !a.hogar; }).reduce(function (s, a) { return s + FT.accountTotal(a); }, 0);
  var fuera = 300 + 25; // fondo Boda y meta Carro nuevo sin cuenta
  t.check('el total NO suma dos veces lo apartado dentro de una cuenta', Math.abs(M.total - (enCuentas + fuera + 330)) < 0.005, M.total + ' vs ' + (enCuentas + fuera + 330));
  t.check('el total es la suma de los grupos', M.total === 1200 + 840 + 500 + 330, M.total);
  t.check('lo que debes va aparte y no resta del total', M.debt === 850 && M.total === 2870, M.debt + '/' + M.total);
  t.check('la cuenta conjunta queda fuera del total y se informa', M.joint === 900 && M.jointCount === 1);
  var pg = d.querySelector('.ft-page').textContent;
  t.check('la pantalla muestra el total y "Debo"', /Tengo en total/.test(pg) && /\$2,870\.00/.test(pg) && /Debo/.test(pg), pg.slice(0, 200));
  t.check('muestra Programados y Reparto', /Programados/.test(pg) && /Reparto de mi cheque/.test(pg));
  t.check('muestra cuentas conjuntas fuera del total', /Cuentas conjuntas/.test(pg));
  var grp = d.querySelector('[data-grp="ahorro"]'); grp.click(); await lib.sleep(100);
  t.check('al tocar un grupo se despliega', !!d.querySelector('.md-g.open') && /Vacaciones/.test(d.querySelector('.ft-page').textContent) && /dentro de Carro/.test(d.querySelector('.ft-page').textContent));
  r.close && r.close();

  // sin nada: total 0 y sin error
  var r2 = await lib.load('/midinero.html', { ls: { ft_user: user } });
  t.check('vacio: total $0 y no se rompe', /\$0\.00/.test(r2.d.querySelector('.ft-page').textContent));
  r2.close && r2.close();

  // el Inicio ya no trae la fila de Emergencia y su Patrimonio usa el mismo total
  var r3 = await lib.load('/dashboard.html', { ls: ls });
  await lib.sleep(300);
  t.check('Inicio ya no muestra la fila "Mi emergencia"', !/Mi emergencia/.test(r3.d.querySelector('.ft-page').textContent));
  r3.close && r3.close();
};
