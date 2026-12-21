/* Servicios y Suscripciones: tendencia en barras. */
module.exports = async function (t, lib) {
  var prev = new Date(); prev = new Date(prev.getFullYear(), prev.getMonth() - 1, 15).toISOString().slice(0, 7);
  var hist = {}; hist[prev] = 70;
  var casos = [['/servicios.html', 'ft_servicios', 'ft_servicios_history'], ['/suscripciones.html', 'ft_subs', 'ft_subs_history']];
  for (var i = 0; i < casos.length; i++) {
    var ls = {}; ls[casos[i][1]] = [{ id: 'x1', name: 'Uno', amount: 100, freq: 'monthly', date: lib.addDays(10) }]; ls[casos[i][2]] = hist;
    var r = await lib.load(casos[i][0], { ls: ls });
    var c = r.d.querySelector('[data-trend]');
    t.check(casos[i][0] + ': 6 barras, meses sin datos sin cifra', !!c && c.querySelectorAll('[data-bar]').length === 6 && c.querySelectorAll('[data-bar="1"]').length === 2 && c.querySelectorAll('b').length === 2, c && c.textContent);
    t.check(casos[i][0] + ': compara con el mes pasado', !!c && /Este mes \$30(\.00)? más que el mes pasado/.test(c.textContent), c && c.textContent);
    t.check(casos[i][0] + ': sin errores', r.errors.length === 0, r.errors.join(' | '));
    r.close();
  }
};
