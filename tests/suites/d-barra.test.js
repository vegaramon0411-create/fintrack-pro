/* Bloque D: barra inferior flotante de 5 espacios (Inicio, Mi dinero, +, Historial, Más) con el + al centro.
   Análisis y Hogar pasan a Más; Inicio trae un enlace sutil "Ver análisis". */
module.exports = async function (t, lib) {
  var r = await lib.load('/dashboard.html', { hogar: true });
  var w = r.w, d = r.d;
  var kids = Array.prototype.slice.call(d.querySelector('nav.ft-nav').children);
  var names = kids.map(function (k) { return k.getAttribute('data-k') || k.getAttribute('data-act'); });
  t.check('la barra tiene 5 espacios con el + al centro', names.join(',') === 'home,money,plus,hist,more', names.join(','));
  t.check('Inicio aparece marcada como activa', d.querySelector('nav.ft-nav [data-k="home"]').classList.contains('on'));
  t.check('cada pestaña lleva icono 3D y texto', kids.filter(function (k) { return k.getAttribute('data-act') !== 'plus'; }).every(function (k) { return k.querySelector('.i .ft-em') && k.querySelector('.l'); }));
  t.check('Inicio trae el enlace sutil Ver análisis', /Ver análisis/.test(d.body.textContent));
  lib.click(w, d.querySelector('nav.ft-nav [data-act="more"]')); await lib.sleep(300);
  var sheet = d.querySelectorAll('.ft-sheet-body'); sheet = sheet[sheet.length - 1].textContent;
  t.check('Más ofrece Hogar y Análisis en "Revisar"', /Revisar/.test(sheet) && /Hogar/.test(sheet) && /Análisis/.test(sheet), sheet.slice(0, 200));
  t.check('Mi dinero ya no se repite en Más', !/Mi dinero/.test(sheet));
  t.check('sin errores en Inicio', r.errors.length === 0, r.errors.join(' | '));
  r.close();
  var r2 = await lib.load('/midinero.html', {});
  t.check('en Mi dinero la pestaña activa es Mi dinero', r2.d.querySelector('nav.ft-nav [data-k="money"]').classList.contains('on'));
  r2.close();
};
