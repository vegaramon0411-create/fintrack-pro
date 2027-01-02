/* Boton "Agregar a la pantalla de inicio": solo en celulares/tablets y solo si la app no esta instalada. */
module.exports = async function (t, lib) {
  var r = await lib.load('/config.html', {}); var w = r.w, d = r.d;
  function ua(s, extra) { Object.defineProperty(w.navigator, 'userAgent', { value: s, configurable: true }); if (extra) Object.keys(extra).forEach(function (k) { Object.defineProperty(w.navigator, k, { value: extra[k], configurable: true }); }); }
  var desk = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120', iph = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1', andr = 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile';
  ua(desk); t.check('en computadora no se ofrece', w.FT.canInstall() === false);
  ua(iph); t.check('en iPhone se ofrece', w.FT.canInstall() === true);
  ua(andr); t.check('en Android se ofrece', w.FT.canInstall() === true);
  ua(iph, { standalone: true }); t.check('si ya esta instalada no se ofrece', w.FT.canInstall() === false);
  ua(iph, { standalone: false }); w.render(); await lib.sleep(100);
  t.check('Configuracion muestra la fila en el iPhone', /Agregar a la pantalla de inicio/.test(d.body.textContent));
  w.FT.openInstall(); await lib.sleep(200);
  t.check('en iPhone explica Compartir > Añadir a pantalla de inicio', /Compartir/.test(d.body.textContent) && /pantalla de inicio/.test(d.body.textContent));
  w.FT.closeTop();
  var called = 0; w.FT._installEvt = { prompt: function () { called++; } }; w.FT.openInstall();
  t.check('con el aviso nativo (Android/Chrome) lo lanza directo', called === 1);
  ua(desk); w.render(); await lib.sleep(100);
  t.check('en computadora la fila no aparece', !/Agregar a la pantalla de inicio/.test(d.getElementById('root').textContent), w.FT.canInstall() + ' ' + w.navigator.userAgent);
  // Consejo antes de entrar (login.html): solo celulares, se puede saltar y no vuelve
  // Barra de abajo mas pegada al borde solo con la app instalada
  var css = [].slice.call(d.querySelectorAll('style')).map(function (x) { return x.textContent; }).join('');
  t.check('instalada: la barra y el boton de chat bajan (solo con la app instalada)', /display-mode:standalone\)\{\.ft-nav\{bottom:calc\(6px/.test(css) && /html\.ft-standalone \.ft-nav\{bottom:calc\(6px/.test(css) && /\.ft-nav\{position:fixed;[^}]*bottom:calc\(14px \+ env/.test(css));

  var r2 = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } }); var w2 = r2.w, d2 = r2.d;
  function ua2(s) { Object.defineProperty(w2.navigator, 'userAgent', { value: s, configurable: true }); }
  var tip = d2.getElementById('installTip');
  ua2(desk); w2.installTipInit(); t.check('login: en computadora no sale el consejo', tip.style.display === 'none');
  ua2(iph); w2.installTipInit(); t.check('login: en iPhone sale el consejo', tip.style.display === 'block');
  d2.getElementById('installSkip').click();
  t.check('login: Saltar lo oculta', tip.style.display === 'none');
  w2.installTipInit(); t.check('login: despues de saltar no vuelve', tip.style.display === 'none');
  r2.close();

  t.check('sin errores', r.errors.length === 0, r.errors.join(' | '));
  r.close();
};
