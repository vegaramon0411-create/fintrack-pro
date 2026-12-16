/* Tarjeta "Empieza aqui": solo para quien apenas empieza; se marca sola; se puede cerrar; desaparece al terminar. */
module.exports = async function (t, lib) {
  var r = await lib.load('/dashboard.html', { ls: { ft_data: { transactions: [], emergency: 0 } } });
  var w = r.w, d = r.d;
  var txt = function () { return d.getElementById('dashRoot').textContent; };
  t.check('un usuario nuevo ve la tarjeta "Empieza aqui" con 0 de 3', /Empieza aquí · 0 de 3/.test(txt()), txt().slice(0, 120));
  t.check('tiene las 3 acciones y la opcional', /Registrar mi cheque/.test(txt()) && /Anotar mi primer gasto/.test(txt()) && /Escanear un recibo/.test(txt()) && /Opcional/.test(txt()));
  w.FT.addEntry({ type: 'gasto', desc: 'Taco', amount: 10, date: w.FT.todayISO(), cat: '🍔 Restaurantes' });
  w.render();
  t.check('al anotar un gasto se marca solo (1 de 3)', /Empieza aquí · 1 de 3/.test(txt()) && /✓ Anotar mi primer gasto/.test(txt()), txt().slice(0, 140));
  lib.click(w, Array.prototype.slice.call(d.querySelectorAll('button')).filter(function (b) { return b.getAttribute('aria-label') === 'Cerrar'; })[0]);
  t.check('la X cierra la tarjeta y no vuelve', !/Empieza aquí/.test(txt()) && w.localStorage.getItem('ft_start_dismiss') === '1');
  r.close();
  var many = []; for (var i = 1; i <= 6; i++) many.push({ id: i, type: 'gasto', desc: 'x' + i, amount: 5, date: lib.localISO(), cat: '📦 Otros' });
  var r2 = await lib.load('/dashboard.html', { ls: { ft_data: { transactions: many, emergency: 0 } } });
  t.check('quien ya usa la app (muchos movimientos) no la ve', !/Empieza aquí/.test(r2.d.getElementById('dashRoot').textContent));
  t.check('sin errores en Empieza aqui', r.errors.length === 0 && r2.errors.length === 0, r.errors.concat(r2.errors).join(' | '));
  r2.close();
};
