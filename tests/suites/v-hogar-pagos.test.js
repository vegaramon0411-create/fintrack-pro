/* Pagos de la casa: la pareja propone, el dueño aprueba; aviso del día antes. */
module.exports = async function (t, lib) {
  var mine = { id: 'sv_1', name: 'Renta', amount: 900, freq: 'monthly', date: lib.addDays(1), cat: '💡 Luz', hogar: true, autopay: false, paused: false };
  var theirs = { id: 'sv_2', name: 'AT&T', amount: 80, freq: 'monthly', date: lib.addDays(20), cat: '📶 Internet', hogar: true, autopay: false, paused: false, _fromPartner: true };
  var locked = { id: 'sv_3', name: 'Agua', amount: 40, freq: 'monthly', date: lib.addDays(25), hogar: true, _fromPartner: true, partnerEdit: false };
  var r = await lib.load('/servicios.html', { hogar: true, ls: { ft_servicios: [mine, theirs, locked] } });
  var w = r.w, FT = w.FT, d = r.d;
  var serv = function (id) { return FT.servicios().filter(function (s) { return s.id === id; })[0]; };
  var ack = function (id, status, reason) { return { name: 'Sofi', data: { hogarAck: [{ id: id, status: status, reason: reason }] } }; };
  var sheet = function () { var a = d.querySelectorAll('.ft-sheet-body'); return a[a.length - 1]; };

  t.check('vence mañana sale en la campana', FT.getNotifications().some(function (n) { return n.info && /Mañana vence: Renta/.test(n.text); }));
  serv('sv_1'); var all = FT.servicios(); all[0].remind = false; FT.saveServicios(all);
  t.check('con el aviso apagado no sale', FT.servDueTomorrow().length === 0);

  // yo propongo sobre un pago de mi pareja
  var base = { name: 'AT&T', amount: 80, freq: 'monthly', date: theirs.date, cat: '📶 Internet', autopay: false };
  t.check('guardar sin tocar no propone nada', FT.proposeServEdit(serv('sv_2'), base) === 'same' && !FT.hogarServOut().length);
  t.check('proponer no cambia el pago', FT.proposeServEdit(serv('sv_2'), Object.assign({}, base, { amount: 95 })) === 'sent' && serv('sv_2').amount === 80);
  var e = FT.hogarEditsOut().pop();
  t.check('se manda solo lo que cambió', e.op === 'serv' && Object.keys(e.patch).join() === 'amount' && e.patch.amount === 95, JSON.stringify(e));
  t.check('no sale como reparto enviado', FT.sentHogarEdits().length === 0);
  FT.proposeServEdit(serv('sv_2'), { paused: true });
  t.check('un segundo cambio junta los dos', FT.hogarServOut().length === 1 && FT.hogarServOut()[0].patch.amount === 95 && FT.hogarServOut()[0].patch.paused === true);
  t.check('bloqueado: no se puede proponer', FT.proposeServEdit(serv('sv_3'), { amount: 1 }) === 'locked');
  var id = FT.hogarServOut()[0].id;
  FT.partnerProfile = function () { return ack(id, 'pending'); };
  t.check('pendiente: sigo esperando', FT.settleServEdits([theirs, locked]) === 0 && FT.hogarServOut().length === 1);
  FT.partnerProfile = function () { return ack(id, 'rejected'); };
  FT.settleServEdits([theirs, locked]);
  var n = FT.hogarNotices().pop();
  t.check('rechazado: me avisa', !FT.hogarServOut().length && n.kind === 'servno' && /no aceptó/.test(FT.hogarNoticeText(n, 'Sofi')));

  // la pantalla de un pago de mi pareja
  lib.click(w, d.querySelector('[data-open="sv_2"]')); await lib.sleep(200);
  t.check('pago de mi pareja: sin eliminar', /Editar/.test(d.body.textContent) && !lib.btn(d, /Eliminar/));
  lib.click(w, lib.btn(d, /Editar/)); await lib.sleep(300);
  t.check('su formulario pide aprobación y no trae mis interruptores', !!lib.btn(d, /Enviar para aprobar/) && !d.getElementById('siPEdit'));
  d.getElementById('siAmount').value = '99';
  lib.click(w, lib.btn(d, /Enviar para aprobar/)); await lib.sleep(300);
  t.check('guardar manda propuesta', serv('sv_2').amount === 80 && FT.hogarServOut()[0].patch.amount === 99);
  t.check('la lista marca POR APROBAR', /POR APROBAR/.test(d.getElementById('root').textContent));
  FT.cancelServEdit('sv_2');
  t.check('puedo cancelar', !FT.hogarServOut().length && FT.hogarEditsOut().pop().op === 'servcancel');
  FT.closeTop(); await lib.sleep(200);

  // me proponen a mi
  var at = new Date().toISOString();
  FT.processIncomingEdits([{ id: 'sv_a', op: 'serv', servId: 'sv_1', patch: { amount: 950, date: '2020-01-01', name: '<img src=x>', hogar: false }, by: 'Sofi', at: at }]);
  t.check('llega como propuesta, sin aplicar', serv('sv_1').amount === 900 && FT.hogarServIn().length === 1 && FT.hogarAckOut().pop().status === 'pending');
  await lib.sleep(100);
  var card = d.querySelector('[data-serv-card="sv_a"]');
  t.check('tarjeta con aceptar y rechazar, sin HTML ajeno', !!card && !!card.querySelector('[data-serv-ok]') && !!card.querySelector('[data-serv-no]') && !card.querySelector('img'));
  t.check('avisa en la campana como acción', FT.getNotifications().some(function (x) { return !x.info && /quiere cambiar «Renta»/.test(x.text); }));
  lib.click(w, card.querySelector('[data-serv-ok]')); await lib.sleep(200);
  t.check('al aceptar se aplica', serv('sv_1').amount === 950 && FT.hogarAckOut().pop().status === 'ok' && !FT.hogarServIn().length);
  t.check('fecha vieja ignorada y campos ajenos fuera', serv('sv_1').date === mine.date && serv('sv_1').hogar === true);

  FT.processIncomingEdits([{ id: 'sv_b', op: 'serv', servId: 'sv_1', patch: { amount: 1 }, by: 'Sofi', at: at }]);
  FT.answerServEdit('sv_b', false);
  t.check('al rechazar queda igual', serv('sv_1').amount === 950 && FT.hogarAckOut().pop().status === 'rejected');
  FT.processIncomingEdits([{ id: 'sv_c', op: 'serv', servId: 'sv_1', patch: { amount: 2 }, at: at }, { id: 'sx_c', op: 'servcancel', cancels: 'sv_c', at: at }]);
  t.check('si la cancelan desaparece', !FT.hogarServIn().length);
  all = FT.servicios(); all.filter(function (s) { return s.id === 'sv_1'; })[0].partnerEdit = false; FT.saveServicios(all);
  FT.processIncomingEdits([{ id: 'sv_d', op: 'serv', servId: 'sv_1', patch: { amount: 3 }, at: at }, { id: 'sv_e', op: 'serv', servId: 'sv_2', patch: { amount: 3 }, at: at }]);
  var acks = FT.hogarAckOut().slice(-2);
  t.check('sin permiso o sobre un pago que no es mío: no entra', !FT.hogarServIn().length && acks[0].reason === 'locked' && acks[1].reason === 'gone');

  // interruptores del dueño
  lib.click(w, d.querySelector('[data-open="sv_1"]')); await lib.sleep(200);
  lib.click(w, lib.btn(d, /Editar/)); await lib.sleep(300);
  t.check('el dueño ve los dos interruptores', d.getElementById('siPEdit').checked === false && d.getElementById('siRemind').checked === false);
  d.getElementById('siPEdit').checked = true; d.getElementById('siRemind').checked = true;
  lib.click(w, d.querySelector('[data-save]')); await lib.sleep(300);
  t.check('se guardan', serv('sv_1').partnerEdit === true && serv('sv_1').remind === true);
  // hallazgos de la revision
  FT.set('ft_hogar_serv_out', []); FT.set('ft_hogar_notices', []);
  FT.proposeServEdit(serv('sv_2'), { name: 'AT&T Fibra' });
  t.check('el & se conserva', FT.hogarServOut()[0].patch.name === 'AT&T Fibra' && FT.hogarEditsOut().pop().baseDate === theirs.date);
  var late = FT.hogarServOut()[0].id; FT.cancelServEdit('sv_2');
  FT.partnerProfile = function () { return ack(late, 'ok'); };
  FT.settleServEdits([theirs, locked]);
  t.check('cancelé tarde: me avisa que sí se aplicó', FT.hogarNotices().pop().kind === 'servlate');
  FT.proposeServEdit(serv('sv_2'), { amount: 81 }); var cx = FT.hogarServOut()[0].id; FT.cancelServEdit('sv_2');
  var cid = FT.hogarEditsOut().pop().id;
  FT.partnerProfile = function () { return { name: 'Sofi', data: { hogarAck: [{ id: cx, status: 'pending' }, { id: cid, status: 'ok' }] } }; };
  FT.set('ft_hogar_notices', []); FT.settleServEdits([theirs, locked]);
  t.check('cancelé a tiempo: sin aviso ni restos', !FT.hogarNotices().length && FT.get('ft_hogar_serv_out').length === 0);
  var dt = serv('sv_1').date;
  FT.processIncomingEdits([{ id: 'sv_f', op: 'serv', servId: 'sv_1', patch: { date: lib.addDays(9) }, baseDate: lib.addDays(-30), at: at }]);
  t.check('fecha sobre un periodo ya cobrado: no se mueve', FT.answerServEdit('sv_f', true) === 'datepassed' && serv('sv_1').date === dt && FT.hogarAckOut().pop().status === 'rejected');
  FT.processIncomingEdits([{ id: 'sv_g', op: 'serv', servId: 'sv_1', patch: { date: lib.addDays(9), amount: 970 }, baseDate: lib.addDays(-30), at: at }]);
  t.check('…y el resto del cambio sí se aplica', FT.answerServEdit('sv_g', true) === 'nodate' && serv('sv_1').amount === 970 && serv('sv_1').date === dt);
  FT.processIncomingEdits([{ id: 'sv_h', op: 'serv', servId: 'sv_1', patch: { date: lib.addDays(9) }, baseDate: dt, at: at }]);
  FT.answerServEdit('sv_h', true);
  t.check('fecha válida sí se mueve', serv('sv_1').date === lib.addDays(9));
  all = FT.servicios(); all.filter(function (s) { return s.id === 'sv_2'; })[0].freq = 'biweekly'; FT.saveServicios(all);
  lib.click(w, d.querySelector('[data-open="sv_2"]')); await lib.sleep(200);
  lib.click(w, lib.btn(d, /Editar/)); await lib.sleep(300);
  t.check('quincenal no se vuelve mensual', d.getElementById('siFreq').value === 'biweekly');
  FT.closeTop(); await lib.sleep(100);

  t.check('sin errores', r.errors.length === 0, r.errors.join(' | '));
  r.close();

  var h = await lib.load('/dashboard.html', { hogar: true, ls: { ft_servicios: [mine] } });
  t.check('Inicio muestra Mañana vence', /Mañana vence/.test(h.d.body.textContent), h.d.body.textContent.slice(0, 200));
  t.check('Inicio sin errores', h.errors.length === 0, h.errors.join(' | '));
  h.close();
};
