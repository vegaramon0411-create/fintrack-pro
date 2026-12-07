/* A2: editar un movimiento permite cambiar categoría, cuenta y ámbito, moviendo el dinero sin duplicar.
   A3: gasto del hogar con cuenta del hogar no infla lo personal; el chip Personal solo muestra lo pagado de tu bolsillo;
       el presupuesto del hogar se muestra con centavos (antes parecía que faltaban $0.40). */
module.exports = async function (t, lib) {
  var today = lib.localISO();
  var accts = [{ id: 'p1', name: 'Mi checking', amount: 1000, hogar: false }, { id: 'p2', name: 'Mi ahorro', amount: 500, hogar: false }, { id: 'h1', name: 'House', amount: 2000, hogar: true }];
  var txs = [{ id: 9001, type: 'gasto', desc: 'Super', amount: 100, date: today, cat: '🛒 Supermercado', checkingAccountId: 'p1' }];
  var accts2 = JSON.parse(JSON.stringify(accts)); accts2[0].amount = 900;   // el gasto ya movió la cuenta
  var r = await lib.load('/historial.html', { hogar: true, ls: { ft_checking_balance: accts2, ft_data: { transactions: txs, emergency: 0 } } });
  var w = r.w, d = r.d;
  var acc = function (id) { return w.FT.checking().find(function (a) { return a.id === id; }); };
  lib.click(w, d.querySelector('[data-txid="9001"]')); await lib.sleep(300);
  lib.click(w, lib.btn(d, /Editar/)); await lib.sleep(300);
  t.check('A2: el formulario trae categoría, cuenta y ámbito con los valores actuales', !!d.getElementById('etCat') && d.getElementById('etCat').value === '🛒 Supermercado' && d.getElementById('etAcct').value === 'p1' && d.getElementById('etScope').value === 'p');
  d.getElementById('etCat').value = '🍔 Restaurantes';
  d.getElementById('etAcct').value = 'p2';
  lib.click(w, Array.prototype.slice.call(d.querySelectorAll('[data-save]')).pop()); await lib.sleep(500);
  var tx = w.FT.data().transactions[0];
  t.check('A2: guarda la nueva categoría', tx.cat === '🍔 Restaurantes');
  t.check('A2: cambiar la cuenta regresa el dinero a la anterior y lo saca de la nueva (sin duplicar)', acc('p1').amount === 1000 && acc('p2').amount === 400 && tx.checkingAccountId === 'p2', acc('p1').amount + ' / ' + acc('p2').amount);
  // cambiar a hogar pagado desde House
  lib.click(w, d.querySelector('[data-txid="9001"]')); await lib.sleep(300);
  lib.click(w, lib.btn(d, /Editar/)); await lib.sleep(300);
  d.getElementById('etScope').value = 'h'; d.getElementById('etAcct').value = 'h1';
  lib.click(w, Array.prototype.slice.call(d.querySelectorAll('[data-save]')).pop()); await lib.sleep(500);
  tx = w.FT.data().transactions[0];
  t.check('A2/A3: pasarlo a Hogar pagado con House mueve el dinero de Mi ahorro a House', tx.hogar === true && acc('p2').amount === 500 && acc('h1').amount === 1900, acc('p2').amount + ' / ' + acc('h1').amount);
  t.check('sin errores en Historial', r.errors.length === 0, r.errors.join(' | '));
  r.close();

  // A3(b): el chip de Personal solo muestra lo pagado del hogar con tu cuenta personal
  var txs3 = [{ id: 1, type: 'gasto', desc: 'Luz', amount: 100, date: today, cat: '🏠 Renta / Hipoteca', hogar: true, checkingAccountId: 'h1' },
    { id: 2, type: 'gasto', desc: 'Pizza casa', amount: 40, date: today, cat: '🍔 Restaurantes', hogar: true },
    { id: 3, type: 'gasto', desc: 'Adelanto', amount: 25, date: today, cat: '🛒 Supermercado', hogar: true, checkingAccountId: 'p1' }];
  var r2 = await lib.load('/dashboard.html', { hogar: true, ls: { ft_checking_balance: accts, ft_data: { transactions: txs3, emergency: 0 } } });
  var chip = Array.prototype.slice.call(r2.d.querySelectorAll('.d-split .c')).map(function (b) { return b.textContent.replace(/\s+/g, ' '); }).join(' | ');
  t.check('A3: chip Personal = solo lo de tu bolsillo ($25), no $165', /25\.00 hogar · de tu bolsillo/.test(chip) && !/165/.test(chip), chip);
  t.check('A3: el gasto del hogar no se suma a lo gastado personal', !/165|140|125/.test(r2.d.querySelector('.d-hero .amt').textContent), r2.d.querySelector('.d-hero .amt').textContent);
  t.check('sin errores en Inicio', r2.errors.length === 0, r2.errors.join(' | '));
  r2.close();

  // A3(c): presupuesto del hogar con centavos
  var r3 = await lib.load('/hogar.html', { hogar: true, user: { income: 5616 }, ls: { ft_checking_balance: accts } });
  var txt = r3.d.getElementById('root').textContent;
  t.check('A3: el presupuesto del hogar se muestra con centavos y cuadra con el restante', /Presupuesto \$3,369\.60/.test(txt) && /\$3,369\.60 restante/.test(txt), (txt.match(/Presupuesto[^r]{0,40}/) || [''])[0]);
  r3.close();

  // A3(a): con cuentas conjuntas el formulario de gasto ofrece ámbito Hogar y sus cuentas aunque el hogar no esté conectado
  var r4 = await lib.load('/dashboard.html', { ls: { ft_checking_balance: accts } });
  r4.w.FT.openEntry('gasto', { hogar: true }); await lib.sleep(300);
  var sel = r4.d.getElementById('eAcct');
  t.check('A3: un solo formulario; con Hogar lista las cuentas del hogar', !!r4.d.getElementById('eHog') && !!sel && /House/.test(sel.innerHTML) && r4.d.getElementById('eAcctWrap').style.display === '');
  r4.close();
};
