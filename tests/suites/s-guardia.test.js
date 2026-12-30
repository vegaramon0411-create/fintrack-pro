/* Guardia del servidor (api/_guard.js, session.js, chat.js, scan.js): llave firmada, tope diario,
   Premium obligatorio en el chat, Google/hoja de accesos en /api/session. Y el cliente (FT.apiFetch). */
var path = require('path'), url = require('url');
function imp(f) { return import(url.pathToFileURL(path.join(__dirname, '..', '..', 'api', f)).href); }
function resMock() { var r = { code: 200, body: null, headers: {} }; r.status = function (c) { r.code = c; return r; }; r.json = function (b) { r.body = b; return r; }; r.setHeader = function (k, v) { r.headers[k] = v; }; r.end = function () { return r; }; return r; }

module.exports = async function (t, lib) {
  var realFetch = global.fetch, calls = [];
  var G = await imp('_guard.js'), S = await imp('session.js'), C = await imp('chat.js'), SC = await imp('scan.js');
  var counter = 0, store = true;
  global.fetch = function (u, init) {
    var body = init && init.body ? init.body : '';
    calls.push({ u: String(u), body: String(body), h: init && init.headers });
    u = String(u);
    var ok = function (j) { return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(j); }, text: function () { return Promise.resolve(JSON.stringify(j)); } }); };
    if (/\/pipeline$/.test(u)) { counter++; return store ? ok([{ result: counter }, { result: 1 }]) : Promise.resolve({ ok: false, status: 500 }); }
    if (/oauth2.googleapis.com\/tokeninfo/.test(u)) {
      if (/BADAUD/.test(u)) return ok({ aud: 'otra-app', email: 'x@y.com', email_verified: 'true' });
      if (/BADTOK/.test(u)) return Promise.resolve({ ok: false, status: 400 });
      return ok({ aud: G.GOOGLE_CLIENT_ID, email: /FREE/.test(u) ? 'Free@Test.com' : 'Prem@Test.com', email_verified: 'true' });
    }
    if (/script.google.com/.test(u)) {
      if (/free%40test/i.test(u)) return ok({ access: true, plan: 'free' });
      if (/nope/i.test(u)) return ok({ access: false });
      if (/old%40/i.test(u)) return ok({ access: true, plan: 'premium', expiresAt: '2020-01-01' });
      return ok({ access: true, plan: 'premium', expiresAt: null });
    }
    if (/api.anthropic.com/.test(u)) return ok({ content: [{ type: 'text', text: 'hola' }] });
    return Promise.resolve({ ok: false, status: 404 });
  };
  var envBak = {}; ['FT_SESSION_SECRET', 'KV_REST_API_URL', 'KV_REST_API_TOKEN', 'ANTHROPIC_API_KEY'].forEach(function (k) { envBak[k] = process.env[k]; delete process.env[k]; });
  process.env.ANTHROPIC_API_KEY = 'sk-test';
  try {
    // ── sin configurar: falla cerrado ──
    var r0 = resMock();
    await C.default({ method: 'POST', headers: {}, body: { messages: [{ role: 'user', content: 'hola' }], context: 'x' } }, r0);
    t.check('sin secreto configurado el chat responde 503 (no queda abierto)', r0.code === 503 && r0.body.error === 'not_configured', JSON.stringify(r0.body));
    var rs = resMock(); await S.default({ method: 'POST', body: { credential: 'X' } }, rs);
    t.check('/api/session responde 503 mientras no esta configurado', rs.code === 503);

    // ── llave firmada ──
    process.env.FT_SESSION_SECRET = 'secreto-de-prueba-largo';
    var tok = G.makeToken('A@B.com', 'premium', Date.now() + 60000);
    var rd = G.readToken(tok);
    t.check('la llave se lee: correo en minusculas y plan', rd && rd.email === 'a@b.com' && rd.plan === 'premium');
    t.check('una llave alterada se rechaza', G.readToken(tok.slice(0, -2) + 'xx') === null && G.readToken(G.makeToken('a@b.com', 'free', Date.now() + 60000).split('.')[0] + '.' + tok.split('.')[1]) === null);
    t.check('una llave vencida se rechaza', G.readToken(G.makeToken('a@b.com', 'premium', Date.now() - 1)) === null);
    process.env.FT_SESSION_SECRET = 'otro-secreto';
    t.check('una llave firmada con otro secreto se rechaza', G.readToken(tok) === null);
    process.env.FT_SESSION_SECRET = 'secreto-de-prueba-largo';

    // ── /api/session ──
    var a = resMock(); await S.default({ method: 'POST', body: { credential: 'OKPREM' } }, a);
    t.check('session: Google + hoja de accesos -> llave Premium', a.code === 200 && G.readToken(a.body.token).plan === 'premium' && G.readToken(a.body.token).email === 'prem@test.com', JSON.stringify(a.body));
    var b = resMock(); await S.default({ method: 'POST', body: { accessToken: 'FREEOK' } }, b);
    t.check('session: con accessToken y plan gratis -> llave free', b.code === 200 && G.readToken(b.body.token).plan === 'free', JSON.stringify(b.body));
    var c = resMock(); await S.default({ method: 'POST', body: { credential: 'BADAUD' } }, c);
    t.check('session: un token de otra app se rechaza', c.code === 401);
    var d = resMock(); await S.default({ method: 'POST', body: { credential: 'BADTOK' } }, d);
    t.check('session: un token falso se rechaza', d.code === 401);
    var e = resMock(); await S.default({ method: 'POST', body: {} }, e);
    t.check('session: sin nada se rechaza', e.code === 401);
    var g1 = resMock(); await S.default({ method: 'GET', body: {} }, g1);
    t.check('session: solo acepta POST', g1.code === 405);

    // ── chat: llave obligatoria, Premium, tope ──
    var hdr = function (tk) { return { authorization: 'Bearer ' + tk }; };
    var body = { messages: [{ role: 'user', content: 'me compro esto?' }], context: 'ctx' };
    var n1 = resMock(); await C.default({ method: 'POST', headers: {}, body: body }, n1);
    t.check('chat: sin llave -> 401', n1.code === 401 && n1.body.error === 'session_required');
    var n2 = resMock(); await C.default({ method: 'POST', headers: hdr(G.makeToken('f@x.com', 'free', Date.now() + 60000)), body: body }, n2);
    t.check('chat: llave de plan gratis -> 403 premium_required', n2.code === 403 && n2.body.error === 'premium_required');
    calls.length = 0;
    var n3 = resMock(); await C.default({ method: 'POST', headers: hdr(G.makeToken('p@x.com', 'premium', Date.now() + 60000)), body: body }, n3);
    t.check('chat: llave Premium pero sin almacen del tope -> 503 (falla cerrado)', n3.code === 503 && n3.body.error === 'store_unavailable');
    t.check('chat: ya no abre CORS a cualquier sitio', !n3.headers['Access-Control-Allow-Origin']);
    store = true; process.env.KV_REST_API_URL = 'https://kv.example'; process.env.KV_REST_API_TOKEN = 'kvtok'; store = false;
    var n4 = resMock(); await C.default({ method: 'POST', headers: hdr(G.makeToken('p@x.com', 'premium', Date.now() + 60000)), body: body }, n4);
    t.check('chat: si el almacen falla -> 503, no deja pasar', n4.code === 503);
    delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;

    store = true; process.env.KV_REST_API_URL = 'https://kv.example'; process.env.KV_REST_API_TOKEN = 'kvtok';
    counter = 0; calls.length = 0;
    var pt = G.makeToken('quien@x.com', 'premium', Date.now() + 60000);
    var last;
    for (var i = 0; i < 40; i++) { last = resMock(); await C.default({ method: 'POST', headers: hdr(pt), body: body }, last); }
    t.check('chat: 40 mensajes en el dia pasan', last.code === 200);
    var over = resMock(); await C.default({ method: 'POST', headers: hdr(pt), body: body }, over);
    t.check('chat: el mensaje 41 se frena con 429 daily_limit', over.code === 429 && over.body.error === 'daily_limit');
    var pipe = calls.filter(function (x) { return /pipeline/.test(x.u); })[0];
    t.check('el contador no guarda el correo en claro', pipe && pipe.body.indexOf('quien') < 0 && /ft:chat:[0-9a-f]{24}:\d{4}-\d{2}-\d{2}/.test(pipe.body), pipe && pipe.body);
    var anth = calls.filter(function (x) { return /anthropic/.test(x.u); }).length;
    t.check('al frenar no se llamo a la IA (41 pasos, 40 llamadas)', anth === 40, anth);

    // ── modelo segun el tipo y recortes ──
    store = true; process.env.KV_REST_API_URL = 'https://kv.example'; process.env.KV_REST_API_TOKEN = 'kvtok'; counter = 0; calls.length = 0;
    var big = { messages: [{ role: 'user', content: 'a'.repeat(9000) }], context: 'c'.repeat(50000), kind: 'log' };
    await C.default({ method: 'POST', headers: hdr(pt), body: big }, resMock());
    var sent = JSON.parse(calls.filter(function (x) { return /anthropic/.test(x.u); })[0].body);
    t.check('kind:log usa el modelo barato', /haiku/.test(sent.model), sent.model);
    t.check('el resumen y los mensajes se recortan', sent.system.length === 24000 && sent.messages[0].content.length === 4000);
    calls.length = 0;
    await C.default({ method: 'POST', headers: hdr(pt), body: body }, resMock());
    t.check('sin kind usa Sonnet', /sonnet/.test(JSON.parse(calls.filter(function (x) { return /anthropic/.test(x.u); })[0].body).model));
    var bigImg = resMock();
    await C.default({ method: 'POST', headers: hdr(pt), body: { messages: [{ role: 'user', content: 'x' }], image: { data: 'A'.repeat(1600000), mediaType: 'image/jpeg' } } }, bigImg);
    t.check('una imagen enorme se rechaza con 413', bigImg.code === 413);

    // ── scan: cualquier plan, tope menor para gratis ──
    counter = 0;
    var ft = G.makeToken('gratis@x.com', 'free', Date.now() + 60000), sres;
    for (var j = 0; j < 10; j++) { sres = resMock(); await SC.default({ method: 'POST', headers: hdr(ft), body: { isTextOnly: true, prompt: 'x', csvContent: 'a,b' } }, sres); }
    t.check('scan: gratis puede leer (10 al dia)', sres.code === 200);
    var s11 = resMock(); await SC.default({ method: 'POST', headers: hdr(ft), body: { isTextOnly: true, prompt: 'x' } }, s11);
    t.check('scan: la lectura 11 de un plan gratis se frena', s11.code === 429);
    var big2 = resMock(); await SC.default({ method: 'POST', headers: hdr(G.makeToken('otro@x.com', 'premium', Date.now() + 60000)), body: { isTextOnly: true, csvContent: 'a'.repeat(200001) } }, big2);
    t.check('scan: un CSV enorme se rechaza (413), no se recorta en silencio', big2.code === 413);
    var s0 = resMock(); await SC.default({ method: 'POST', headers: {}, body: { isTextOnly: true, prompt: 'x' } }, s0);
    t.check('scan: sin llave -> 401', s0.code === 401);
  } finally {
    global.fetch = realFetch;
    Object.keys(envBak).forEach(function (k) { if (envBak[k] === undefined) delete process.env[k]; else process.env[k] = envBak[k]; });
  }

  // ── cliente: FT.apiFetch ──
  var r = await lib.load('/dashboard.html', { ls: {} });
  var w = r.w, seen = [];
  w.localStorage.setItem('ft_session', JSON.stringify({ token: 'TOK123', exp: Date.now() + 60000, plan: 'premium' }));
  w.fetch = function (u, init) { seen.push({ u: u, init: init }); return Promise.resolve({ ok: true, status: w.__st || 200, json: function () { return Promise.resolve({}); } }); };
  await w.FT.apiFetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  t.check('apiFetch manda la llave y conserva los demas encabezados', seen[0].init.headers.Authorization === 'Bearer TOK123' && seen[0].init.headers['Content-Type'] === 'application/json');
  w.localStorage.setItem('ft_session', JSON.stringify({ token: 'VIEJA', exp: Date.now() - 1, plan: 'premium' }));
  await w.FT.apiFetch('/api/chat', {});
  t.check('una llave vencida no se manda', !seen[1].init.headers.Authorization);
  w.__st = 401; await w.FT.apiFetch('/api/chat', {});
  t.check('ante un 401 se ofrece renovar la sesion', /Renueva tu sesión/.test(w.document.body.textContent) && /Entrar con Google/.test(w.document.body.textContent));
  var upg = 0; w.FT.showUpgradeModal = function () { upg++; }; w.__st = 403; await w.FT.apiFetch('/api/chat', {});
  t.check('ante un 403 (plan) se ofrece Premium, no renovar sesion', upg === 1);
  var go = Array.from(w.document.querySelectorAll('button')).filter(function (b) { return /Entrar con Google/.test(b.textContent); })[0];
  t.check('el boton lleva a login.html?renew=1', !!go);
  w.__st = 429; await w.FT.apiFetch('/api/chat', {});
  t.check('ante un 429 avisa que llego al limite de hoy', /límite de hoy/.test(w.document.getElementById('ft-toast-el').textContent));
};
