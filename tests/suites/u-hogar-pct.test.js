/* El % del hogar lo aceptan los dos + la pantalla simple de Hogar. */
module.exports = async function (t, lib) {
  var ack = function (id, status) { return { name: 'Sofi', data: { hogarAck: [{ id: id, status: status }] } }; };
  var r = await lib.load('/hogar.html', { hogar: true, user: { needsPct: 50, wantsPct: 30 } });
  var w = r.w, FT = w.FT, d = r.d;
  await lib.sleep(300);
  var root = function () { return d.getElementById('root').textContent; };
  t.check('pantalla simple: dos listas y ajustes', /Dinero del hogar/.test(root()) && /Pagos del hogar/.test(root()) && !!d.getElementById('hgAjustes') && !d.querySelector('[data-tabbtn]'), root().slice(0, 300));

  // yo propongo
  t.check('proponer no cambia el % todavia', FT.requestHogarPct(60, 10) === 'sent' && FT.hogarPayPct() === 50);
  var out = FT.hogarPctOut(), e = FT.hogarEditsOut().pop();
  t.check('se manda solo porcentajes', e.op === 'pct' && e.pay === 60 && e.save === 10 && Object.keys(e).sort().join() === 'at,by,id,op,pay,save', JSON.stringify(e));
  w.render(); t.check('se ve que espera respuesta', !!d.getElementById('pctOut'));
  t.check('el cambio de % no sale como reparto enviado', FT.sentHogarEdits().length === 0);
  FT.partnerProfile = function () { return ack(out.id, 'pending'); };
  t.check('pendiente: no aplica', FT.settleHogarPct() === '' && FT.hogarPayPct() === 50);
  FT.partnerProfile = function () { return ack(out.id, 'ok'); };
  t.check('aceptado: se aplica y se recalcula mi presupuesto', FT.settleHogarPct() === 'ok' && FT.hogarPayPct() === 60 && !FT.hogarPctOut() && FT.user().needs === Math.round(FT.user().income * 0.3 * 0.5), FT.user().needs);
  FT.requestHogarPct(40, 10); out = FT.hogarPctOut();
  FT.partnerProfile = function () { return ack(out.id, 'rejected'); };
  t.check('rechazado: sigue el anterior', FT.settleHogarPct() === 'rejected' && FT.hogarPayPct() === 60);

  // me proponen
  var at = new Date().toISOString();
  FT.processIncomingEdits([{ id: 'pc_a', op: 'pct', pay: 45, save: 5, by: '<b>Sofi</b>', at: at }]);
  t.check('llega como propuesta, sin aplicar', FT.hogarPayPct() === 60 && FT.hogarPctIn().pay === 45 && FT.hogarAckOut().pop().status === 'pending');
  w.render(); var card = d.getElementById('pctIn');
  t.check('tarjeta con aceptar y rechazar, nombre escapado', !!card && !!card.querySelector('[data-pct-ok]') && !!card.querySelector('[data-pct-no]') && !card.querySelector('h3 b'));
  t.check('avisa en la campana como accion', FT.getNotifications().some(function (n) { return !n.info && /propone 50%/.test(n.text); }));
  lib.click(w, card.querySelector('[data-pct-ok]')); await lib.sleep(200);
  t.check('al aceptar se aplica y responde ok', FT.hogarPayPct() === 45 && FT.hogarSavePct() === 5 && FT.hogarAckOut().pop().status === 'ok' && !FT.hogarPctIn());
  FT.processIncomingEdits([{ id: 'px_a', op: 'pctcancel', cancels: 'pc_a', at: at }]);
  t.check('si cancelo cuando ya habia aceptado, vuelve al anterior', FT.hogarPayPct() === 60);
  FT.processIncomingEdits([{ id: 'pc_b', op: 'pct', pay: 99, save: 5, at: at }]);
  t.check('un % invalido no entra', !FT.hogarPctIn());

  // los dos a la vez
  FT.requestHogarPct(55, 10);
  FT.processIncomingEdits([{ id: 'pc_old', op: 'pct', pay: 30, save: 10, at: '2026-02-01T00:00:00.000Z' }]);
  t.check('a la vez: la vieja se rechaza', !FT.hogarPctIn() && !!FT.hogarPctOut() && FT.hogarAckOut().pop().status === 'rejected');
  FT.processIncomingEdits([{ id: 'pc_new', op: 'pct', pay: 30, save: 10, at: '2099-01-01T00:00:00.000Z' }]);
  t.check('a la vez: la nueva gana y cancela la mia', !!FT.hogarPctIn() && !FT.hogarPctOut() && FT.hogarEditsOut().pop().op === 'pctcancel');

  // hallazgos de la revision
  FT.set('ft_hogar_pct_in', null); FT.requestHogarPct(70, 10); var pend = FT.hogarPctOut();
  FT.requestHogarPct(FT.hogarPayPct(), FT.hogarSavePct());
  t.check('guardar lo mismo no cancela mi propuesta', !!FT.hogarPctOut() && FT.hogarPctOut().id === pend.id);
  FT.cancelHogarPct();
  FT.partnerProfile = function () { return { name: 'Sofi', data: { hogarPct: { pay: 40, save: 10 } } }; };
  w.render();
  t.check('si los telefonos difieren se avisa', !!d.getElementById('pctDiff'));
  lib.click(w, d.querySelector('#pctDiff button')); await lib.sleep(100);
  t.check('y puedo proponer el mio', !!FT.hogarPctOut() && FT.hogarPctOut().pay === FT.hogarPayPct());
  FT.cancelHogarPct();
  FT.processIncomingEdits([{ id: 'pc_viejo', op: 'pct', pay: 70, save: 10, at: '2025-01-01T00:00:00.000Z' }]);
  t.check('una propuesta de antes de conectarse no entra', !FT.hogarPctIn());

  w.openHogarAjustes(); await lib.sleep(200);
  var sh = d.querySelectorAll('.ft-sheet-body'); sh = sh[sh.length - 1].textContent;
  t.check('ajustes trae reparto, guia y salir', /Reparto y %/.test(sh) && /Cómo funciona/.test(sh) && /Salir del hogar/.test(sh), sh);
  t.check('sin errores de la pagina', r.errors.length === 0, r.errors.join(' | '));
  FT.hogarLocalLeave();
  t.check('al salir no quedan propuestas', !FT.get('ft_hogar_pct_in', null) && !FT.get('ft_hogar_pct_out', null) && FT.hogarEditsOut().length === 0);
  r.close();
};
