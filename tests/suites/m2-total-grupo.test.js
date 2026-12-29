/* Captura de saldos: el total de un grupo ("Banking 4 = $15,021.99") no se cuenta como una cuenta mas. */
module.exports = async function (t, lib) {
  var r = await lib.load('/perfil.html', {});
  var FT = r.w.FT;
  await lib.sleep(300);
  function R(n, a, tp) { return { t: tp || 'cuenta', n: n, a: a }; }
  // el caso real de Ramon: Banking = suma de las 4 cuentas de abajo (con Checking mal leido como 0.22 en vez de 20.22)
  var rows = [R('Banking', 15021.99), R('Checking', 0.22), R('Savings', 5028.79, 'ahorro'), R('Joint Checking', 233.85), R('Joint Savings', 9739.13, 'ahorro'), R('Invest', 2879, 'inversion')];
  var out = FT._bcDropTotals(rows);
  t.check('quita el total del grupo', out.length === 5 && !out.some(function (x) { return x.n === 'Banking'; }), JSON.stringify(out.map(function (x) { return x.n; })));
  t.check('avisa cual quito', out.dropped.length === 1 && out.dropped[0].n === 'Banking');
  t.check('deja la inversion y las 4 cuentas', ['Checking', 'Savings', 'Joint Checking', 'Joint Savings', 'Invest'].every(function (n) { return out.some(function (x) { return x.n === n; }); }));
  // exacto (20.22)
  var out2 = FT._bcDropTotals([R('Banking', 15022.00), R('Checking', 20.22), R('Savings', 5028.79, 'ahorro'), R('Joint Checking', 233.85), R('Joint Savings', 9739.13, 'ahorro')]);
  t.check('tambien con la suma exacta', out2.length === 4 && out2.dropped.length === 1);
  // dos cuentas redondas legitimas no se confunden
  var out3 = FT._bcDropTotals([R('Nomina', 100), R('Ahorro A', 50, 'ahorro'), R('Ahorro B', 50, 'ahorro')]);
  t.check('100 = 50 + 50 redondo NO se toca', out3.length === 3 && out3.dropped.length === 0);
  // cuentas normales sin total
  var out4 = FT._bcDropTotals([R('Cheques', 1234.56), R('Ahorro', 800.1, 'ahorro'), R('Tarjeta', 300, 'tarjeta')]);
  t.check('cuentas normales intactas', out4.length === 3 && out4.dropped.length === 0);
  // las tarjetas no cuentan para la suma
  var out5 = FT._bcDropTotals([R('Cheques', 1000.5), R('Tarjeta A', 400, 'tarjeta'), R('Tarjeta B', 600.5, 'tarjeta')]);
  t.check('tarjetas no forman un total', out5.length === 3);
  // por la via completa de la mezcla
  var m = FT._bcMerge([[{ t: 'cuenta', n: 'Banking', a: 15022, g: 'banking' }, { t: 'cuenta', n: 'A', a: 20.22, g: 'a' }, { t: 'ahorro', n: 'B', a: 5028.79, g: 'b' }, { t: 'cuenta', n: 'C', a: 233.85, g: 'c' }, { t: 'ahorro', n: 'D', a: 9739.13, g: 'd' }]]);
  t.check('_bcMerge tambien lo quita', m.length === 4 && m.dropped && m.dropped.length === 1);
  r.close && r.close();
};
