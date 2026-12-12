/* Registro: ingreso con escritura exacta (centavos) y deslizador de 1 en 1; interruptor "De quién es" que no salta al inicio. */
module.exports = async function (t, lib) {
  // ── ingreso en login.html ──
  var r = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w = r.w, d = r.d;
  var ok = d.getElementById('wIncInput') && w.W;
  t.check('el paso de ingreso tiene campo para escribir y deslizador', !!ok && d.getElementById('wIncome').step === '1');
  if (ok) {
    var inp = d.getElementById('wIncInput');
    inp.value = '2954.50'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
    t.check('escribir 2954.50 guarda el ingreso con centavos', w.W.income === 2954.5, String(w.W.income));
    t.check('el deslizador sigue al número escrito sin pisar lo que escribes', d.getElementById('wIncome').value === '2955' && inp.value === '2954.50');
    inp.value = '20000'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
    t.check('arriba del máximo del deslizador también se acepta', w.W.income === 20000 && d.getElementById('wIncome').value === '15000');
    var sl = d.getElementById('wIncome'); sl.value = '3001'; sl.dispatchEvent(new w.Event('input', { bubbles: true }));
    t.check('mover el deslizador de 1 en 1 actualiza el campo', w.W.income === 3001 && inp.value === '3001');
    inp.value = 'abc'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
    t.check('texto inválido no rompe (queda en 0)', w.W.income === 0);
  }
  t.check('sin errores en el ingreso', r.errors.length === 0, r.errors.join(' | '));
  r.close();

  // ── interruptor en onboarding.html ──
  var o = await lib.load('/onboarding.html', { hogar: true, ls: { ft_user_setup: '' } });
  var ow = o.w, od = o.d;
  ow.S.step = 1;
  ow.S.savings = [{ uid: 7001, kind: 'meta', name: 'Boda', amount: '100', target: '', hogar: false }];
  ow.renderStep();
  var sw = od.querySelector('button.sw[data-sown]');
  t.check('"¿De quién es?" es un interruptor (apagado = mío)', !!sw && sw.getAttribute('aria-checked') === 'false' && !od.querySelector('.item .seg'));
  var scrolls = [];
  Object.defineProperty(ow, 'pageYOffset', { configurable: true, get: function () { return 420; } });
  ow.scrollTo = function (x, y) { scrolls.push(y); };
  if (sw) {
    lib.click(ow, sw);
    var sw2 = od.querySelector('button.sw[data-sown]');
    t.check('un toque lo prende: queda del hogar', ow.S.savings[0].hogar === true && sw2.classList.contains('on') && sw2.getAttribute('aria-checked') === 'true');
    t.check('al tocarlo NO salta al inicio (conserva la posición)', scrolls.length > 0 && scrolls[scrolls.length - 1] === 420, JSON.stringify(scrolls));
    lib.click(ow, sw2);
    t.check('otro toque lo apaga', ow.S.savings[0].hogar === false);
  }
  ow.goStep(2);
  t.check('al cambiar de paso sí vuelve arriba', scrolls[scrolls.length - 1] === 0, JSON.stringify(scrolls));
  t.check('sin errores en el interruptor', o.errors.length === 0, o.errors.join(' | '));
  o.close();
};
