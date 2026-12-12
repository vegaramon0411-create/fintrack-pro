/* Onboarding: la meta de "Meta o apartado" es opcional de verdad (antes Siguiente se bloqueaba sin objetivo). */
module.exports = async function (t, lib) {
  var r = await lib.load('/onboarding.html', { ls: { ft_user_setup: '' } });
  var w = r.w;
  var ok = typeof w.goStep === 'function' && w.S && w.S.savings;
  t.check('la pantalla de onboarding carga con su estado', !!ok);
  if (ok) {
    w.S.step = 1;
    w.S.savings.push({ uid: 9001, kind: 'meta', name: 'Boda', amount: '2822.17', target: '', hogar: false });
    w.goStep(2);
    t.check('con dinero y sin meta, Siguiente avanza (ya no bloquea)', w.S.step === 2, 'step=' + w.S.step);
  }
  t.check('sin errores', r.errors.length === 0, r.errors.join(' | '));
  r.close();
};
