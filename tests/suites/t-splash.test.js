/* La pantalla de carga se queda ~3 s y sigue si la pagina redirige a mitad. */
module.exports = async function (t, lib) {
  var r = await lib.load('/dashboard.html', {});
  var w = r.w, d = r.d;
  await lib.sleep(200);
  w.FT.showSplash(true);
  await lib.sleep(2000);
  t.check('a los 2 s sigue la pantalla de carga', !!d.getElementById('ft-splash'));
  await lib.sleep(1400);
  t.check('a los 3.4 s ya se quito', !d.getElementById('ft-splash'));
  // continuacion tras redirigir: queda el tiempo restante
  Object.defineProperty(w.navigator, 'standalone', { value: true, configurable: true });
  w.sessionStorage.setItem('ft_splash_until', String(Date.now() + 700));
  w.FT.showSplash();
  t.check('en la pagina siguiente continua', !!d.getElementById('ft-splash'));
  await lib.sleep(1500);
  t.check('y se quita al terminar el tiempo restante', !d.getElementById('ft-splash'));
  w.FT.showSplash();
  t.check('no vuelve a salir en la misma sesion', !d.getElementById('ft-splash'));
  r.close && r.close();
};
