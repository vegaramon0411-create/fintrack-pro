/* Paso visual: iconos propios (emoji 3D) en el menu Mas y en la hoja del +; estilos de profundidad presentes; textos y destinos intactos. */
module.exports = async function (t, lib) {
  var r = await lib.load('/dashboard.html', {});
  var w = r.w, d = r.d;
  t.check('los estilos de profundidad estan inyectados', (d.getElementById('ft-ds') || {}).textContent.indexOf('backdrop-filter:blur(30px)') > 0);
  w.FT.openMore(); await lib.sleep(60);
  var items = d.querySelectorAll('.ft-more-item');
  var hrefs = Array.prototype.map.call(items, function (a) { return a.getAttribute('href'); });
  t.check('el menu Mas conserva sus destinos (incluido el chat)', hrefs.indexOf('scanner.html#chat') >= 0 && hrefs.indexOf('config.html') >= 0 && hrefs.indexOf('hogar.html') >= 0);
  var sinIcono = Array.prototype.filter.call(items, function (a) { return !a.querySelector('.ic .ft-em'); }).map(function (a) { return a.getAttribute('href'); });
  t.check('cada elemento del menu Mas usa su icono (emoji propio)', sinIcono.length === 0, sinIcono.join(','));
  t.check('los nombres del menu siguen igual', Array.prototype.every.call(items, function (a) { return a.lastElementChild.textContent.length > 2; }));
  t.check('sin errores en el paso visual', r.errors.length === 0, r.errors.join(' | '));
  t.check('FT.lineIcon devuelve vacio si no hay icono (queda el emoji)', w.FT.lineIcon('no-existe') === '' && w.FT.lineIcon('t:gasto').indexOf('<svg') === 0);
  w.FT.closeTop(); w.FT.openPicker({}); await lib.sleep(60);
  var pb = d.querySelectorAll('[data-picker] [data-i]');
  t.check('la hoja del + usa icono propio en cada opcion', pb.length >= 6 && Array.prototype.every.call(pb, function (b) { return !!b.querySelector('.ft-em'); }), String(pb.length));
  r.close();
};
