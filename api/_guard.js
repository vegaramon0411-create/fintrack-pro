// ─────────────────────────────────────────────────────────────────────────────
// FinTrack Pro · guardia compartida de /api/chat y /api/scan (el guion bajo
// hace que Vercel NO lo publique como ruta).
//
// Que hace:
//   1. Exige una "llave de sesion" firmada (la emite /api/session despues de
//      verificar a la persona con Google y con la hoja de accesos).
//   2. Pone un tope diario por persona (contador en Upstash Redis).
//   3. Limita el tamano de lo que se manda a la IA.
//
// Variables de entorno (Vercel):
//   FT_SESSION_SECRET            texto largo y secreto para firmar las llaves
//   KV_REST_API_URL / KV_REST_API_TOKEN   (o UPSTASH_REDIS_REST_URL / _TOKEN)
//
// Falla CERRADO: sin FT_SESSION_SECRET o sin almacen (Upstash) la IA responde
// 503 en vez de quedar abierta. Configurar Vercel ANTES de publicar este codigo.
// ─────────────────────────────────────────────────────────────────────────────
import crypto from 'node:crypto';

export const GAS_URL = 'https://script.google.com/macros/s/AKfycbwITyU4qld-IOEVKyLU9XHI46T8g_LjJaNp3nlQgler8-nMeIlztMmG_lZMVMm9cBkP/exec';
export const GOOGLE_CLIENT_ID = '12848791271-7v9r1afka2bq3e86n1sas4g6usq846o8.apps.googleusercontent.com';
export const TOKEN_DAYS = 14; // el plan queda fijo en la llave: asi un cambio en la hoja de accesos tarda max 14 dias

function b64u(buf) { return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64u(s) { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }
function sign(secret, body) { return b64u(crypto.createHmac('sha256', secret).update(body).digest()); }

export function secretOn() { return !!process.env.FT_SESSION_SECRET; }

/** Crea la llave: { m: correo, p: plan, x: vence (ms) }. */
export function makeToken(email, plan, expMs) {
  const secret = process.env.FT_SESSION_SECRET;
  if (!secret) throw new Error('no secret');
  const body = b64u(JSON.stringify({ m: String(email).toLowerCase(), p: plan === 'premium' ? 'premium' : 'free', x: expMs }));
  return body + '.' + sign(secret, body);
}

/** Devuelve { email, plan } si la llave es valida y vigente; si no, null. */
export function readToken(tok) {
  const secret = process.env.FT_SESSION_SECRET;
  if (!secret || typeof tok !== 'string') return null;
  const i = tok.indexOf('.');
  if (i < 1) return null;
  const body = tok.slice(0, i), sig = tok.slice(i + 1);
  const want = sign(secret, body);
  const a = Buffer.from(sig), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(unb64u(body).toString('utf8'));
    if (!p || !p.m || !p.x || Date.now() > p.x) return null;
    return { email: p.m, plan: p.p === 'premium' ? 'premium' : 'free' };
  } catch (e) { return null; }
}

function storeCfg() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

/** Suma 1 al contador del dia y devuelve el total (o null si no hay almacen / falla). */
export async function bump(bucket, email) {
  const cfg = storeCfg();
  if (!cfg) return null;
  const day = new Date().toISOString().slice(0, 10);
  const who = crypto.createHash('sha256').update(String(email)).digest('hex').slice(0, 24); // no se guarda el correo
  const key = 'ft:' + bucket + ':' + who + ':' + day;
  try {
    const r = await fetch(cfg.url + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' },
      body: JSON.stringify([['INCR', key], ['EXPIRE', key, 100000]])
    });
    if (!r.ok) return null;
    const j = await r.json();
    const n = j && j[0] && Number(j[0].result);
    return isFinite(n) ? n : null;
  } catch (e) { return null; }
}

/**
 * Revisa la peticion. Devuelve { ok:true, email, plan } o { ok:false, status, error }.
 *   opts.bucket       nombre del contador ('chat', 'scan')
 *   opts.needPremium  true = solo Premium
 *   opts.capPremium / opts.capFree   tope por dia
 */
export async function guard(req, opts) {
  if (!secretOn()) { console.error('guard: falta FT_SESSION_SECRET'); return { ok: false, status: 503, error: 'not_configured' }; }
  const h = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
  const s = readToken(h.replace(/^Bearer\s+/i, '').trim());
  if (!s) return { ok: false, status: 401, error: 'session_required' };
  if (opts.needPremium && s.plan !== 'premium') return { ok: false, status: 403, error: 'premium_required' };
  const cap = s.plan === 'premium' ? opts.capPremium : opts.capFree;
  if (cap != null) {
    const n = await bump(opts.bucket, s.email);
    if (n == null) { console.error('guard: el almacen del tope diario no responde o no esta configurado'); return { ok: false, status: 503, error: 'store_unavailable' }; }
    if (n > cap) return { ok: false, status: 429, error: 'daily_limit' };
  }
  return { ok: true, email: s.email, plan: s.plan };
}

/** Recorta texto a un maximo de caracteres. */
export function clip(v, max) { return String(v == null ? '' : v).slice(0, max); }
