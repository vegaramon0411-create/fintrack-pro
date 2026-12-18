/* Campana ordenada (bloque 3): "Necesitan tu accion" arriba, "Para que sepas" abajo, y lo informativo se marca leido al abrir. */
module.exports = async function (t, lib) {
  var user = { name: 'Ramon Vega', email: 'ramon@test.com', lang: 'es', currency: 'USD' };
  var today = lib.localISO(), day = new Date().getDate();
  var r = await lib.load('/dashboard.html', { ls: { ft_user: user, ft_data: { transactions: [], emergency: 0 },
    ft_debts: [{ id: 'd1', name: 'Tarjeta', balance: 500, payment: 50, payDay: day }],
    ft_cheques: [{ id: 'c1', fecha: today, monto: 700, hogarAmt: 0, personalAmt: 700 }] } });
  var FT = r.w.FT, d = r.d;
  await lib.sleep(300);
  var items = FT.getNotifications();
  t.check('la deuda es de accion y el cheque es "para que sepas"', items.some(function (n) { return !n.info && /Tarjeta/.test(n.text); }) && items.some(function (n) { return n.info && /Cheque registrado/.test(n.text); }), JSON.stringify(items.map(function (n) { return [n.info, n.text.slice(0, 20)]; })));
  var b = FT.notifBadge();
  t.check('el contador cuenta la accion y lo no leido', b.action === 1 && b.unread >= 1 && b.total === b.action + b.unread, JSON.stringify(b));
  FT.openNotifications(); await lib.sleep(200);
  var sheet = d.querySelectorAll('.ft-sheet-body'); sheet = sheet[sheet.length - 1].textContent;
  t.check('la hoja trae las dos secciones', /Necesitan tu acci/.test(sheet) && /Para que sepas/.test(sheet), sheet.slice(0, 200));
  t.check('al abrir, lo informativo queda leido y la accion sigue', FT.notifBadge().unread === 0 && FT.notifBadge().action === 1);
  t.check('el punto rojo sigue por la accion pendiente', !d.getElementById('ft-bell-dot').hidden);
  r.close && r.close();

  var r2 = await lib.load('/dashboard.html', { ls: { ft_user: user, ft_data: { transactions: [], emergency: 0 } } });
  await lib.sleep(300);
  t.check('sin avisos: contador en cero', r2.w.FT.notifBadge().total === 0);
  r2.close && r2.close();
};
