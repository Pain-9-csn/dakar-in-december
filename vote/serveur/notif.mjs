// Notifications du navigateur (Web Push) sans dépendance : chiffrement RFC 8291, signature VAPID RFC 8292.
import { createECDH, createCipheriv, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64 = (b) => Buffer.from(b).toString('base64url'), de = (s) => Buffer.from(String(s), 'base64url');
const hkdf = (sel, ikm, info, n) => Buffer.from(hkdfSync('sha256', ikm, sel, info, n));

export const nouvellesCles = () => { const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), j = privateKey.export({ format: 'jwk' }); return { d: j.d, x: j.x, y: j.y, pub: b64(Buffer.concat([Buffer.from([4]), de(j.x), de(j.y)])) }; };

// Seules les vraies messageries des navigateurs sont acceptées : personne ne peut faire appeler une autre adresse par le serveur.
const HOTES = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)?push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
export function abonnement(s) {
  try {
    const u = new URL(s.endpoint), p256dh = de(s.keys.p256dh), auth = de(s.keys.auth);
    if (u.protocol !== 'https:' || u.port || u.username || !HOTES.test(u.hostname) || u.href.length > 1000 || p256dh.length !== 65 || p256dh[0] !== 4 || auth.length !== 16) return null;
    return { endpoint: u.href, p256dh: b64(p256dh), auth: b64(auth) };
  } catch { return null; }
}

export function chiffrer(abo, texte, sel = randomBytes(16), prive) {
  const e = createECDH('prime256v1'); if (prive) e.setPrivateKey(prive); else e.generateKeys();
  const moi = e.getPublicKey(), lui = de(abo.p256dh), secret = e.computeSecret(lui);
  const ikm = hkdf(de(abo.auth), secret, Buffer.concat([Buffer.from('WebPush: info\0'), lui, moi]), 32);
  const cle = hkdf(sel, ikm, 'Content-Encoding: aes128gcm\0', 16), nonce = hkdf(sel, ikm, 'Content-Encoding: nonce\0', 12);
  const c = createCipheriv('aes-128-gcm', cle, nonce), corps = Buffer.concat([c.update(Buffer.concat([Buffer.from(texte), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const tete = Buffer.alloc(21); sel.copy(tete); tete.writeUInt32BE(4096, 16); tete[20] = 65;
  return Buffer.concat([tete, moi, corps]);
}

const jetons = new Map();
function vapid(cles, origine, sujet) {
  const j = jetons.get(origine); if (j && j.f > Date.now()) return j.v;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600, corps = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64(JSON.stringify({ aud: origine, exp, sub: sujet }));
  const k = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: cles.d, x: cles.x, y: cles.y }, format: 'jwk' });
  const v = `vapid t=${corps}.${b64(sign('sha256', Buffer.from(corps), { key: k, dsaEncoding: 'ieee-p1363' }))}, k=${cles.pub}`;
  jetons.set(origine, { v, f: Date.now() + 6 * 3600000 }); return v;
}

// 'ok' : remis à la messagerie. 'parti' : l'abonnement n'existe plus. 'echec' : après trois essais.
export async function envoyer(cles, sujet, abo, message, sujetCourt) {
  const u = new URL(abo.endpoint);
  for (let i = 0; i < 3; i++) {
    let r = null;
    try {
      r = await fetch(u, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000), body: chiffrer(abo, message), headers: { Authorization: vapid(cles, u.origin, sujet), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '21600', Urgency: 'high', ...(sujetCourt && { Topic: sujetCourt }) } });
      await r.body?.cancel();
    } catch {}
    if (r?.ok) return 'ok';
    if (r && [404, 410].includes(r.status)) return 'parti';
    if (r && r.status !== 429 && r.status < 500) return 'echec';
    if (i < 2) await new Promise((ok) => setTimeout(ok, Math.min(20, +r?.headers.get('retry-after') || 2 * (i + 1)) * 1000));
  }
  return 'echec';
}
