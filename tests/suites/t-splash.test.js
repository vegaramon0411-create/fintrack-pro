/* Pantalla de carga: solo al abrir desde cero, dura lo de la animacion, sigue si la pagina redirige y no vuelve en la sesion. */
module.exports = async function (t, lib) {
  var r = await lib.load('/dashboard.html', {});
  var w = r.w, d = r.d;
  await lib.sleep(200);
  w.FT.showSplash(true);
  t.check('toda la pantalla queda verde', d.documentElement.style.background.indexOf('26, 122, 74') > -1 || /1a7a4a/i.test(d.documentElement.style.background));
  await lib.sleep(600);
  t.check('a los 0.8 s sigue la pantalla de carga (minimo de la animacion)', !!d.getElementById('ft-splash') && !d.getElementById('ft-splash').classList.contains('out'));
  await lib.sleep(2200);
  t.check('a los 3 s ya se quito', !d.getElementById('ft-splash'));
  t.check('al quitarse devuelve el fondo', d.documentElement.style.background === '');
  // pagina siguiente tras redirigir: continua con el trazo ya dibujado y se quita al estar lista
  Object.defineProperty(w.navigator, 'standalone', { value: true, configurable: true });
  w.sessionStorage.setItem('ft_splash_t0', String(Date.now() - 1000));
  w.FT.showSplash();
  t.check('en la pagina siguiente continua', !!d.getElementById('ft-splash'));
  await lib.sleep(2200);
  t.check('y se quita sin pasar del tope', !d.getElementById('ft-splash'));
  w.FT.showSplash();
  t.check('no vuelve a salir en la misma sesion (volver de otra app)', !d.getElementById('ft-splash'));
  // entrar por primera vez (navegador incluido) la muestra; refrescar tambien
  w.sessionStorage.clear();
  w.FT.showSplash();
  t.check('al entrar por primera vez en la sesion sale (tambien en el navegador)', !!d.getElementById('ft-splash'));
  await lib.sleep(3000);
  w.FT.showSplash();
  t.check('al cambiar de pantalla despues no vuelve a salir', !d.getElementById('ft-splash'));
  r.close && r.close();
};
