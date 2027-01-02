/* Respaldo automatico en el Google Drive del usuario: Drive y Google simulados (sin red). */
module.exports = async function (t, lib) {
  var ls = { ft_checking_balance: [{ id: 'c1', name: 'Checking', amount: 1200, hogar: false }], ft_data: { transactions: [{ id: 1, type: 'gasto', desc: 'Cafe', amount: 5, date: lib.localISO(), cat: '🍔 Comida' }], emergency: 0 } };
  var r = await lib.load('/config.html', { ls: ls });
  var w = r.w, d = r.d, FT = w.FT;
  var u = FT.user() || {}; u.email = 'ramon@test.com'; u.name = 'Ramon'; u.income = 3000; FT.saveUser(u);

  // Drive falso en memoria
  var drive = { files: [], about: 'ramon@test.com', fail: false, calls: [] }, seq = 0;
  function fakeDrive() {
    w.fetch = function (url, init) {
      init = init || {}; var m = init.method || 'GET'; drive.calls.push(m + ' ' + url.split('?')[0].replace('https://www.googleapis.com', ''));
      if (drive.fail) return Promise.reject(new TypeError('network'));
      var J = function (o, ok) { return Promise.resolve({ ok: ok !== false, status: ok === false ? 401 : 200, json: function () { return Promise.resolve(o); } }); };
      if (/about/.test(url)) return J({ user: { emailAddress: drive.about } });
      if (/upload\/drive\/v3\/files\?uploadType=multipart/.test(url)) { var name = /"name":"([^"]+)"/.exec(init.body)[1]; var content = init.body.slice(init.body.indexOf('{"_meta"'), init.body.lastIndexOf('}') + 1); drive.files.push({ id: 'f' + (++seq), name: name, modifiedTime: new Date().toISOString(), content: content }); return J({}); }
      var pm = /upload\/drive\/v3\/files\/([^?]+)\?uploadType=media/.exec(url); if (pm) { drive.files.filter(function (f) { return f.id === pm[1]; })[0].content = init.body; return J({}); }
      if (m === 'DELETE') { var id = url.split('/').pop(); drive.files = drive.files.filter(function (f) { return f.id !== id; }); return J({}); }
      if (/alt=media/.test(url)) { var fid = /files\/([^?]+)\?alt/.exec(url)[1]; return J(JSON.parse(drive.files.filter(function (f) { return f.id === fid; })[0].content)); }
      if (/spaces=appDataFolder/.test(url)) return J({ files: drive.files.slice().sort(function (a, b) { return b.modifiedTime.localeCompare(a.modifiedTime); }).map(function (f) { return { id: f.id, name: f.name, modifiedTime: f.modifiedTime }; }) });
      return J({});
    };
  }
  fakeDrive();
  w.google = { accounts: { oauth2: { initTokenClient: function (cfg) { return { requestAccessToken: function (o) { w.__prompt = o && o.prompt; cfg.callback({ access_token: 'tok', expires_in: 3600 }); } }; } } } };
  var today = lib.localISO();

  t.check('Configuracion muestra la fila del respaldo en Drive', /Respaldo en Google Drive/.test(d.body.textContent));
  t.check('al inicio esta apagado', FT.driveStatus().state === 'off');
  FT.openDrive(); await lib.sleep(150);
  t.check('la pantalla explica el permiso y ofrece activar', /carpeta oculta/.test(d.body.textContent) && !!lib.btn(d, /Activar respaldo/));
  lib.btn(d, /Activar respaldo/).click(); await lib.sleep(500);
  t.check('activar pide el permiso con un toque (consentimiento)', w.__prompt === '');
  t.check('sube el primer respaldo a la carpeta de la app con el nombre del dia', drive.files.length === 1 && drive.files[0].name === 'fintrack-respaldo-' + today + '.json', JSON.stringify(drive.files.map(function (f) { return f.name; })));
  var saved = JSON.parse(drive.files[0].content);
  t.check('el respaldo trae movimientos, cuentas y tu perfil', saved.data.ft_data && saved.data.ft_checking_balance && saved.data.ft_user && saved._meta.email === 'ramon@test.com');
  t.check('NO incluye sesion, licencia ni datos de la pareja', !saved.data.ft_premium && !saved.data.ft_hogar && !Object.keys(saved.data).some(function (k) { return /^profile_/.test(k); }));
  t.check('estado al dia', FT.driveStatus().state === 'ok');

  // segundo respaldo el mismo dia = se actualiza, no duplica
  var u2 = FT.user(); u2.income = 3500; FT.saveUser(u2);
  var rr = await FT.driveBackupNow({}); await lib.sleep(50);
  t.check('el mismo dia se actualiza el archivo (no se duplica)', rr.ok && drive.files.length === 1 && /3500/.test(drive.files[0].content));
  t.check('en segundo plano usa permiso en silencio (sin ventana)', w.__prompt === 'none' || FT._dTok);

  // solo las ultimas 5
  for (var i = 1; i <= 6; i++) drive.files.push({ id: 'old' + i, name: 'fintrack-respaldo-2020-01-0' + i + '.json', modifiedTime: '2020-01-0' + i + 'T10:00:00Z', content: '{}' });
  rr = await FT.driveBackupNow({});
  t.check('conserva solo las ultimas 5 versiones', rr.ok && drive.files.length === 5 && drive.files.some(function (f) { return f.name.indexOf(today) > -1; }), drive.files.map(function (f) { return f.name; }).join(','));

  // cuenta de Google distinta: no respalda
  drive.about = 'otra@gmail.com'; FT._dTok = null; w.fetch && fakeDrive();
  rr = await FT.driveBackupNow({});
  t.check('si el permiso es de otra cuenta de Google, no respalda', !rr.ok && rr.err === 'account');
  drive.about = 'ramon@test.com';

  // fallo de red: queda pendiente y avisa por dias
  drive.fail = true; rr = await FT.driveBackupNow({});
  t.check('sin internet queda pendiente con el error guardado', !rr.ok && FT.driveState().pending === true && FT.driveState().lastErr);
  var st = FT.driveState(); st.lastOk = Date.now() - 3 * 86400000; FT.set('ft_drive', st);
  t.check('a los 3 dias: aviso leve', FT.driveStatus().state === 'warn' && FT.driveStatus().days === 3);
  st.lastOk = Date.now() - 8 * 86400000; FT.set('ft_drive', st);
  t.check('a los 8 dias: aviso fuerte', FT.driveStatus().state === 'stale');
  drive.fail = false; rr = await FT.driveBackupNow({});
  t.check('al volver la conexion se sube y queda al dia', rr.ok && FT.driveStatus().state === 'ok');

  // nunca pisar con datos vacios
  var before = drive.files.length, snap = drive.files.map(function (f) { return f.content; }).join('|');
  FT.clearAllData; // (solo referencia)
  var keep = {}; ['ft_data', 'ft_checking_balance'].forEach(function (k) { keep[k] = FT.getRaw(k); FT.del(k); });
  ['ft_debts', 'ft_goals', 'ft_savings_funds', 'ft_investments'].forEach(function (k) { FT.del(k); });
  rr = await FT.driveBackupNow({});
  t.check('con datos vacios NO sube nada (no pisa el respaldo bueno)', !rr.ok && rr.err === 'empty' && drive.files.map(function (f) { return f.content; }).join('|') === snap);

  // restaurar una version
  Object.keys(keep).forEach(function (k) { FT.setRaw(k, keep[k]); });
  FT.del('ft_data'); FT.del('ft_checking_balance');
  var tok = await FT._driveToken(true), files = await FT.driveList(tok);
  var good = files.filter(function (f) { return f.name.indexOf(today) > -1; })[0];
  try { await FT.driveRestore(tok, good.id, 'otra@gmail.com'); t.check('rechaza un respaldo de otra cuenta', false); } catch (e) { t.check('rechaza un respaldo de otra cuenta', /other_account/.test(e.message)); }
  await FT.driveRestore(tok, good.id, 'ramon@test.com');
  t.check('restaurar devuelve cuentas y movimientos', FT.checking().length === 1 && FT.data().transactions.length === 1 && FT.getRaw('ft_user_setup') === '1');
  t.check('antes de restaurar se guarda una copia de lo que habia', !!localStorage_get(w, 'ft_pre_restore'));

  // Revision independiente: protecciones
  var bigTx = []; for (var q = 0; q < 14; q++) bigTx.push({ id: 100 + q, type: 'gasto', desc: 'X' + q, amount: 1, date: today });
  var bigBk = { _meta: { app: 'FinTrack Pro', version: 2, via: 'drive', exportedAt: new Date().toISOString(), user: 'Ramon', email: 'ramon@test.com' }, data: { ft_data: JSON.stringify({ transactions: bigTx, emergency: 0 }), ft_checking_balance: JSON.stringify([{ id: 'c1', name: 'Checking', amount: 5 }]) } };
  drive.files = [{ id: 'big1', name: 'fintrack-respaldo-' + today + '.json', modifiedTime: new Date(Date.now() + 60000).toISOString(), content: JSON.stringify(bigBk) }];
  rr = await FT.driveBackupNow({});
  t.check('no reemplaza un respaldo mucho mas grande con uno casi vacio', !rr.ok && rr.err === 'smaller' && drive.files[0].content === JSON.stringify(bigBk) && /con más datos|bastante más/.test(FT.driveErrText(rr.err)));
  rr = await FT.driveBackupNow({ force: true });
  t.check('con confirmacion (forzar) si lo reemplaza', rr.ok && drive.files[0].content !== JSON.stringify(bigBk));
  FT.saveDebts && FT.saveDebts([{ id: 1, name: 'Mia', balance: 10 }, { id: 2, name: 'DeLaPareja', balance: 20, _fromPartner: true }]);
  var pl = FT.drivePayload();
  t.check('el respaldo no incluye lo que vino de la pareja', /Mia/.test(pl.data.ft_debts) && !/DeLaPareja/.test(pl.data.ft_debts), pl.data.ft_debts);
  FT.applyBackup({ data: { ft_premium: 'HACK', ft_hogar: '{"connected":true}', ft_debts: '[]' } });
  t.check('restaurar ignora claves que no son datos (licencia, hogar)', FT.getRaw('ft_premium') !== 'HACK' && FT.getRaw('ft_hogar') !== '{"connected":true}');
  FT.set('ft_goals', [{ id: 7, name: 'Viejo', target: 100, saved: 0 }]);
  FT.driveApply(bigBk, 'ramon@test.com');
  t.check('restaurar deja los datos como el respaldo (limpia lo que no viene)', FT.goals().length === 0 && FT.data().transactions.length === 14);
  var origSet = w.Storage.prototype.setItem;
  w.Storage.prototype.setItem = function (k, v) { if (k === 'ft_pre_restore') throw new Error('quota'); return origSet.call(this, k, v); };
  var snapTx = FT.data().transactions.length, thrown = '';
  try { FT.driveApply(JSON.parse(drive.files[0].content), 'ramon@test.com'); } catch (e) { thrown = e.message; }
  w.Storage.prototype.setItem = origSet;
  t.check('si no se puede guardar la copia de lo actual, no restaura', thrown === 'no_copy' && FT.data().transactions.length === snapTx);
  FT.saveUser(Object.assign(FT.user(), { email: 'ramon@test.com' }));

  // Borrar todo apaga el respaldo
  FT.clearAllData(); await lib.sleep(50);
  t.check('"Borrar todo" apaga el respaldo en Drive y borra la copia temporal', FT.driveStatus().state === 'off' && !localStorage_get(w, 'ft_pre_restore'));
  t.check('sin errores', r.errors.length === 0, r.errors.join(' | '));
  r.close();

  // Telefono nuevo: desde el login se busca el respaldo y se restaura
  var bk = { _meta: { app: 'FinTrack Pro', version: 2, via: 'drive', exportedAt: '2027-01-01T10:00:00Z', user: 'Ramon', email: 'ramon@test.com' }, data: { ft_data: JSON.stringify({ transactions: [{ id: 9, type: 'gasto', desc: 'Renta', amount: 900, date: '2027-01-01' }], emergency: 0 }), ft_checking_balance: JSON.stringify([{ id: 'c1', name: 'Checking', amount: 50 }]), ft_user: JSON.stringify({ name: 'Ramon', email: 'ramon@test.com', income: 3000, setupDone: true }) } };
  var r3 = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } }); var w3 = r3.w, d3 = r3.d;
  w3.google = w.google;
  w3.fetch = function (url, init) {
    var J = function (o) { return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(o); } }); };
    if (/alt=media/.test(url)) return J(bk);
    return J({ files: [{ id: 'z1', name: 'fintrack-respaldo-2027-01-01.json', modifiedTime: '2027-01-01T10:00:00Z' }] });
  };
  t.check('el login ofrece buscar el respaldo', !!d3.getElementById('driveFind'));
  w3.googleUser = { name: 'Ramon', email: 'otra@gmail.com' };
  w3.lgDriveFind(); await lib.sleep(600); lib.btn(d3, /Restaurar mis datos/).click(); await lib.sleep(300);
  t.check('si el respaldo es de otra cuenta de Google, no lo restaura', !w3.FT.getRaw('ft_user_setup'));
  w3.googleUser = { name: 'Ramon', email: 'ramon@test.com' };
  w3.lgDriveFind(); await lib.sleep(400);
  t.check('muestra lo encontrado antes de restaurar', /3 ?1 cuentas|1 movimientos/.test(d3.body.textContent) && /respaldo del 2027-01-01/.test(d3.body.textContent));
  lib.btn(d3, /Restaurar mis datos/).click(); await lib.sleep(300);
  t.check('restaura el respaldo en el telefono nuevo', w3.FT.checking().length === 1 && w3.FT.data().transactions.length === 1 && w3.FT.getRaw('ft_user_setup') === '1' && w3.FT.driveStatus().state === 'ok');
  r3.close();

  // Pantalla de recuperar datos al entrar en un dispositivo sin datos
  var r4 = await lib.load('/login.html', { ls: { ft_user_setup: '', ft_user: '' } }); var w4 = r4.w, d4 = r4.d;
  w4.google = w.google; w4.googleUser = { name: 'Ramon', email: 'ramon@test.com' };
  w4.FT.checkAccess = function () { return Promise.resolve({ access: true, plan: 'free' }); };
  w4.verifyAccessAndProceed('ramon@test.com'); await lib.sleep(400);
  t.check('dispositivo sin datos: despues de entrar sale la pantalla de recuperar', d4.getElementById('vRestore').classList.contains('show') && !d4.getElementById('vWizard').classList.contains('show') && /Recuperar mis datos/.test(d4.getElementById('vRestore').textContent));
  w4.startWizard();
  t.check('Empezar de cero lleva al registro normal', d4.getElementById('vWizard').classList.contains('show'));
  w4.lgShow('vRestore');
  w4.fetch = function () { return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ files: [] }); } }); };
  d4.getElementById('driveFind2').click(); await lib.sleep(1700);
  t.check('si no hay respaldo, avisa y sigue solo al registro', d4.getElementById('vWizard').classList.contains('show'));
  r4.close();

  // aviso en Inicio
  var r2 = await lib.load('/dashboard.html', { ls: { ft_checking_balance: [{ id: 'c1', name: 'Checking', amount: 100, hogar: false }], ft_drive: { on: true, pending: true, lastOk: Date.now() - 4 * 86400000, lastTry: Date.now(), lastErr: 'net' } } });
  await lib.sleep(400);
  t.check('Inicio avisa si lleva dias sin respaldar', !!r2.d.getElementById('ftDriveBanner') && /4 días/.test(r2.d.getElementById('ftDriveBanner').textContent));
  r2.close();
};
function localStorage_get(w, k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } }
