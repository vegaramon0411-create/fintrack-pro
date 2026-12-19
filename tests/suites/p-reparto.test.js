/* Reparto de mi cheque: motor visual (registro y hoja), guardado, aviso del primer cheque automatico y su "Deshacer". */
module.exports = async function (t, lib) {
  // El % del hogar ahora lo acepta la pareja: esto simula su "si".
  var aceptar = function (FT) { var o = FT.hogarPctOut(); if (!o) return; FT.partnerProfile = function () { return { data: { hogarAck: [{ id: o.id, status: 'ok' }] } }; }; FT.settleHogarPct(); };
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  var today = lib.localISO(), todayName = DAYS[new Date().getDay()];
  var autoUser = { payAuto: true, payFreq: 'weekly', payDay: todayName, createdAt: new Date().toISOString(), income: 2800, savingsPct: 20, needsPct: 50, wantsPct: 30 };

  // ── el cheque automatico deja UN aviso y se puede deshacer ──
  var r = await lib.load('/dashboard.html', { ls: { ft_user: Object.assign({ name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD' }, autoUser) } });
  var w = r.w, d = r.d, FT = w.FT;
  await lib.sleep(400);
  var n = FT.autoChequeNotice();
  t.check('el primer cheque automatico deja un aviso', !!n && n.n === 1 && n.monto === 700, JSON.stringify(n));
  t.check('el aviso trae lo que se aparto de ahorro', n && n.autoSaved === 140, n && n.autoSaved);
  var pg = d.querySelector('.ft-page').textContent;
  t.check('la tarjeta del primer dia sale en Inicio y reemplaza a "Empieza aqui"', /se anot/i.test(pg) && !/Empieza aqu/.test(pg));
  var row = FT.cheques()[0];
  t.check('el cheque guarda el id de su ahorro automatico (para deshacer)', !!row && !!row.autoSavId);
  var savBefore = FT.savingsBalance();
  t.check('el ahorro automatico entro al ahorro libre', savBefore === 140, savBefore);
  // deshacer
  FT.undoAutoCheque();
  t.check('deshacer quita el cheque', FT.cheques().length === 0);
  t.check('deshacer quita el ingreso y el ahorro automatico', FT.data().transactions.filter(function (x) { return x.type === 'ingreso' || x.type === 'ahorro'; }).length === 0, JSON.stringify(FT.data().transactions.map(function (x) { return x.type; })));
  t.check('deshacer devuelve el ahorro libre a 0', FT.savingsBalance() === 0, FT.savingsBalance());
  t.check('deshacer apaga el registro automatico (si no, volveria a anotarse)', FT.user().payAuto === false);
  t.check('el aviso desaparece', FT.autoChequeNotice() === null);
  t.check('al recargar no vuelve a anotarse solo', FT.catchUpCheques() === 0 && FT.cheques().length === 0);
  r.close && r.close();

  // el aviso es solo el PRIMER cheque; despues solo la campana
  r = await lib.load('/dashboard.html', { ls: { ft_autochq_first: '1', ft_user: Object.assign({ name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD' }, autoUser) } });
  w = r.w; FT = w.FT;
  t.check('un segundo cheque automatico NO abre tarjeta', FT.cheques().length === 1 && FT.autoChequeNotice() === null);
  t.check('el cheque si queda anotado (la campana lo avisa)', FT.getNotifications().some(function (x) { return /Cheque registrado|Paycheck logged/.test(x.text); }));
  r.close && r.close();

  // el aviso caduca a los 7 dias y se puede cerrar
  r = await lib.load('/dashboard.html', { ls: { ft_autochq_notice: { ids: ['x'], n: 1, monto: 100, hogarAmt: 0, personalAmt: 100, autoSaved: 20, at: new Date(Date.now() - 8 * 86400000).toISOString() } } });
  FT = r.w.FT;
  t.check('a los 8 dias el aviso ya no sale', FT.autoChequeNotice() === null);
  FT.set('ft_autochq_notice', { ids: ['x'], n: 1, monto: 100, hogarAmt: 0, personalAmt: 100, autoSaved: 20, at: new Date().toISOString() });
  t.check('un aviso reciente si sale', !!FT.autoChequeNotice());
  FT.dismissAutoNotice();
  t.check('cerrarlo lo quita', FT.autoChequeNotice() === null);
  r.close && r.close();

  // ── la hoja "Reparto" (sin hogar) ──
  r = await lib.load('/dashboard.html', { ls: { ft_user: { name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD', income: 3000, payFreq: 'biweekly', payAuto: false, savingsPct: 20, needsPct: 50, wantsPct: 30 } } });
  w = r.w; d = r.d; FT = w.FT;
  var last = function (sel) { var l = d.querySelectorAll(sel); return l[l.length - 1] || null; };
  FT.openReparto({});
  var box = last('.ft-modal-box');
  t.check('sin hogar no hay barra de hogar', !box.querySelector('[data-r=hp]') && !/Hogar/.test(box.textContent.replace('Reparto', '')));
  t.check('muestra el cheque de ejemplo y el ahorro automatico', /1,500/.test(box.textContent) && /\$300/.test(box.textContent));
  var sl = box.querySelector('[data-r=sp]'); sl.value = '10'; sl.dispatchEvent(new w.Event('input', { bubbles: true }));
  t.check('mover el deslizador cambia el monto al instante', /\$150/.test(box.textContent) && /\$1,350/.test(box.textContent));
  // escribir con teclado, con decimales
  lib.click(w, box.querySelector('[data-ed=sp]'));
  var pin = box.querySelector('input.rp-pin'); t.check('el boton ✎ abre una caja para escribir', !!pin);
  pin.value = '12,5'; pin.dispatchEvent(new w.Event('blur'));
  t.check('acepta decimales con coma', /12\.5%/.test(box.textContent) && /\$188/.test(box.textContent), box.textContent.replace(/\s+/g, ' ').slice(0, 300));
  lib.click(w, box.querySelector('[data-ed=sp]')); pin = box.querySelector('input.rp-pin'); pin.value = 'abc'; pin.dispatchEvent(new w.Event('blur'));
  t.check('un valor invalido se ignora', /12\.5%/.test(box.textContent));
  lib.click(w, box.querySelector('[data-ed=sp]')); pin = box.querySelector('input.rp-pin'); pin.value = '90'; pin.dispatchEvent(new w.Event('blur'));
  t.check('el ahorro no pasa de 50%', /50%/.test(box.textContent) && !/90%/.test(box.textContent));
  lib.click(w, box.querySelector('#rpSwA')); // activa el registro automatico
  lib.click(w, last('.ft-modal-foot [data-save]'));
  var u = FT.user();
  t.check('guarda el ahorro automatico', u.savingsPct === 50, u.savingsPct);
  t.check('reajusta necesidades y gustos en la misma proporcion', u.needsPct + u.wantsPct === 50 && Math.abs(u.needsPct / u.wantsPct - 50 / 30) < 0.1, u.needsPct + '/' + u.wantsPct);
  t.check('guarda el registro automatico', u.payAuto === true);
  // apagar el ahorro automatico
  FT.openReparto({}); box = last('.ft-modal-box');
  lib.click(w, box.querySelector('#rpSwS'));
  t.check('apagar el interruptor deja el ahorro en 0', /\$0/.test(box.textContent) && !box.querySelector('[data-ctl=sp]').offsetParent !== undefined);
  lib.click(w, last('.ft-modal-foot [data-save]'));
  t.check('0% de ahorro se guarda como 0 (no vuelve al 20 por defecto)', FT.user().savingsPct === 0, FT.user().savingsPct);
  r.close && r.close();

  // ── con hogar ──
  r = await lib.load('/dashboard.html', { hogar: true, ls: { ft_user: { name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD', income: 3000, payFreq: 'biweekly', savingsPct: 20, needsPct: 50, wantsPct: 30 } } });
  w = r.w; d = r.d; FT = w.FT;
  last = function (sel) { var l = d.querySelectorAll(sel); return l[l.length - 1] || null; };
  FT.openReparto({}); box = last('.ft-modal-box');
  t.check('con hogar aparece la barra del hogar con el % actual (50+10)', !!box.querySelector('[data-r=hp]') && /60%/.test(box.textContent) && /\$900/.test(box.textContent));
  lib.click(w, box.querySelector('[data-ed=hp]')); pin = box.querySelector('input.rp-pin'); pin.value = '62.5'; pin.dispatchEvent(new w.Event('blur'));
  t.check('el hogar acepta decimales y recalcula', /62\.5%/.test(box.textContent) && /\$938/.test(box.textContent));
  lib.click(w, last('.ft-modal-foot [data-save]'));
  aceptar(FT);
  var hg = FT.hogar();
  t.check('guarda el % del hogar manteniendo la proporcion necesidades/ahorro', Math.abs((hg.payPctHogar + hg.saveHogarPct) - 62.5) < 0.02 && hg.payPctHogar > hg.saveHogarPct, hg.payPctHogar + '+' + hg.saveHogarPct);
  t.check('lo personal baja a 37.5%', Math.abs(FT.personalPct() - 37.5) < 0.02, FT.personalPct());
  var u2 = FT.user();
  t.check('el presupuesto personal se calcula sobre la parte personal', u2.needs === Math.round(3000 * 0.375 * u2.needsPct / 100), u2.needs);
  FT.openReparto({}); box = last('.ft-modal-box');
  lib.click(w, box.querySelector('[data-adv]'));
  t.check('Avanzado muestra necesidades y ahorro del hogar', box.querySelector('#rpAdv').classList.contains('show') && /Del hogar: necesidades/.test(box.textContent));
  r.close && r.close();


  // ── revision independiente: un 0 escrito se respeta en todos lados ──
  r = await lib.load('/dashboard.html', { hogar: true, ls: { ft_hogar: { connected: true, partnerName: 'Sofi', partnerEmail: 'sofi@test.com', mode: '5050', payPctHogar: 50, saveHogarPct: 0 }, ft_user: { name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD', income: 3000, payFreq: 'biweekly', savingsPct: 20, needsPct: 50, wantsPct: 30 } } });
  w = r.w; d = r.d; FT = w.FT;
  last = function (sel) { var l = d.querySelectorAll(sel); return l[l.length - 1] || null; };
  t.check('un ahorro del hogar en 0 se lee como 0 (no como 10)', FT.hogarSavePct() === 0 && FT.hogarTotalPct() === 50 && FT.personalPct() === 50, FT.hogarSavePct() + '/' + FT.hogarTotalPct() + '/' + FT.personalPct());
  FT.openReparto({}); box = last('.ft-modal-box');
  lib.click(w, last('.ft-modal-foot [data-save]'));
  t.check('abrir la hoja y guardar sin tocar NO cambia el 50/0 del hogar', FT.hogar().payPctHogar === 50 && FT.hogar().saveHogarPct === 0, FT.hogar().payPctHogar + '/' + FT.hogar().saveHogarPct);
  FT.openReparto({}); box = last('.ft-modal-box'); lib.click(w, box.querySelector('[data-adv]'));
  lib.click(w, box.querySelector('[data-ed=pay]')); pin = box.querySelector('input.rp-pin'); pin.value = '40'; pin.dispatchEvent(new w.Event('blur'));
  lib.click(w, box.querySelector('[data-ed=save]')); pin = box.querySelector('input.rp-pin'); pin.value = '0'; pin.dispatchEvent(new w.Event('blur'));
  lib.click(w, last('.ft-modal-foot [data-save]'));
  aceptar(FT);
  t.check('escribir 0 en el ahorro del hogar se guarda como 0', FT.hogar().payPctHogar === 40 && FT.hogar().saveHogarPct === 0, FT.hogar().payPctHogar + '/' + FT.hogar().saveHogarPct);
  t.check('un cheque con ese reparto aparta 40% al hogar (no 50%)', Math.abs(FT.hogarTotalPct() - 40) < 0.01);
  FT.openReparto({}); box = last('.ft-modal-box');
  t.check('al reabrir la hoja muestra lo guardado', box.textContent.indexOf('40%') > -1 && box.textContent.indexOf('$600') > -1);
  // un hogar guardado en 99% no se recorta a 95 al guardar
  FT.saveHogar(Object.assign(FT.hogar(), { payPctHogar: 90, saveHogarPct: 9 }));
  FT.openReparto({}); box = last('.ft-modal-box'); lib.click(w, last('.ft-modal-foot [data-save]'));
  t.check('un % alto del hogar no se recorta en silencio al guardar', Math.abs(FT.hogarTotalPct() - 99) < 0.05, FT.hogarTotalPct());
  r.close && r.close();

  // ── Ver reparto no pierde el Deshacer; Borrar todo reinicia el aviso ──
  r = await lib.load('/dashboard.html', { ls: { ft_user: Object.assign({ name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD' }, autoUser) } });
  await lib.sleep(400); w = r.w; FT = w.FT;
  w.autoVer();
  t.check('abrir "Ver reparto" deja el aviso (se puede seguir deshaciendo)', !!FT.autoChequeNotice());
  FT.closeTop();
  FT.set('ft_autochq_notice', Object.assign(FT.get('ft_autochq_notice', {}), { at: new Date(Date.now() - 9 * 86400000).toISOString() }));
  t.check('pasados 7 dias ya no se puede deshacer', FT.undoAutoCheque() === false && FT.cheques().length === 1);
  r.close && r.close();

  // ── registro: el ejemplo visual y lo que se guarda ──
  r = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  w = r.w; d = r.d; FT = w.FT;
  w.W.income = 3000; w.W.freq = 'biweekly'; w.renderPlan();
  var rg = d.getElementById('wReparto');
  t.check('el registro muestra el reparto del cheque con ejemplo', /1,500/.test(rg.textContent) && /Ahorro autom/.test(rg.textContent) && /Anotar mi cheque solo/.test(rg.textContent));
  t.check('en el registro no hay barra de hogar, solo una nota', !rg.querySelector('[data-r=hp]') && /hogar/i.test(rg.textContent));
  var sl2 = rg.querySelector('[data-r=sp]'); sl2.value = '10'; sl2.dispatchEvent(new w.Event('input', { bubbles: true }));
  lib.click(w, rg.querySelector('#rpSwA'));   // apaga el registro automatico
  w.renderPlan();                              // al volver a la pantalla conserva lo que movio
  t.check('al volver a la pantalla conserva lo que movio', /\$150/.test(d.getElementById('wReparto').textContent) && !d.getElementById('wReparto').querySelector('#rpSwA').classList.contains('on'));
  w.doFinishSetup && 0;
  r.close && r.close();
};
