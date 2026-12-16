/* Saldos con una captura: guia con animacion, aviso de privacidad, consejo de tapar numeros, lectura revisable, tope diario. */
module.exports = async function (t, lib) {
  var r = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } });
  var w = r.w, d = r.d, FT = w.FT;
  w.startWizard();
  var fakeFile = function (inp) { Object.defineProperty(inp, 'files', { value: [{ name: 'captura.png', type: 'image/png' }], configurable: true }); inp.dispatchEvent(new w.Event('change', { bubbles: true })); };
  var last = function (sel) { var l = d.querySelectorAll(sel); return l[l.length - 1] || null; };
  var save = function () { return last('.ft-modal-foot [data-save]'); };

  // ── limpieza de lo que devuelve la IA ──
  var p = FT._bcParse({ accounts: [
    { name: 'Cuenta Nomina 1234567890', balance: '6,500.50', type: 'cuenta' },
    { name: 'Visa', balance: -1800, type: 'prestamo' },
    { name: 'Raro', balance: 10, type: 'loquesea' },
    { name: 'Gigante', balance: 5e12, type: 'cuenta' },
    { name: 'SinSaldo', balance: 'nada', type: 'cuenta' }
  ] });
  t.check('limpia nombres con numeros largos y convierte "6,500.50"', p.length === 3 && p[0].a === 6500.5 && !/\d{5,}/.test(p[0].n) && p[0].n === 'Cuenta Nomina', JSON.stringify(p));
  t.check('un prestamo/deuda pasa a tarjeta y el saldo siempre es positivo', p[1].t === 'tarjeta' && p[1].a === 1800);
  t.check('tipo desconocido queda como cuenta; saldos absurdos o invalidos se descartan', p[2].t === 'cuenta' && FT._bcParse(null).length === 0 && FT._bcParse({ accounts: 'x' }).length === 0);

  // ── la guia ──
  t.check('la pantalla 2 tiene el boton "Sube una captura de tu banco"', !!d.getElementById('wCapture') && /captura/.test(d.getElementById('wCapture').textContent));
  w.wzGo(2);
  lib.click(w, d.getElementById('wCapture'));
  var box = last('.ft-modal-box');
  t.check('abre la guia con animacion (telefono, flash y 3 pasos)', !!box && !!box.querySelector('.bc-phone') && !!box.querySelector('.bc-flash') && !!box.querySelector('.bc-thumb') && box.querySelectorAll('.bc-caps > div').length === 3);
  var txt = box ? box.textContent : '';
  t.check('explica la privacidad: solo se usa para leer saldos y no se guarda', /solo para leer los nombres y saldos/.test(txt) && /no la guarda/.test(txt));
  t.check('da el consejo de tapar nombre y numeros de cuenta, con ejemplo', /Tapa o recorta/.test(txt) && /n[uú]meros de cuenta o tarjeta/.test(txt) && !!box.querySelector('.bc-ex .bl'));
  t.check('explica como tomar la captura en iPhone y Android', /iPhone/.test(txt) && /Android/.test(txt));
  t.check('tiene el selector de imagen', !!box.querySelector('input[type=file][accept="image/*"]'));

  // ── leer y revisar ──
  var asked = 0;
  FT._bcRead = function () { return Promise.resolve('AAAA'); };
  FT._bcAsk = function () { asked++; return Promise.resolve([{ t: 'cuenta', n: 'SoFi', a: 6500 }, { t: 'ahorro', n: 'Apartado', a: 800 }, { t: 'tarjeta', n: 'Visa', a: 1800 }]); };
  fakeFile(box.querySelector('#bcFile'));
  await lib.sleep(60);
  var rows = last('.ft-modal-box').querySelectorAll('.bc-row');
  t.check('muestra lo que entendio, una fila por cuenta, para revisar', asked === 1 && rows.length === 3 && /Usar estos saldos/.test(save().textContent), String(rows.length));
  // corregir un nombre y quitar una fila
  var nameIn = rows[0].querySelector('input.n'); nameIn.value = 'SoFi nomina'; nameIn.dispatchEvent(new w.Event('input', { bubbles: true }));
  lib.click(w, rows[1].querySelector('[data-rm]'));
  t.check('se puede quitar una fila antes de guardar', last('.ft-modal-box').querySelectorAll('.bc-row').length === 2);
  t.check('nada se agrego todavia a la lista del registro', w.W.rows.length === 3 && w.W.rows.every(function (x) { return !x.a; }));
  lib.click(w, save());
  t.check('al confirmar cierra la hoja', FT._stack.length === 0);
  var kinds = w.W.rows.map(function (x) { return x.k; });
  t.check('las filas de arranque vacias se reemplazan por lo leido (cuenta y deuda)', w.W.rows.length === 2 && kinds[0] === 'cuenta' && kinds[1] === 'deuda' && w.W.rows[0].n === 'SoFi nomina' && w.W.rows[0].a === '6500' && w.W.rows[1].a === '1800', JSON.stringify(w.W.rows));
  t.check('los totales se actualizan', /6,?500/.test(d.getElementById('wTotHave').textContent) && /1,?800/.test(d.getElementById('wTotOwe').textContent));

  // ── no se pudo leer ──
  lib.click(w, d.getElementById('wCapture'));
  FT._bcAsk = function () { return Promise.resolve([]); };
  fakeFile(last('.ft-modal-box #bcFile'));
  await lib.sleep(60);
  t.check('si no lee nada lo dice y deja probar otra captura', /No pude leer saldos/.test(last('.ft-modal-box').textContent) && /otra captura/.test(save().textContent));
  lib.click(w, save());
  t.check('"Probar con otra captura" vuelve a la guia', !!last('.ft-modal-box .bc-phone'));
  FT._bcAsk = function () { return Promise.reject(new Error('red')); };
  fakeFile(last('.ft-modal-box #bcFile'));
  await lib.sleep(60);
  t.check('si falla la red vuelve a la guia sin trabarse', !!last('.ft-modal-box .bc-phone') && !save().disabled);
  FT.closeTop();

  // ── tope diario ──
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 5 });
  lib.click(w, d.getElementById('wCapture'));
  var clicked = 0; var fi = last('.ft-modal-box #bcFile'); fi.click = function () { clicked++; };
  lib.click(w, save());
  t.check('con el tope diario alcanzado no abre el selector', clicked === 0 && FT._bcQuota(false) === false);
  FT.closeTop();
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 0 });
  lib.click(w, d.getElementById('wCapture'));
  var fi2 = last('.ft-modal-box #bcFile'); var c2 = 0; fi2.click = function () { c2++; };
  lib.click(w, save());
  t.check('con cupo, el boton abre el selector de imagen', c2 === 1);
  FT.closeTop();

  // ── termina el registro con lo leido ──
  w.goStep3(); w.finishSetup();
  var ac = FT.checking(), db = FT.debts();
  t.check('al terminar guarda la cuenta y la deuda leidas', ac.length === 1 && ac[0].name === 'SoFi nomina' && ac[0].amount === 6500 && db.length === 1 && db[0].name === 'Visa' && db[0].balance === 1800, JSON.stringify([ac, db]).slice(0, 220));

  // ── correcciones de la revision independiente ──
  var keepRows = w.W.rows.slice();
  t.check('_bcNum entiende 1.234,56 / 1,234.56 / 1.500 / 1500.5', FT._bcNum('1.234,56') === 1234.56 && FT._bcNum('1,234.56') === 1234.56 && FT._bcNum('1.500') === 1500 && FT._bcNum('1500.5') === 1500.5 && FT._bcNum('1.500.000') === 1500000);
  t.check('_bcNum con COP: 1.500 = mil quinientos, 850.000 = 850 mil, coma decimal', FT._bcNum('1.500', true) === 1500 && FT._bcNum('850.000', true) === 850000 && FT._bcNum('12,5', true) === 12.5);
  var np = FT._bcParse({ accounts: [
    { name: 'Visa 4111 1111 1111 1111', balance: 10, type: 'tarjeta' },
    { name: 'Cuenta 1234-5678', balance: 10, type: 'cuenta' },
    { name: 'Nomina ••4821', balance: 10, type: 'cuenta' },
    { name: 'Ahorro ****4821', balance: 10, type: 'ahorro' },
    { name: 'Saldo texto', balance: '1.234,56', type: 'cuenta' }
  ] });
  t.check('borra numeros de tarjeta con espacios o guiones y terminaciones enmascaradas', np.every(function (x) { return !/\d{4}/.test(x.n); }) && np[0].n === 'Visa' && np[2].n === 'Nomina' && np[3].n === 'Ahorro', JSON.stringify(np));
  t.check('un saldo en texto con coma decimal se lee bien', np[4].a === 1234.56, String(np[4].a));

  // el aviso nombra al proveedor de IA
  lib.click(w, d.getElementById('wCapture'));
  var bx = last('.ft-modal-box');
  t.check('el aviso de privacidad dice que se envia a un proveedor de IA y que FinTrack no la guarda', /proveedor de IA/.test(bx.textContent) && /no la guarda/.test(bx.textContent));
  // el cupo solo se gasta si la lectura se completo
  FT.set('ft_bc_quota', { d: FT.todayISO(), n: 0 });
  FT._bcRead = function () { return Promise.resolve('AAAA'); };
  FT._bcAsk = function () { return Promise.reject(new Error('red')); };
  fakeFile(last('.ft-modal-box #bcFile'));
  await lib.sleep(60);
  t.check('una lectura que falla no gasta cupo', (FT.get('ft_bc_quota', {}) || {}).n === 0, JSON.stringify(FT.get('ft_bc_quota', null)));
  FT._bcAsk = function () { return Promise.resolve([{ t: 'cuenta', n: 'Uno', a: 100 }]); };
  fakeFile(last('.ft-modal-box #bcFile'));
  await lib.sleep(60);
  t.check('una lectura completa si gasta cupo', (FT.get('ft_bc_quota', {}) || {}).n === 1);
  // quitar todas las filas no dice "no pude leer"
  lib.click(w, last('.ft-modal-box').querySelector('[data-rm]'));
  t.check('quitar todas las filas dice "Quitaste todas las filas"', /Quitaste todas las filas/.test(last('.ft-modal-box').textContent) && !/No pude leer/.test(last('.ft-modal-box').textContent));
  FT.closeTop();
  // en COP, un monto editado como 1.500 vale 1500 (y no se duplica una cuenta ya puesta)
  w.W.rows = []; w.initRows();
  var cur = d.getElementById('wCurrency'); cur.value = 'COP'; cur.dispatchEvent(new w.Event('change', { bubbles: true }));
  FT._bcAsk = function () { return Promise.resolve([{ t: 'cuenta', n: 'Bancolombia', a: 900000 }]); };
  lib.click(w, d.getElementById('wCapture'));
  fakeFile(last('.ft-modal-box #bcFile'));
  await lib.sleep(60);
  var ai = last('.ft-modal-box').querySelector('input.a'); ai.value = '1.500'; ai.dispatchEvent(new w.Event('input', { bubbles: true }));
  lib.click(w, last('.ft-modal-foot [data-save]'));
  t.check('con COP, editar el monto como 1.500 guarda 1500', w.W.rows.length === 1 && w.W.rows[0].a === '1500', JSON.stringify(w.W.rows));
  FT._bcAsk = function () { return Promise.resolve([{ t: 'cuenta', n: 'Bancolombia', a: 1500 }]); };
  lib.click(w, d.getElementById('wCapture'));
  fakeFile(last('.ft-modal-box #bcFile'));
  await lib.sleep(60);
  lib.click(w, last('.ft-modal-foot [data-save]'));
  t.check('la misma cuenta (mismo nombre y monto) no se duplica al subir otra captura', w.W.rows.length === 1, JSON.stringify(w.W.rows));
  cur.value = 'MXN'; cur.dispatchEvent(new w.Event('change', { bubbles: true }));
  w.W.rows = keepRows; w.drawRows();
  var errs = r.errors.slice();
  r.close();
  t.check('sin errores en captura de saldos', errs.length === 0, errs.join(' | '));
};
