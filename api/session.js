// ─────────────────────────────────────────────────────────────────────────────
// FinTrack Pro · POST /api/session
// Cambia una prueba de Google (credential = ID token, o accessToken) por una
// "llave de sesion" firmada que /api/chat y /api/scan exigen.
//   1. Google confirma quien es (y que el token es de ESTA app).
//   2. La hoja de accesos (Apps Script, checkAccess) dice el plan.
//   3. Se firma una llave con correo + plan + vencimiento (max 30 dias).
// Entrada: { credential } o { accessToken }.  Salida: { token, plan, exp }.
// ─────────────────────────────────────────────────────────────────────────────
import { GAS_URL, GOOGLE_CLIENT_ID, TOKEN_DAYS, makeToken, secretOn } from './_guard.js';

async function googleEmail(body) {
  const qs = body.credential ? 'id_token=' + encodeURIComponent(body.credential)
    : body.accessToken ? 'access_token=' + encodeURIComponent(body.accessToken) : '';
  if (!qs) return null;
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?' + qs);
  if (!r.ok) return null;
  const j = await r.json();
  const aud = j.aud || j.azp;
  if (aud !== GOOGLE_CLIENT_ID) return null;               // token de otra app
  if (!j.email || String(j.email_verified) === 'false') return null;
  return String(j.email).toLowerCase();
}

export default async function handler(req, res) {
  // Mismo origen: no se abre CORS a otros sitios.
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!secretOn()) return res.status(503).json({ error: 'not_configured' });
  try {
    const email = await googleEmail(req.body || {});
    if (!email) return res.status(401).json({ error: 'google_rejected' });

    const g = await fetch(GAS_URL + '?action=checkAccess&email=' + encodeURIComponent(email));
    if (!g.ok) return res.status(502).json({ error: 'access_check_failed' });
    const a = await g.json();
    if (!a || !a.access) return res.status(403).json({ error: 'no_access' });

    const plan = String(a.plan || 'free').trim().toLowerCase() === 'premium' ? 'premium' : 'free';
    let exp = Date.now() + TOKEN_DAYS * 86400000;
    if (plan === 'premium' && a.expiresAt) {
      const pe = new Date(a.expiresAt).getTime();
      if (isFinite(pe)) { if (pe < Date.now()) return res.status(403).json({ error: 'plan_expired' }); exp = Math.min(exp, pe); }
    }
    return res.status(200).json({ token: makeToken(email, plan, exp), plan: plan, exp: exp });
  } catch (e) {
    console.error('session error:', e);
    return res.status(500).json({ error: 'Internal error' });
  }
}
