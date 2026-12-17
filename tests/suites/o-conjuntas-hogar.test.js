/* Cuentas conjuntas sin duplicar: detectar las que ya estan en el hogar, lista de pendientes, corregir saldo entre los dos con motivo y deshacer. */
module.exports = async function (t, lib) {
  var partnerAccts = [{ id: 'pj1', name: 'Joint Checking', amount: 874.25, hogar: true, jointBy: 'Sofi', jointSince: '2026-11-03T10:00:00.000Z' }];
  var mine = [{ id: 'mj1', name: 'Casa', amount: 10, hogar: true }, { id: 'pp1', name: 'Mi cuenta', amount: 500, hogar: false }];
  var seed = { hogar: true, ls: { ft_partner_synced_at: Date.now(), ft_checking_balance: mine, ft_partner_checking: partnerAccts, profile_sofi_test_com: { name: 'Sofi', email: 'sofi@test.com', income: 3000, needs: 0, wants: 0, savings: 0, data: {} }, ft_data: { transactions: [], emergency: 0 } } };
  var r = await lib.load('/dashboard.html', seed);
  var w = r.w, d = r.d, FT = w.FT;
  var last = function (sel) { var l = d.querySelectorAll(sel); return l[l.length - 1] || null; };
  var save = function () { return last('.ft-modal-foot [data-save]'); };
  var edits = function () { return JSON.parse(w.localStorage.getItem('ft_hogar_edits_out') || '[]'); };

  // ── detectar ──
  var m = FT.jointMatch('Joint Checking');
  t.check('encuentra la conjunta que ya puso mi pareja', m && !m.mine && m.exact && m.acct.id === 'pj1');
  t.check('lo encuentra aunque cambie mayusculas, guiones o espacios', !!FT.jointMatch('joint-checking') && !!FT.jointMatch('  JOINT   checking '));
  t.check('encuentra tambien las mias', (FT.jointMatch('Casa') || {}).mine === true);
  t.check('una cuenta distinta no coincide', FT.jointMatch('Cuenta del carro') === null && FT.jointMatch('') === null);
  t.check('mis cuentas personales no cuentan para la comparacion', FT.jointMatch('Mi cuenta') === null);

  // ── lista de pendientes ──
  FT.addJointPending([{ name: 'Joint Checking', amount: 880 }, { name: 'Cuenta del carro', amount: 1200 }, { name: 'Basura', amount: 'x' }]);
  t.check('guarda los pendientes (ignora los que no tienen monto valido)', FT.jointPending().length === 2);
  FT.jointPendingSheet();
  var box = last('.ft-modal-box'), txt = box.textContent;
  t.check('la hoja dice cual ya existe y cual es nueva, con los dos saldos', /ya existe/.test(txt) && /nueva/.test(txt) && /874\.25/.test(txt) && /880/.test(txt));
  t.check('por defecto deja la del hogar (recomendado)', box.querySelector('input[value=keep]').checked && /Recomendado/.test(txt));
  t.check('ofrece las 3 opciones', box.querySelectorAll('input[type=radio]').length === 3);
  lib.click(w, save());
  t.check('al terminar: la repetida se descarta y la nueva pasa al hogar', FT.hogarJointAccounts().some(function (a) { return a.name === 'Cuenta del carro' && a.amount === 1200; }) && !FT.hogarJointAccounts().some(function (a) { return a.name === 'Joint Checking'; }) && FT.jointPending().length === 0, JSON.stringify(FT.hogarJointAccounts().map(function (a) { return a.name; })));
  t.check('no se mando ninguna correccion si dejo la del hogar', edits().length === 0);

  // ── "mi saldo es el correcto": se envia la correccion con motivo ──
  FT.addJointPending([{ name: 'Joint Checking', amount: 880 }]);
  FT.jointPendingSheet();
  var rb = last('.ft-modal-box').querySelector('input[value=mine]'); rb.checked = true; rb.dispatchEvent(new w.Event('change', { bubbles: true }));
  var sel = last('.ft-modal-box').querySelector('select[data-why]'); sel.value = 'Saldo desactualizado'; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
  lib.click(w, save());
  var ed = edits();
  t.check('se envia la correccion a mi pareja con el nuevo saldo y el motivo', ed.length === 1 && ed[0].op === 'acctfix' && ed[0].acctId === 'pj1' && ed[0].amount === 880 && ed[0].was === 874.25 && ed[0].reason === 'Saldo desactualizado', JSON.stringify(ed));
  t.check('mi pareja NO recibe una cuenta repetida', FT.hogarJointAccounts().filter(function (a) { return /joint checking/i.test(a.name); }).length === 0);

  // ── "es otra cuenta": se agrega con nombre distinto ──
  FT.addJointPending([{ name: 'Joint Checking', amount: 50 }]);
  FT.jointPendingSheet();
  var ro = last('.ft-modal-box').querySelector('input[value=other]'); ro.checked = true; ro.dispatchEvent(new w.Event('change', { bubbles: true }));
  lib.click(w, save());
  t.check('"es otra cuenta" la agrega aparte sin repetir el nombre', FT.hogarJointAccounts().some(function (a) { return a.name === 'Joint Checking (2)' && a.amount === 50; }), JSON.stringify(FT.hogarJointAccounts().map(function (a) { return a.name; })));

  // ── conectado pero sin ver aun las cuentas de mi pareja: no compara a ciegas ──
  var r2 = await lib.load('/dashboard.html', { hogar: true, ls: { ft_checking_balance: [], ft_data: { transactions: [], emergency: 0 } } });
  var FT2 = r2.w.FT, d2 = r2.d, w2 = r2.w;
  FT2.addJointPending([{ name: 'Joint Checking', amount: 880 }]);
  FT2.jointPendingSheet();
  var b2 = d2.querySelectorAll('.ft-modal-box'); b2 = b2[b2.length - 1];
  t.check('sin ver las cuentas de mi pareja avisa y no agrega nada', /Aún no puedo ver/.test(b2.textContent) && !b2.querySelector('input[type=radio]'));
  lib.click(w2, d2.querySelectorAll('.ft-modal-foot [data-save]')[d2.querySelectorAll('.ft-modal-foot [data-save]').length - 1]);
  t.check('y las pendientes siguen ahi', FT2.jointPending().length === 1 && FT2.hogarJointAccounts().length === 0);
  r2.close();

  // ── sin hogar conectado: se pueden agregar ahora ──
  var r3 = await lib.load('/dashboard.html', { ls: { ft_checking_balance: [], ft_data: { transactions: [], emergency: 0 } } });
  var FT3 = r3.w.FT, d3 = r3.d;
  FT3.addJointPending([{ name: 'Joint Checking', amount: 880 }]);
  FT3.jointPendingSheet();
  var bs3 = d3.querySelectorAll('.ft-modal-box'), b3 = bs3[bs3.length - 1];
  t.check('sin hogar: explica que esperan y ofrece agregarlas ahora', /esperan a que conectes tu hogar/.test(b3.textContent) && /Agregarlas ahora/.test(d3.querySelector('.ft-modal-foot [data-save]').textContent));
  lib.click(r3.w, d3.querySelector('.ft-modal-foot [data-save]'));
  t.check('sin hogar: al agregarlas ahora quedan como cuenta conjunta', FT3.hogarJointAccounts().length === 1 && FT3.jointPending().length === 0);
  r3.close();

  // ── ajuste de saldo propio, con motivo y reversible ──
  var adj = FT.adjustAccountBalance('mj1', 60, 'Error de dedo');
  var txA = FT.data().transactions.find(function (x) { return x.type === 'ajuste'; });
  t.check('corregir una cuenta mia deja un ajuste con motivo', adj.ok && adj.from === 10 && adj.to === 60 && FT.checking().find(function (a) { return a.id === 'mj1'; }).amount === 60 && txA && txA.desc === 'Error de dedo' && txA.acctCredited === true, JSON.stringify(adj));
  FT.deleteTx(txA.id);
  t.check('y se puede deshacer desde el historial', FT.checking().find(function (a) { return a.id === 'mj1'; }).amount === 10);
  t.check('un saldo invalido o una cuenta que no existe no hace nada', !FT.adjustAccountBalance('mj1', -5, 'x').ok && !FT.adjustAccountBalance('nope', 5, 'x').ok);

  // ── lo que llega de mi pareja ──
  FT.processIncomingEdits([{ id: 'he_t1', op: 'acctfix', acctId: 'mj1', amount: 75, reason: 'Error de dedo', by: 'Sofi', at: new Date().toISOString() }]);
  var mj = FT.checking().find(function (a) { return a.id === 'mj1'; });
  var nt = FT.hogarNotices().find(function (n) { return n.kind === 'acctfix'; });
  t.check('se aplica la correccion de mi pareja en mi cuenta conjunta', mj.amount === 75, String(mj.amount));
  t.check('queda un aviso con quien, de cuanto a cuanto y por que', nt && nt.by === 'Sofi' && nt.from === 10 && nt.to === 75 && nt.why === 'Error de dedo', JSON.stringify(nt));
  var txB = FT.data().transactions.find(function (x) { return x.hogarEditId === 'he_t1'; });
  t.check('y un movimiento en el historial con su nombre y el motivo', txB && /Sofi/.test(txB.desc) && /Error de dedo/.test(txB.desc));
  FT.processIncomingEdits([{ id: 'he_t1', op: 'acctfix', acctId: 'mj1', amount: 999, reason: 'otra vez', by: 'Sofi', at: new Date().toISOString() }]);
  t.check('la misma correccion no se aplica dos veces', FT.checking().find(function (a) { return a.id === 'mj1'; }).amount === 75);
  FT.processIncomingEdits([{ id: 'he_t2', op: 'acctfix', acctId: 'pp1', amount: 1, reason: 'x', by: 'Sofi', at: new Date().toISOString() }, { id: 'he_t3', op: 'acctfix', acctId: 'mj1', amount: -20, reason: 'x', by: 'Sofi', at: new Date().toISOString() }, { id: 'he_t4', op: 'acctfix', acctId: 'mj1', amount: 'abc', reason: 'x', by: 'Sofi', at: new Date().toISOString() }]);
  t.check('mi pareja NO puede tocar una cuenta personal mia ni mandar saldos invalidos', FT.checking().find(function (a) { return a.id === 'pp1'; }).amount === 500 && FT.checking().find(function (a) { return a.id === 'mj1'; }).amount === 75);
  var ack = JSON.parse(w.localStorage.getItem('ft_hogar_ack_out') || '[]');
  t.check('a mi pareja le responde si se aplico o fallo', ack.some(function (a) { return a.id === 'he_t1' && a.status === 'ok'; }) && ack.some(function (a) { return a.id === 'he_t2' && a.status === 'failed'; }));
  t.check('deshacer el aviso devuelve el saldo', FT.undoNotice(nt.id) === true && FT.checking().find(function (a) { return a.id === 'mj1'; }).amount === 10);

  // ── corregir una cuenta de mi pareja desde la pantalla ──
  FT.openCorregirConjunta(partnerAccts[0]);
  var cb = last('.ft-modal-box');
  cb.querySelector('#cjSaldo').value = '900'; cb.querySelector('#cjWhy').value = 'Error de dedo'; cb.querySelector('#cjDet').value = 'puse un cero de mas';
  var before = edits().length;
  lib.click(w, save());
  var e2 = edits()[edits().length - 1];
  t.check('desde la pantalla se envia la correccion con el motivo y el detalle', edits().length === before + 1 && e2.op === 'acctfix' && e2.amount === 900 && /Error de dedo: puse un cero de mas/.test(e2.reason), JSON.stringify(e2));
  FT.openCorregirConjunta(partnerAccts[0]);
  var cb2 = last('.ft-modal-box'); cb2.querySelector('#cjSaldo').value = '874.25';
  lib.click(w, save());
  t.check('si el saldo es el mismo no envia nada', edits().length === before + 1);
  FT.closeTop();

  // ── al escribir una cuenta conjunta nueva a mano ──
  FT.closeTop && (function () { while (FT._stack.length) FT.closeTop(); })();
  FT.checkingAccountsScreen(true);
  var addBtn = Array.prototype.slice.call(d.querySelectorAll('button')).filter(function (b) { return /Agregar cuenta/.test(b.textContent); }).pop();
  lib.click(w, addBtn);
  var fm = last('.ft-modal-box'), nmI = fm.querySelector('#ctName');
  nmI.value = 'joint checking'; nmI.dispatchEvent(new w.Event('input', { bubbles: true }));
  t.check('al escribir el nombre avisa en vivo que ya esta en el hogar', /Ya está en tu hogar/.test(fm.querySelector('#ctWarn').textContent) && /Sofi/.test(fm.querySelector('#ctWarn').textContent) && !!fm.querySelector('#ctFix'));
  nmI.value = 'Cuenta nueva distinta'; nmI.dispatchEvent(new w.Event('input', { bubbles: true }));
  t.check('si el nombre es distinto no avisa', fm.querySelector('#ctWarn').innerHTML === '');
  nmI.value = 'Joint Checking'; nmI.dispatchEvent(new w.Event('input', { bubbles: true })); fm.querySelector('#ctAmt').value = '100';
  var nAcc = FT.checking().length;
  lib.click(w, save());
  t.check('al guardar una repetida no la agrega de golpe: pregunta primero', FT.checking().length === nAcc);
  while (FT._stack.length) FT.closeTop();

  // ── correcciones de la revision independiente ──
  // 1. el nombre de la cuenta de mi pareja no puede ejecutar codigo
  FT.openCorregirConjunta({ id: 'xss', name: '<img src=x onerror=window.__pwn=1>', amount: 5, hogar: true });
  var ttl = last('.ft-modal-box');
  t.check('un nombre de cuenta con codigo no se ejecuta en el titulo de corregir', !ttl.querySelector('img') && !w.__pwn && /&lt;img|<img/.test(ttl.innerHTML.replace(/&lt;/g, '<')) );
  FT.closeTop();
  // 2. lo que ve mi pareja es el saldo libre: la correccion se aplica como libre, sin romper lo apartado
  var accts0 = FT.checking(); accts0.push({ id: 'mj2', name: 'Con fondo', amount: 1000, hogar: true }); FT.saveChecking(accts0);
  var origEar = FT.accountEarmarked; FT.accountEarmarked = function (id) { return String(id) === 'mj2' ? 500 : origEar.apply(FT, arguments); };
  FT.processIncomingEdits([{ id: 'he_e1', op: 'acctfix', acctId: 'mj2', amount: 1200, reason: 'Error de dedo', by: 'Sofi', at: new Date().toISOString() }]);
  var mj2 = FT.checking().find(function (a) { return a.id === 'mj2'; }), nt2 = FT.hogarNotices().find(function (n) { return n.editId === 'he_e1'; });
  t.check('con fondos vinculados la correccion cambia el libre a lo que ella vio (1000 a 1200), no recorta', mj2.amount === 1200 && nt2 && nt2.from === 1000 && nt2.to === 1200, JSON.stringify([mj2.amount, nt2]));
  FT.accountEarmarked = origEar;
  // 3. una tarjeta, inversion o efectivo nunca es conjunta
  var pj = FT._bcParse({ accounts: [{ name: 'Joint Visa', balance: 300, type: 'tarjeta', joint: true }, { name: 'Joint Savings', balance: 10, type: 'ahorro', joint: true }] });
  t.check('una tarjeta con la palabra joint no se marca conjunta (seria dinero en vez de deuda)', pj[0].j === false && pj[1].j === true);
  // 5. datos viejos de mi pareja: no se compara a ciegas
  var staleLs = { ft_partner_synced_at: Date.now() - 3 * 3600000, ft_partner_checking: partnerAccts, profile_sofi_test_com: { name: 'Sofi', email: 'sofi@test.com', income: 3000, data: {} }, ft_checking_balance: [], ft_data: { transactions: [], emergency: 0 } };
  var rs = await lib.load('/dashboard.html', { hogar: true, ls: staleLs });
  rs.w.FT.addJointPending([{ name: 'Joint Checking', amount: 880 }]); rs.w.FT.jointPendingSheet();
  var bsx = rs.d.querySelectorAll('.ft-modal-box'); bsx = bsx[bsx.length - 1];
  t.check('con datos de mi pareja de hace horas no compara: avisa y no agrega', /Aún no puedo ver/.test(bsx.textContent) && !bsx.querySelector('input[type=radio]') && rs.w.FT.partnerFresh() === false);
  rs.close();
  // 6. un nombre que solo se parece no se descarta solo
  FT.addJointPending([{ name: 'Joint Checking Banco Uno', amount: 77 }]);
  FT.jointPendingSheet();
  var bn = last('.ft-modal-box');
  t.check('un nombre parecido sale como "parecida" y no trae nada elegido', /parecida/.test(bn.textContent) && !bn.querySelector('input[type=radio]:checked'));
  var pend0 = FT.jointPending().length;
  lib.click(w, save());
  t.check('si no elige, no se guarda ni se descarta: pide elegir', /Elige qué hacer/.test(d.body.textContent) === true || FT.jointPending().length === pend0);
  t.check('y sigue pendiente', FT.jointPending().length === pend0 && FT._stack.length > 0);
  var ko = last('.ft-modal-box').querySelector('input[value=other]'); ko.checked = true; ko.dispatchEvent(new w.Event('change', { bubbles: true }));
  lib.click(w, save());
  t.check('al elegir "es otra cuenta" si se agrega', FT.hogarJointAccounts().some(function (a) { return a.name === 'Joint Checking Banco Uno'; }) && FT.jointPending().length === pend0 - 1);
  // 4. una correccion que falla no se pierde
  FT.addJointPending([{ name: 'Casa', amount: 5 }]);
  var origFix = FT.jointFix; FT.jointFix = function () { return { ok: false }; };
  FT.jointPendingSheet();
  var kb = last('.ft-modal-box').querySelector('input[value=mine]'); kb.checked = true; kb.dispatchEvent(new w.Event('change', { bubbles: true }));
  var pend1 = FT.jointPending().length;
  lib.click(w, save());
  FT.jointFix = origFix;
  t.check('si la correccion falla la fila sigue pendiente y no se da por hecha', FT.jointPending().length === pend1 && FT._stack.length > 0);
  while (FT._stack.length) FT.closeTop();

  // ── captura con hogar conectado: avisa en la fila ──
  FT._bcRead = function () { return Promise.resolve('AAAA'); };
  FT._bcAsk = function () { return Promise.resolve([{ t: 'cuenta', n: 'Joint Checking', a: 880, j: true, g: 'jointchecking' }, { t: 'cuenta', n: 'Cuenta del viaje', a: 100, j: true, g: 'cuentadelviaje' }, { t: 'cuenta', n: 'Checking', a: 5, j: false, g: 'checking' }]); };
  var got = null;
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 0 });
  FT.balanceCapture(function (rows) { got = rows; });
  var fi = last('.ft-modal-box #bcFile'); Object.defineProperty(fi, 'files', { value: [{ name: 'a.png', type: 'image/png' }], configurable: true }); fi.dispatchEvent(new w.Event('change', { bubbles: true }));
  await lib.sleep(80);
  var rv = last('.ft-modal-box'), rt = rv.textContent;
  t.check('la fila conjunta que ya esta en el hogar avisa quien la puso y con cuanto', /Ya está en tu hogar/.test(rt) && /Sofi/.test(rt) && /874\.25/.test(rt));
  t.check('la conjunta nueva dice que se agregara', /No está en el hogar/.test(rt));
  t.check('la cuenta personal no recibe ningun aviso', rv.querySelectorAll('.bc-warn').length === 1);
  t.check('por defecto la repetida queda en "dejar la del hogar"', rv.querySelector('input[data-k=jd][value=keep]').checked);
  lib.click(w, save());
  t.check('al confirmar no entrega la repetida (solo la nueva y la personal)', got && got.length === 2 && !got.some(function (x) { return x.n === 'Joint Checking'; }), JSON.stringify(got));

  // ... y si elige corregir, se manda la correccion y tampoco se entrega la fila
  got = null; FT.set('ft_bc_quota', { d: FT.todayISO(), n: 0 });
  var n0 = edits().length;
  FT.balanceCapture(function (rows) { got = rows; });
  var fi2 = last('.ft-modal-box #bcFile'); Object.defineProperty(fi2, 'files', { value: [{ name: 'a.png', type: 'image/png' }], configurable: true }); fi2.dispatchEvent(new w.Event('change', { bubbles: true }));
  await lib.sleep(80);
  var fx = last('.ft-modal-box').querySelector('input[data-k=jd][value=fix]'); fx.checked = true; fx.dispatchEvent(new w.Event('change', { bubbles: true }));
  t.check('elegir "corregir" muestra el selector de motivo', !!last('.ft-modal-box select.bc-why'));
  lib.click(w, save());
  var e3 = edits()[edits().length - 1];
  t.check('corregir envia la correccion y la fila no se agrega', edits().length === n0 + 1 && e3.acctId === 'pj1' && e3.amount === 880 && got && !got.some(function (x) { return x.n === 'Joint Checking'; }));

  var errs = r.errors.slice();
  r.close();
  t.check('sin errores en cuentas conjuntas', errs.length === 0, errs.join(' | '));
};
