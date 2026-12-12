/* Chat de captura dentro de Escanear: recibos/estados de cuenta/CSV/texto -> tarjeta de confirmación -> FT.addEntry.
   Preguntas con contexto separado: personal vs la casa. fetch se simula (sin red). */
module.exports = async function (t, lib) {
  var today = lib.localISO(), mes = today.slice(0, 7);
  var partnerTxs = [
    { id: 901, type: 'gasto', desc: 'Luz casa', amount: 120, date: mes + '-02', cat: '💡 Servicios', hogar: true },
    { id: 902, type: 'gasto', desc: 'Regalo secreto', amount: 77, date: mes + '-03', cat: '🎁 Otros', hogar: false },
    { id: 903, type: 'gasto', desc: 'Súper casa', amount: 80, date: mes + '-04', cat: '🛒 Supermercado', hogar: true }
  ];
  var base = { hogar: true, ls: {
    ft_checking_balance: [{ id: 'c1', name: 'Mi cuenta', amount: 1000, hogar: false }],
    profile_sofi_test_com: { income: 2000, data: { transactions: partnerTxs } }
  } };

  async function open(extraLs) {
    var o = JSON.parse(JSON.stringify(base)); Object.keys(extraLs || {}).forEach(function (k) { o.ls[k] = extraLs[k]; });
    var r = await lib.load('/scanner.html', o);
    r.w.FT.savePlan('premium', 'ramon@test.com');
    return r;
  }
  function mockFetch(w, handler) {
    w.__calls = [];
    w.fetch = function (url, init) {
      var body = JSON.parse(init.body); w.__calls.push({ url: url, body: body });
      var out = handler(url, body);
      return Promise.resolve({ ok: true, json: function () { return Promise.resolve(out); } });
    };
  }

  // ── 1. la pantalla: Recibo sigue igual y el Chat es una pestaña ──
  var r = await open();
  var w = r.w, d = r.d;
  t.check('hay pestañas Recibo y Chat; Recibo activa y el flujo de 4 pasos visible', d.getElementById('tabScan').classList.contains('on') && d.getElementById('stepsBar').style.display !== 'none' && d.getElementById('viewChat').style.display === 'none');
  w.setTab('chat');
  t.check('la pestaña Chat oculta el flujo del recibo y muestra el chat', d.getElementById('viewChat').style.display === '' && d.getElementById('stepsBar').style.display === 'none' && /Sube un recibo/.test(d.getElementById('chMsgs').textContent));
  w.setTab('scan');
  t.check('volver a Recibo restaura el paso 1', d.getElementById('viewUpload').style.display === '' && d.getElementById('viewChat').style.display === 'none');

  // ── 2. contexto: personal separado de la casa, sin lo personal de la pareja ──
  var ctx = w.FT.buildFinanceContext();
  t.check('el contexto trae el bloque de LA CASA', /LA CASA/.test(ctx), ctx.slice(-300));
  t.check('la casa suma lo mío + lo de mi pareja marcado hogar', /Gastado en la casa este mes: \$200/.test(ctx), (ctx.match(/Gastado en la casa[^\n]*/) || [''])[0]);
  t.check('NO se filtra el gasto personal de mi pareja', !/Regalo secreto/.test(ctx) && !/77/.test((ctx.match(/LA CASA[\s\S]*/) || [''])[0]));
  t.check('presupuesto de la casa calculado con el % de los dos', /Presupuesto de la casa este mes: \$2,880/.test(ctx), (ctx.match(/Presupuesto de la casa[^\n]*/) || [''])[0]);

  // ── 3. texto: "gasté 40 en gasolina, casa" -> tarjeta -> guardar con cuenta ──
  w.setTab('chat');
  mockFetch(w, function (url) { return { success: true, reply: JSON.stringify({ reply: 'Listo, revisa.', entries: [{ desc: 'Gasolina', amount: 40, date: today, type: 'gasto', cat: 'Gasolina', hogar: true }] }) }; });
  var cr0 = w.FT.creditsLeft();
  await w.chSend('gasté 40 en gasolina, casa');
  t.check('el chat llamó /api/chat con el protocolo de registro', w.__calls.length === 1 && w.__calls[0].url === '/api/chat' && /MODO REGISTRO/.test(w.__calls[0].body.context) && /LA CASA/.test(w.__calls[0].body.context));
  t.check('aparece la tarjeta con $40.00 y nada se guardó todavía', /40\.00/.test(d.getElementById('chProp').textContent) && w.FT.txs().length === 0);
  t.check('el chat es libre: no gasta créditos', w.FT.creditsLeft() === cr0, cr0 + ' -> ' + w.FT.creditsLeft());
  w.chAcct('c1');
  await w.chSave();
  var txs = w.FT.txs();
  t.check('se guardó 1 gasto del hogar, categoría Gasolina, con la cuenta', txs.length === 1 && txs[0].type === 'gasto' && txs[0].hogar === true && /Gasolina/.test(txs[0].cat) && txs[0].amount === 40 && String(txs[0].checkingAccountId) === 'c1', JSON.stringify(txs[0]));
  t.check('la cuenta bajó $40 (1000 -> 960)', w.FT.checking()[0].amount === 960, String(w.FT.checking()[0].amount));
  t.check('el chat confirma lo guardado y la tarjeta desaparece', /Guardé 1 movimiento/.test(d.getElementById('chMsgs').textContent) && d.getElementById('chProp').innerHTML === '');

  w.FT.set('ft_ai_credits', { month: new Date().toISOString().slice(0, 7), used: 9999, extra: 0 });
  t.check('con la cuota agotada el chat sigue disponible', w.FT.creditsLeft() === 0);

  // ── 4. hogar desconocido: no guarda hasta elegir ──
  mockFetch(w, function () { return { success: true, reply: JSON.stringify({ reply: 'ok', entries: [{ desc: 'Doctor', amount: 25, date: today, type: 'gasto', cat: 'Salud', hogar: null }] }) }; });
  await w.chSend('gasté 25 en el doctor');
  await w.chSave();
  t.check('sin elegir Casa/Personal no guarda', w.FT.txs().length === 1);
  w.chScope(0, false);
  await w.chSave();
  t.check('al elegir Personal guarda y queda hogar:false', w.FT.txs().length === 2 && w.FT.txs()[1].hogar === false);

  // ── 5. pregunta: responde sin tarjeta ──
  mockFetch(w, function () { return { success: true, reply: JSON.stringify({ reply: 'Vas bien: te quedan $500.', entries: [] }) }; });
  await w.chSend('¿cómo voy?');
  t.check('una pregunta solo responde, sin tarjeta', /Vas bien/.test(d.getElementById('chMsgs').textContent) && d.getElementById('chProp').innerHTML === '' && w.FT.txs().length === 2);
  mockFetch(w, function () { return { success: true, reply: 'Texto plano sin JSON' }; });
  await w.chSend('hola');
  t.check('si la IA no responde JSON se muestra el texto tal cual', /Texto plano sin JSON/.test(d.getElementById('chMsgs').textContent));

  // ── 6. archivo CSV de estado de cuenta ──
  var before = w.FT.txs().length;
  mockFetch(w, function (url, body) {
    return { success: true, result: [
      { desc: 'Walmart', amount: 55.5, date: today, type: 'gasto', cat: 'Otros', hogar: null },
      { desc: 'Shell', amount: 30, date: today, type: 'gasto', cat: 'Salud', hogar: null },
      { desc: 'Gasolina', amount: 40, date: today, type: 'gasto', cat: 'Gasolina', hogar: true },
      { desc: 'Nomina', amount: 900, date: today, type: 'ingreso', cat: 'Otros', hogar: null },
      { desc: 'Cero', amount: 0, date: today, type: 'gasto', cat: 'Otros' }
    ] };
  });
  w.CH.file = { name: 'estado.csv', kind: 'text', text: 'fecha,desc,monto' };
  await w.chSend('');
  t.check('el archivo va a /api/scan en modo texto', w.__calls[0].url === '/api/scan' && w.__calls[0].body.isTextOnly === true && /arreglo JSON/.test(w.__calls[0].body.prompt));
  var rows = w.CH.prop && w.CH.prop.rows;
  t.check('4 filas válidas (la de monto 0 se descarta)', rows && rows.length === 4, rows && rows.length);
  t.check('el duplicado (Gasolina $40 de hoy) y el ingreso quedan omitidos', rows && rows[2].dup && rows[2].skip && rows[3].skip && !rows[0].skip);
  await w.chSave();
  t.check('con gastos sin Casa/Personal no guarda nada', w.FT.txs().length === before);
  w.chBulk(true);
  await w.chSave();
  var added = w.FT.txs().slice(before);
  t.check('guarda solo los 2 gastos incluidos, como hogar', added.length === 2 && added.every(function (x) { return x.hogar === true; }), JSON.stringify(added.map(function (x) { return x.desc; })));
  t.check('los ids del lote son distintos', new Set(added.map(function (x) { return x.id; })).size === 2);

  // ── 7. sin conexión: no guarda ni cobra crédito ──
  w.fetch = function () { return Promise.reject(new Error('offline')); };
  var cr1 = w.FT.creditsLeft(), n1 = w.FT.txs().length;
  await w.chSend('gasté 10 en café');
  t.check('sin red muestra aviso, no guarda y no cobra crédito', /No pude conectar/.test(d.getElementById('chErr').textContent) && w.FT.txs().length === n1 && w.FT.creditsLeft() === cr1);

  // ── 8. gratis: pide Premium y no llama a la IA ──
  w.FT.clearPlan();
  mockFetch(w, function () { return { success: true, reply: '{}' }; });
  var shown = false; w.FT.showUpgradeModal = function () { shown = true; };
  await w.chSend('hola');
  t.check('sin Premium abre la oferta y no llama a la IA', shown && w.__calls.length === 0);

  // ── 9. arreglos de la revisión ──
  w.FT.savePlan('premium', 'ramon@test.com');
  t.check('en Escanear no sale el botón 💬 (ya estás en el chat)', !d.querySelector('.ft-fab'));
  var nRows = (w.CH.prop && w.CH.prop.rows || []).length; w.CH.prop = null;
  mockFetch(w, function () { return { success: true, reply: JSON.stringify({ reply: 'ok', entries: [
    { desc: 'Cine', amount: 25, date: today, type: 'gasto', cat: 'Entretenimiento', hogar: false },
    { desc: 'Reembolso', amount: -10, date: today, type: 'gasto', cat: 'Otros', hogar: false },
    { desc: 'Fecha mala', amount: 5.555, date: '2026-02-31', type: 'gasto', cat: 'Otros', hogar: false },
    { desc: 'Ahorro', amount: 50, date: today, type: 'ahorro', cat: 'Otros' } ] }) }; });
  await w.chSend('varios');
  var pr = w.CH.prop.rows;
  t.check('un tipo desconocido (ahorro) se descarta', pr.length === 3 && !pr.some(function (x) { return x.desc === 'Ahorro'; }));
  t.check('un monto negativo en gasto es reembolso: ingreso omitido', pr[1].type === 'ingreso' && pr[1].skip);
  t.check('fecha imposible cae a hoy y los centavos se redondean', pr[2].date === today && pr[2].amount === 5.56 || pr[2].amount === 5.55, pr[2].date + ' ' + pr[2].amount);
  mockFetch(w, function () { return { success: true, reply: JSON.stringify({ reply: 'ok', entries: [{ desc: 'Otro', amount: 9, date: today, type: 'gasto', cat: 'Otros', hogar: false }] }) }; });
  await w.chSend('otro');
  t.check('una propuesta nueva no pisa la pendiente', w.CH.prop.rows.length === 4);
  mockFetch(w, function () { return { success: true, reply: '{"reply":"se cortó","entries":[{"desc":"X","amo' }; });
  var cr2 = w.FT.creditsLeft();
  await w.chSend('cortado');
  t.check('JSON truncado de la IA: error, sin mostrarlo crudo y sin cobrar', /No pude conectar/.test(d.getElementById('chErr').textContent) && w.FT.creditsLeft() === cr2);
  w.CH.prop = null; w.chRender();
  var r3 = await lib.load('/dashboard.html', { hogar: true });
  var fab = r3.d.querySelector('.ft-fab'); var went = null; r3.w.FT.go = function (u) { went = u; };
  fab.dispatchEvent(new r3.w.MouseEvent('click', { bubbles: true }));
  t.check('el botón 💬 de la app abre la pestaña Chat de Escanear', went === 'scanner.html#chat', String(went));
  r3.close();
  var src = require('fs').readFileSync(require('path').resolve(__dirname, '../../asistente.html'), 'utf8');
  t.check('la pantalla vieja del Asistente redirige al chat', src.indexOf('location.replace("scanner.html#chat")') > -1);

  // ── 10. la app aprende Casa/Personal por comercio y sugiere por categoría ──
  w.localStorage.removeItem('ft_merchant_scope');
  w.CH.prop = null;
  mockFetch(w, function () { return { success: true, result: [
    { desc: 'CERMAK FRESH MARKET 123', amount: 60, date: today, type: 'gasto', cat: 'Supermercado', hogar: null },
    { desc: 'TST*TACO JOINT LAKE HI', amount: 20, date: today, type: 'gasto', cat: 'Restaurantes', hogar: null },
    { desc: 'Clinica Mia', amount: 40, date: today, type: 'gasto', cat: 'Salud', hogar: null },
    { desc: 'Pago luz', amount: 90, date: today, type: 'gasto', cat: 'Otros', hogar: false } ] }; });
  w.CH.file = { name: 'e1.csv', kind: 'text', text: 'x' };
  await w.chSend('');
  var q = w.CH.prop.rows;
  t.check('por categoría: súper sugerido Casa y restaurante sugerido Personal', q[0].hogar === true && q[0].sug === 'cat' && q[1].hogar === false && q[1].sug === 'cat');
  t.check('categoría ambigua (Salud) queda sin marcar', q[2].hogar === null && !q[2].sug);
  t.check('lo que dice la IA/el usuario explícito no se toca', q[3].hogar === false && !q[3].sug);
  t.check('la tarjeta muestra las sugerencias más tenues y la nota', /sugerido/.test(d.getElementById('chProp').textContent) && d.querySelectorAll('.ch-sc.sug').length === 4 && !!d.querySelector('.ch-hint'), String(d.querySelectorAll('.ch-sc.sug').length));
  await w.chSave();
  t.check('con una fila sin marcar todavía no guarda (se revisa la lista)', w.FT.txs().filter(function (x) { return /CERMAK/.test(x.desc); }).length === 0);
  w.chScope(0, false);
  t.check('tocar una sugerencia la confirma (ya no es tenue)', w.CH.prop.rows[0].sug === null && w.CH.prop.rows[0].hogar === false);
  w.chScope(2, true);
  await w.chSave();
  var mem = JSON.parse(w.localStorage.getItem('ft_merchant_scope') || '{}');
  t.check('al guardar recuerda cada comercio con lo que quedó', mem['cermak fresh'] === false && mem['taco joint'] === false && mem['clinica mia'] === true, JSON.stringify(mem));
  w.CH.prop = null;
  mockFetch(w, function () { return { success: true, result: [
    { desc: 'CERMAK FRESH MARKET 999', amount: 33, date: today, type: 'gasto', cat: 'Supermercado', hogar: null },
    { desc: 'Clinica Mia', amount: 10, date: today, type: 'gasto', cat: 'Salud', hogar: null } ] }; });
  w.CH.file = { name: 'e2.csv', kind: 'text', text: 'x' };
  await w.chSend('');
  var q2 = w.CH.prop.rows;
  t.check('la próxima vez usa lo recordado (aunque la categoría diga otra cosa)', q2[0].hogar === false && q2[0].sug === 'mem' && q2[1].hogar === true && q2[1].sug === 'mem');

  // ── 11. editar o eliminar cualquier fila de un estado de cuenta ──
  w.CH.prop = null;
  mockFetch(w, function () { var rows = []; for (var i = 0; i < 6; i++) rows.push({ desc: 'Tienda ' + i, amount: 10 + i, date: today, type: 'gasto', cat: 'Otros', hogar: false }); return { success: true, result: rows }; });
  w.CH.file = { name: 'e3.csv', kind: 'text', text: 'x' };
  await w.chSend('');
  t.check('con 6 filas la lista va compacta (sin paneles abiertos)', d.querySelectorAll('.ch-edit').length === 0 && d.querySelectorAll('.ch-pen').length === 6);
  w.chOpen(2);
  t.check('tocar una fila abre su edición (nombre, monto, fecha, tipo, categoría, eliminar)', d.querySelectorAll('.ch-edit').length === 1 && d.querySelectorAll('.ch-edit select').length === 2 && !!d.querySelector('.ch-del'));
  w.chEdit(2, 'desc', 'Compra de mi hermano'); w.chEdit(2, 'amount', '99.99'); w.chEdit(2, 'cat', '2'); w.chEdit(2, 'type', 'gasto');
  var r2 = w.CH.prop.rows[2];
  t.check('se puede cambiar nombre, monto y categoría de cualquier fila', r2.desc === 'Compra de mi hermano' && r2.amount === 99.99 && /Gasolina/.test(w.CH_CATS[r2.cat][1]));
  w.chRemove(0);
  t.check('eliminar quita la fila de la lista', w.CH.prop.rows.length === 5 && w.CH.prop.rows[0].desc === 'Tienda 1');
  var nb = w.FT.txs().length;
  await w.chSave();
  var sv = w.FT.txs().slice(nb);
  t.check('lo guardado refleja las ediciones y no incluye lo eliminado', sv.length === 5 && sv.some(function (x) { return x.desc === 'Compra de mi hermano' && x.amount === 99.99; }) && !sv.some(function (x) { return x.desc === 'Tienda 0'; }));

  t.check('sin errores en la pantalla', r.errors.length === 0, r.errors.join(' | '));
  r.close();
};
