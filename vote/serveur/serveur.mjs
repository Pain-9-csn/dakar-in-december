import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { nouvellesCles, abonnement, envoyer } from './notif.mjs';
import { Urne, CATS, PLACES, classement } from './urne.mjs';

const RACINE = path.join(import.meta.dirname, '..');
try { process.loadEnvFile(path.join(RACINE, '.env')); } catch {}
const ENV = process.env;
const PORT = +(ENV.PORT || 3020), PROD = ENV.NODE_ENV === 'production';
// Version de test : chaque actualisation de la page donne un nouveau votant. Sur cet ordinateur d'office ; en ligne seulement avec ESSAI=1, à retirer pour la version finale.
const ESSAI_EN_LIGNE = ENV.ESSAI === '1', ESSAI = ESSAI_EN_LIGNE || (!PROD && !ENV.ADRESSE && ENV.ESSAI !== '0'), LOCAL = /^(localhost|127\.0\.0\.1|192\.168\.[\d.]+|10\.[\d.]+)(:\d+)?$/; // ordinateur, ou téléphone sur le même wifi
const DOSSIER = ENV.VOTE_DONNEES || path.join(RACINE, 'donnees');
const ADRESSE = (ENV.ADRESSE || '').replace(/\/$/, '');
if (!ENV.PANNEAU_MDP || ENV.PANNEAU_MDP.length < 8) { console.error('PANNEAU_MDP manque dans .env (8 caractères au moins).'); process.exit(1); }

const urne = new Urne(DOSSIER);
const ECRAN = { mode: 'accueil', t0: 0, qr: 25, cartes: 16, fond: 'noir', voile: 45, fondu: 3, marge: 0, rideau: false, suspens: 10, qui: 'tous' };
const defauts = { secret: randomBytes(32).toString('hex'), nomines: {}, calcul: { mode: 'poids', salle: 60 }, debut: null, fin: null, revele: 0, ecartes: [], ouvertUneFois: false, qr: null,
  ecran: ECRAN, fonds: [], suspens: null, ecrans: [], capacite: 150, strict: true, vapid: nouvellesCles(), annonces: [] };
for (const [k, v] of Object.entries(defauts)) if (urne.reglages[k] === undefined) urne.regler(k, v);
const reg = (k) => urne.reglages[k];
urne.reglages.ecran = { ...ECRAN, ...urne.reglages.ecran }; // réglages venus d'une version plus ancienne

/* ── Outils ── */
const signe = (s, n = 22) => createHmac('sha256', reg('secret')).update(s).digest('base64url').slice(0, n);
const egal = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };
const court = (s) => createHash('sha256').update(s).digest('base64url').slice(0, 16);
const IDS = Object.fromEntries(CATS.map((c) => [c, Array.from({ length: PLACES }, (_, i) => `${c}-${i + 1}`)]));
const prets = (c) => IDS[c].filter((i) => reg('nomines')[i]?.photo && reg('nomines')[i]?.nom);

// Règle de la soirée : rien ne s'ouvre et aucun QR code n'existe avant les 5 Reines et les 5 Rois, photo et prénom.
const complet = () => CATS.every((c) => prets(c).length === PLACES);
const manque = () => { const l = CATS.map((c) => [PLACES - prets(c).length, c]).filter(([n]) => n).map(([n, c]) => `${n} ${c === 'reine' ? 'Reine' : 'Roi'}${n > 1 ? 's' : ''}`); return l.length ? `Il manque ${l.join(' et ')}, avec photo et prénom.` : ''; };

// Pendant le compte à rebours de la révélation, personne ne reçoit le gagnant, ni les écrans ni les téléphones
const revele = (t = Date.now()) => { const s = reg('suspens'), n = reg('revele'); return s && s.n === n && t < s.t ? n - 1 : n; };
const phase = (t = Date.now()) => {
  if (revele(t) >= 2) return 'revele';
  if (!reg('debut')) return 'prepare';
  if (t < reg('debut') || !reg('ouvertUneFois')) return 'attente'; // passé l'heure, on attend encore les dix cartes : veiller() ouvre
  return reg('fin') && t >= reg('fin') ? 'clos' : 'ouvert';
};
const gagnant = (c) => classement(urne.totaux, prets(c), reg('calcul')).liste[0]?.id ?? null;

/* ── Clé tournante du QR code de la salle ── */
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PAS = 60000;
const cleSalle = (w) => { const d = createHmac('sha256', reg('secret')).update('salle' + reg('qr') + '.' + w).digest(); let s = ''; for (let i = 0; i < 6; i++) s += ALPHA[d[i] % ALPHA.length]; return s; };
const enSalle = (k) => { if (!reg('qr') || typeof k !== 'string' || k.length !== 6) return false; const w = Math.floor(Date.now() / PAS); for (let i = -1; i <= 3; i++) if (egal(k.toUpperCase(), cleSalle(w - i))) return true; return false; };

/* ── Jeton signé du téléphone : [id, date, salle, vérifié, groupe] ── */
const faireJeton = (a) => { const p = Buffer.from(JSON.stringify(a)).toString('base64url'); return p + '.' + signe('j' + p); };
const lireJeton = (j) => {
  if (typeof j !== 'string' || j.length > 300) return null;
  const [p, s] = j.split('.');
  if (!p || !s || !egal(s, signe('j' + p))) return null;
  try { const a = JSON.parse(Buffer.from(p, 'base64url')); return { id: a[0], t: a[1], salle: a[2], v: a[3], grp: a[4] }; } catch { return null; }
};

/* ── Limites de débit ── */
const seaux = new Map();
const trop = (cle, max, ms) => { const t = Date.now(), s = seaux.get(cle); if (!s || t > s.f) { seaux.set(cle, { n: 1, f: t + ms }); return false; } return ++s.n > max; };
setInterval(() => { const t = Date.now(); for (const [k, s] of seaux) if (t > s.f) seaux.delete(k); }, 30000).unref();

/* ── État public (sans aucun résultat) ── */
let cache = { t: 0, s: '' }, zikT = 0, zikV = 0;
const zik = () => { if (Date.now() - zikT > 15000) { zikT = Date.now(); try { zikV = Math.round(fs.statSync(path.join(RACINE, 'site/assets/musique.mp3')).mtimeMs / 1000); } catch { zikV = 0; } } return zikV; }; // présente ou non, et sa version
const etatPublic = () => {
  const t = Date.now();
  if (t - cache.t < 500) return cache.s;
  const cachees = ['prepare', 'attente'].includes(phase(t)); // avant l'ouverture, ni prénom ni photo ne sortent du serveur
  const n = (c) => IDS[c].map((id) => { const x = reg('nomines')[id]; return !cachees && x?.photo && x?.nom ? { id, nom: x.nom, photo: x.p || x.photo, ...(x.large && { large: x.pl || x.large, cadre: x.cadre, ...(x.deux && { deux: 1 }) }) } : { id }; });
  const e = { t, phase: phase(t), debut: reg('debut'), fin: reg('fin'), reine: n('reine'), roi: n('roi'), site: ENV.TURNSTILE_SITE || '', ...(ESSAI && { essai: 1 }), ...(zik() && { musique: zik() }) };
  const a = reg('annonces').at(-1); if (a && a.genre === 'message' && t - a.t < 6 * 3600000) e.annonce = { t: a.t, titre: a.titre, texte: a.texte };
  if (e.phase === 'revele') e.gagnants = { reine: gagnant('reine'), roi: gagnant('roi') };
  return (cache = { t, s: JSON.stringify(e) }).s;
};
const change = () => { cache.t = 0; };

/* ── Fichiers du site, gardés en mémoire ── */
const SITE = path.join(RACINE, 'site');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg' };
const fichiers = new Map();
function chargerSite() {
  fichiers.clear();
  const tous = fs.readdirSync(SITE, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name));
  const v = createHash('sha256'); for (const f of tous) v.update(fs.readFileSync(f)); const V = v.digest('hex').slice(0, 10);
  for (const f of tous) {
    const ext = path.extname(f); let b = fs.readFileSync(f);
    if (ext === '.css') b = Buffer.from(b.toString('utf8').replace(/([\w-]+):([^;{}]*\dsvh[^;{}]*)/g, (m, p, v) => `${p}:${v.replace(/svh/g, 'vh')};${m}`).replace(/(^|[;{])inset:0(?=[;}])/g, '$1top:0;right:0;bottom:0;left:0')); // anciens téléphones : unités et raccourcis qu'ils comprennent
    if (['.html', '.css', '.js'].includes(ext)) b = Buffer.from(b.toString('utf8').replaceAll('__V__', V).replaceAll('__ADRESSE__', ADRESSE));
    const url = '/' + path.relative(SITE, f).replaceAll('\\', '/');
    const txt = /text|svg/.test(TYPES[ext] || '');
    fichiers.set(url, { b, type: TYPES[ext] || 'application/octet-stream', br: txt ? zlib.brotliCompressSync(b) : null, gz: txt ? zlib.gzipSync(b) : null, html: ext === '.html' });
  }
}
chargerSite();
const ROUTES = { '/': '/index.html', '/ecran': '/ecran.html', '/panneau': '/panneau.html', '/lecteur': '/lecteur.html' };
const laPage = (p) => ROUTES[p] ?? (/^\/e\/\d{4}$/.test(p) ? '/e.html' : undefined); // /e/1234 : le QR code d'un écran à autoriser
const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/* ── Réponses ── */
const json = (res, code, o, h = {}) => { const s = typeof o === 'string' ? o : JSON.stringify(o); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...h }); res.end(s); };
const corps = (req, max = 4096) => new Promise((ok, non) => {
  const l = []; let n = 0;
  req.on('data', (d) => { n += d.length; if (n > max) { non(Object.assign(new Error('gros'), { code: 413 })); req.destroy(); } else l.push(d); });
  req.on('end', () => ok(Buffer.concat(l))); req.on('error', non);
});
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const cookie = (n, v, age, strict) => `${n}=${v}; Path=/; Max-Age=${age}; HttpOnly; SameSite=${strict ? 'Strict' : 'Lax'}${PROD ? '; Secure' : ''}`;
const ipDe = (req) => (PROD && req.headers['x-ip-reelle']) || req.socket.remoteAddress || '';
const reseau = (ip) => (ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip);

/* ── Anti-robots Cloudflare ── */
async function humain(ts, ip) {
  if (!ENV.TURNSTILE_SECRET) return 2;
  if (!ts) return 0;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', signal: AbortSignal.timeout(6000), body: new URLSearchParams({ secret: ENV.TURNSTILE_SECRET, response: String(ts).slice(0, 2100), remoteip: ip }) });
    return (await r.json()).success ? 1 : 0;
  } catch { return 2; } // service injoignable : on ne perd pas le vote, il reste marqué
}

/* ── Votants ── */
const api = {
  async 'POST /api/entrer'(req, res, ip) {
    if (trop('e' + reseau(ip), 900, 60000)) return json(res, 429, { erreur: 'attendre' });
    const b = JSON.parse(await corps(req)); const c = cookies(req);
    const candidats = ESSAI && b.neuf && (ESSAI_EN_LIGNE || LOCAL.test(req.headers.host)) ? [] : [lireJeton(c.vote), lireJeton(b.jeton)].filter(Boolean);
    let j = candidats.find((x) => urne.votants.has(x.id)) ?? candidats[0];
    const salle = enSalle(b.s);
    if (!j) j = { id: randomBytes(12).toString('base64url'), t: Date.now(), salle: 0, v: 0, grp: court([b.emp, req.headers['user-agent'], req.headers['accept-language'], reseau(ip)].join('|')) };
    const v = urne.votants.get(j.id);
    if (!v && salle) j.salle = 1;
    if (!j.v) j.v = await humain(b.ts, ip);
    const jeton = faireJeton([j.id, j.t, j.salle, j.v, j.grp]);
    json(res, 200, { jeton, salle: !!j.salle, verifie: !!j.v, choix: v ? { reine: v.reine, roi: v.roi, scelle: !!v.scelle } : null }, { 'Set-Cookie': cookie('vote', jeton, 40 * 86400) });
  },
  async 'POST /api/vote'(req, res, ip) {
    if (trop('v' + reseau(ip), 1800, 60000)) return json(res, 429, { erreur: 'attendre' });
    const b = JSON.parse(await corps(req)), j = lireJeton(b.jeton) ?? lireJeton(cookies(req).vote);
    if (!j) return json(res, 401, { erreur: 'jeton' });
    if (trop('j' + j.id, 40, 60000)) return json(res, 429, { erreur: 'attendre' });
    if (!j.v && reg('strict')) return json(res, 401, { erreur: 'verifier' });
    if (Date.now() - j.t < 1200) return json(res, 425, { erreur: 'attendre' });
    if (phase() !== 'ouvert') return json(res, 409, { erreur: 'ferme', phase: phase() });
    if (b.sceller) { const r = await urne.deposer({ id: j.id, sceller: true }); return json(res, r.erreur ? 409 : 200, r); }
    if (!CATS.includes(b.cat) || !prets(b.cat).includes(b.id)) return json(res, 400, { erreur: 'choix' });
    const r = await urne.deposer({ id: j.id, grp: j.grp, salle: j.salle, cat: b.cat, choix: b.id });
    json(res, r.erreur ? 409 : 200, r);
  },
};

/* ── Être prévenu du résultat ── */
Object.assign(api, {
  async 'GET /api/prevenir'(req, res) { json(res, 200, { cle: reg('vapid').pub }); },
  async 'POST /api/prevenir'(req, res, ip) {
    if (trop('n' + reseau(ip), 900, 60000)) return json(res, 429, { erreur: 'attendre' });
    const b = JSON.parse(await corps(req)), j = lireJeton(b.jeton) ?? lireJeton(cookies(req).vote); if (!j) return json(res, 401, { erreur: 'jeton' });
    if (trop('a' + j.id, 6, 60000)) return json(res, 429, { erreur: 'attendre' });
    if (!urne.votants.get(j.id)?.scelle) return json(res, 409, { erreur: 'voter' });
    const a = abonnement(b.abo); if (!a) return json(res, 400, { erreur: 'abonnement' });
    urne.abonner(j.id, a); json(res, 200, { ok: true });
  },
});
let diffusion = false;
async function diffuser() { // reprend où elle s'était arrêtée si le serveur redémarre ; personne ne reçoit deux fois
  if (diffusion) return; diffusion = true;
  try {
    for (let a; (a = reg('annonces').at(-1)) && !a.fini;) {
      const lot = urne.q.aPrevenir.all(a.t), cles = reg('vapid'), msg = JSON.stringify({ titre: a.titre, texte: a.texte, tag: a.genre }), faits = [];
      let i = 0; await Promise.all(Array.from({ length: Math.min(60, lot.length) }, async () => { while (i < lot.length) { const x = lot[i++]; faits.push([x.endpoint, await envoyer(cles, ADRESSE || 'https://dakarindecember.com', x, msg, a.genre)]); } }));
      const l = structuredClone(reg('annonces')), k = l.find((y) => y.t === a.t); if (!k) break; // urne vidée entre-temps
      if (lot.length) urne.prevenus(a.t, faits); for (const [, r] of faits) k[r]++;
      k.fini = lot.length < 400; urne.regler('annonces', l, k.fini ? { e: 'annonce finie', ok: k.ok, parti: k.parti, echec: k.echec } : null);
    }
  } catch (x) { console.error('Annonce interrompue', x.message); setTimeout(diffuser, 5000).unref(); } finally { diffusion = false; }
}
setTimeout(diffuser, 1500).unref();

/* ── Écrans de la salle ── */
const enAttente = new Map(); // code -> {secret, t}
const MDP = { panneau: ENV.PANNEAU_MDP, lecteur: ENV.PANNEAU_MDP }; // un seul mot de passe, celui du .env ; la session des organisateurs reste en lecture seule
const passe = (role, req) => { const s = cookies(req)[role]; if (!s || !MDP[role]) return false; const [t, h] = s.split('.'); return +t > Date.now() && egal(h, signe(role[0] + t + court(MDP[role]), 40)); }; // changer le mot de passe ferme toutes les sessions
const admin = (req) => passe('panneau', req);
// Chaque écran autorisé a son numéro (n) et, s'il est réglé à part, ses propres réglages (propre). Le reste suit les réglages communs.
if (reg('ecrans').some((x) => typeof x === 'string')) urne.regler('ecrans', reg('ecrans').map((x) => (typeof x === 'string' ? { h: x, n: 0, propre: null } : x))); // version plus ancienne : numérotés à leur prochain passage
const presence = new Map(), reperes = new Map(); // empreinte -> dernier passage, empreinte -> numéro affiché jusqu'à
const numeroLibre = () => { const l = reg('ecrans').map((x) => x.n); let n = 1; while (l.includes(n)) n++; return n; };
const ecranDe = (req) => { const h = court(String(req.headers['x-ecran'] || '')), s = reg('ecrans').find((x) => x.h === h); if (s && !s.n) { const n = numeroLibre(); urne.regler('ecrans', reg('ecrans').map((x) => (x.h === h ? { ...x, n } : x))); return reg('ecrans').find((x) => x.h === h); } return s; };
const autoriser = (secret) => { const h = court(secret); urne.regler('ecrans', [...reg('ecrans'), { h, n: numeroLibre(), propre: null }].slice(-20), { e: 'ecran accepte' }); reperes.set(h, Date.now() + 9000); };
const COMMUNS = (cles) => reg('ecrans').map((x) => { if (!x.propre) return x; const p = { ...x.propre }; for (const k of cles) delete p[k]; return { ...x, propre: Object.keys(p).length ? p : null }; }); // un ordre donné à tous l'emporte sur les réglages à part
const etatEcran = (req, moi) => {
  const t = Date.now(), w = Math.floor(t / PAS), rev = revele(t), su = reg('suspens');
  const base = ADRESSE || `http://${req.headers.host}`;
  const o = { ...JSON.parse(etatPublic()), t, ecran: { ...reg('ecran'), ...moi.propre }, complet: complet(), num: moi.n, ...(reperes.get(moi.h) > t && { repere: 1 }), total: urne.nVotants, scelles: urne.scelles, lien: reg('qr') ? `${base}/?s=${cleSalle(w)}` : null, revele: rev, ...(su && t < su.t && { suspens: su }) };
  delete o.gagnants;
  if (complet()) for (const c of CATS) o[c] = IDS[c].map((id) => ({ id, nom: reg('nomines')[id].nom, photo: reg('nomines')[id].photo, ...(reg('nomines')[id].large && { large: reg('nomines')[id].large, cadre: reg('nomines')[id].cadre, ...(reg('nomines')[id].deux && { deux: 1 }) }) })); // les dix cartes prêtes, la salle peut les montrer avant l'ouverture ; les téléphones, non
  if (rev >= 1) o.gagnants = { roi: gagnant('roi'), ...(rev >= 2 ? { reine: gagnant('reine') } : {}) };
  return o;
};
Object.assign(api, {
  async 'GET /api/ecran'(req, res) { const moi = ecranDe(req); if (!moi) return json(res, 401, { erreur: 'ecran' }); presence.set(moi.h, Date.now()); return json(res, 200, etatEcran(req, moi)); },
  async 'POST /api/e'(req, res) { const c = String(JSON.parse(await corps(req)).code); return admin(req) && /^\d{4}$/.test(c) ? json(res, 200, { ou: '/panneau?code=' + c }) : json(res, 401, { erreur: 'entrer' }); }, // le chemin du panneau ne sort que pour lui
  async 'POST /api/ecran/demander'(req, res, ip) {
    if (trop('d' + reseau(ip), 60, 600000)) return json(res, 429, { erreur: 'attendre' });
    for (const [k, v] of enAttente) if (Date.now() - v.t > 900000) enAttente.delete(k);
    while (enAttente.size >= 400) enAttente.delete(enAttente.keys().next().value); // un inconnu ne peut pas bloquer l'arrivée d'une vraie télé
    let code; do code = String(1000 + randomBytes(2).readUInt16BE() % 9000); while (enAttente.has(code));
    const secret = randomBytes(24).toString('base64url'); if (admin(req)) { autoriser(secret); return json(res, 200, { secret }); } // le navigateur du panneau n'a pas besoin de code
    enAttente.set(code, { secret, t: Date.now() });
    json(res, 200, { code, secret });
  },
});

// Retire d'un JPEG tout ce qui n'est pas l'image : Exif, XMP, IPTC, commentaires (Safari en remet tout seul).
const nettoyer = (b) => {
  if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
  const l = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xFF) return null;
    const m = b[i + 1]; if (m === 0xDA) { l.push(b.subarray(i)); return Buffer.concat(l); }
    const n = 2 + b.readUInt16BE(i + 2); if (!((m >= 0xE1 && m <= 0xEF && m !== 0xE2 && m !== 0xEE) || m === 0xFE)) l.push(b.subarray(i, i + n)); i += n;
  }
  return null;
};

/* ── Panneau ── */
const alertes = () => {
  const l = [];
  for (const [g, x] of urne.groupes) {
    if (x.n < 5) continue;
    const top = Object.entries(x.voix).sort((a, b) => b[1] - a[1])[0]; if (!top) continue;
    const part = top[1] / x.n, rythme = (x.fin - x.deb) / Math.max(1, x.n - 1) / 1000;
    if (part >= .85 && rythme < 90) l.push({ g, n: x.n, pour: top[0], voix: top[1], rythme: Math.round(rythme), salle: x.salle, ecarte: reg('ecartes').includes(g) });
  }
  return l.sort((a, b) => b.n - a.n).slice(0, 40);
};
// Votes par minute sur la dernière heure, tirés de l'urne : rien ne se perd au redémarrage
let rT = 0, rV = [];
const rythme = () => { const t = Date.now(); if (t - rT > 5000) { rT = t; rV = Array(60).fill(0); const m = Math.floor(t / 60000); for (const v of urne.votants.values()) { const i = 59 - (m - Math.floor(v.t / 60000)); if (i >= 0 && i < 60) rV[i]++; } } return rV; };
// Ce que voient les organisateurs : les tendances, et rien qui permette de voter, de régler ou d'autoriser
const etatLecteur = () => ({
  t: Date.now(), phase: phase(), debut: reg('debut'), fin: reg('fin'), calcul: reg('calcul'), revele: reg('revele'), ecran: reg('ecran'), complet: complet(), aQR: !!reg('qr'), suspens: reg('suspens'), ...(ESSAI && { essai: 1 }),
  nomines: Object.fromEntries([...IDS.reine, ...IDS.roi].map((i) => [i, reg('nomines')[i] ?? {}])),
  votants: urne.nVotants, scelles: urne.scelles, salle: urne.nSalle, net: urne.nVotants - urne.nSalle,
  resultats: Object.fromEntries(CATS.map((c) => [c, classement(urne.totaux, prets(c), reg('calcul'))])), minutes: rythme(),
});
const etatPanneau = (req) => ({
  ...etatLecteur(), fonds: reg('fonds'), capacite: reg('capacite'), ouvertUneFois: reg('ouvertUneFois'),
  alertes: alertes(), attente: [...enAttente.keys()], ecrans: reg('ecrans').filter((x) => x.n).sort((a, b) => a.n - b.n).map((x) => ({ n: x.n, la: Date.now() - (presence.get(x.h) ?? 0) < 9000, propre: x.propre })), robots: !!ENV.TURNSTILE_SECRET, lien: (ADRESSE || `http://${req.headers.host}`) + '/',
  abonnes: urne.nAbonnes, annonces: reg('annonces').slice(-8).reverse(), gagnants: revele() >= 2 ? CATS.map((c) => gagnant(c)) : null,
  manque: manque(), qr: reg('qr'), lienQR: reg('qr') ? `${ADRESSE || `http://${req.headers.host}`}/?s=${cleSalle(Math.floor(Date.now() / PAS))}` : null,
});
const sansQR = () => { urne.regler('qr', null, { e: 'qr retire' }); if (reg('ecran').mode === 'qr') urne.regler('ecran', { ...reg('ecran'), mode: 'accueil', t0: Date.now() }); };
// À l'heure prévue, dès que les dix cartes sont là, le vote s'ouvre seul : on verrouille alors le calcul et les candidats. Ouvert en retard, il garde sa durée.
const veiller = () => {
  const t = Date.now(), d = reg('debut'); if (!d || t < d || reg('ouvertUneFois') || reg('revele') || !complet()) return;
  if (t - d > 3000) { if (reg('fin')) urne.regler('fin', reg('fin') + t - d); urne.regler('debut', t); }
  urne.regler('ouvertUneFois', true, { e: 'ouverture', debut: reg('debut'), fin: reg('fin') }); change();
};
setInterval(veiller, 500).unref();
// La révélation, d'un même geste sur tous les écrans
const devoiler = (n) => {
  const s = n > reg('revele') && reg('ecran').suspens; // le rideau se ferme (2,6 s), puis on compte
  tousEcrans({ mode: 'resultat', rideau: false });
  urne.regler('suspens', s ? { n, s, t: Date.now() + 2600 + s * 1000 } : null);
  urne.regler('revele', n, { e: 'reveler', n, reine: n > 1 ? gagnant('reine') : null, roi: n ? gagnant('roi') : null }); change();
};
const tousEcrans = (x) => { urne.regler('ecran', { ...reg('ecran'), ...x, t0: Date.now() }); urne.regler('ecrans', COMMUNS([...Object.keys(x), 't0'])); };
/* ── Simulation de la soirée (version de test) ── */
const simu = [], plusTard = (ms, f) => simu.push(setTimeout(() => { try { f(); } catch (x) { console.error('simulation', x.message); } }, ms));
if (ESSAI && complet() && !reg('modeles')) urne.regler('modeles', reg('nomines')); // les dix personnages d'essai, pour pouvoir les remettre
const voteFictif = async () => {
  const id = 'essai-' + randomBytes(9).toString('base64url'), grp = randomBytes(6).toString('hex'), salle = Math.random() < .6 ? 1 : 0, au = () => 1 + Math.floor(Math.random() ** 1.7 * PLACES);
  for (const c of CATS) await urne.deposer({ id, grp, salle, cat: c, choix: `${c}-${au()}` }); await urne.deposer({ id, sceller: true });
};
const rouvrir = (t) => { urne.regler('suspens', null); urne.regler('revele', 0); urne.regler('fin', Math.max(t + 86400000, Date.parse('2026-12-31T23:59:00Z'))); urne.regler('debut', Math.min(reg('debut') || t, t) - 60000); urne.regler('ouvertUneFois', true); if (!reg('qr')) urne.regler('qr', t); };
const SIMU = {
  ouverture(t) { rouvrir(t); urne.regler('ouvertUneFois', false); urne.regler('debut', t + 20000); tousEcrans({ mode: 'attente', rideau: false }); plusTard(20600, () => tousEcrans({ mode: 'auto' })); },
  votes(t) { rouvrir(t); tousEcrans({ mode: 'direct', rideau: false }); for (let i = 0; i < 24; i++) plusTard(3500 + i * 1100 + Math.random() * 700, () => voteFictif().catch(() => {})); },
  fin(t) { rouvrir(t); urne.regler('fin', t + 60000); tousEcrans({ mode: 'fin', rideau: false }); },
  async gagnants(t) { rouvrir(t); if (urne.scelles < 12) await Promise.all(Array.from({ length: 12 }, voteFictif)); urne.regler('fin', Date.now() - 1); devoiler(1); plusTard(reg('ecran').suspens * 1000 + 12000, () => devoiler(2)); },
  debut(t) { rouvrir(t); tousEcrans({ mode: 'accueil', rideau: false }); },
  personnages() { if (reg('modeles')) { urne.regler('nomines', reg('modeles')); if (!reg('qr')) urne.regler('qr', Date.now()); } },
};
const P = {
  async etat(req, res) { json(res, 200, etatPanneau(req)); },
  async nomine(req, res) {
    const b = JSON.parse(await corps(req)); if (![...IDS.reine, ...IDS.roi].includes(b.id)) return json(res, 400, { erreur: 'place' });
    const n = structuredClone(reg('nomines')); const x = n[b.id] ?? {};
    if (b.retirer) { if (reg('ouvertUneFois')) return json(res, 409, { erreur: 'Le vote a déjà commencé : on ne retire plus un candidat.' }); delete n[b.id]; }
    else { x.nom = String(b.nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 28); if (!x.nom && reg('ouvertUneFois')) return json(res, 409, { erreur: 'Écris le prénom.' }); n[b.id] = x; }
    urne.regler('nomines', n, { e: 'nomine', id: b.id, nom: x.nom ?? null, retire: !!b.retirer });
    if (!complet() && !reg('ouvertUneFois') && reg('qr')) sansQR(); // l'heure prévue reste, le vote attendra les cartes
    veiller(); change(); json(res, 200, etatPanneau(req));
  },
  async photo(req, res, ip, url) {
    const id = url.searchParams.get('id'), b = nettoyer(await corps(req, 1_500_000));
    if (![...IDS.reine, ...IDS.roi].includes(id) || !b) return json(res, 400, { erreur: 'Photo illisible.' });
    const nom = court(b.toString('latin1') + id) + '.jpg'; fs.writeFileSync(path.join(DOSSIER, 'photos', nom), b);
    const n = structuredClone(reg('nomines')), cadre = (url.searchParams.get('large') || '').split(',').map(Number), petite = url.searchParams.get('petite');
    if (petite) { // la version légère, pour les téléphones
      if (!['serree', 'large'].includes(petite) || !(petite === 'large' ? n[id]?.large : n[id]?.photo)) return json(res, 400, { erreur: 'Photo illisible.' });
      n[id][petite === 'large' ? 'pl' : 'p'] = nom;
    } else     if (url.searchParams.has('large')) { // la prise large : la tenue entière, et la place exacte de la prise serrée dedans
      if (!n[id]?.photo || cadre.length !== 3 || !cadre.every(Number.isFinite) || cadre[2] < .15 || cadre[2] > 1 || Math.abs(cadre[0]) > 1 || Math.abs(cadre[1]) > 1) return json(res, 400, { erreur: 'Cadrage illisible.' });
      n[id].large = nom; delete n[id].pl; n[id].cadre = cadre; if (url.searchParams.has('deux')) n[id].deux = 1; else delete n[id].deux; // deux photos différentes
    } else { n[id] = { ...(n[id] ?? { nom: '' }), photo: nom }; delete n[id].p; if (url.searchParams.has('garde') && n[id].large) { n[id].deux = 1; n[id].cadre = [.262, 0, .476]; } else { delete n[id].large; delete n[id].pl; delete n[id].cadre; delete n[id].deux; } }
    urne.regler('nomines', n, { e: 'photo', id, photo: nom }); veiller(); change(); json(res, 200, etatPanneau(req));
  },
  async temps(req, res) {
    const b = JSON.parse(await corps(req)), t = Date.now(), ph = phase();
    if (reg('revele')) return json(res, 409, { erreur: 'Le résultat est déjà révélé.' });
    let { debut, fin } = { debut: reg('debut'), fin: reg('fin') };
    if (b.action === 'programmer') { if (ph === 'ouvert' && +b.debut !== debut) return json(res, 409, { erreur: 'Le vote est déjà ouvert.' }); debut = +b.debut || null; fin = +b.fin || null;
      if (debut && debut <= t && ph !== 'ouvert') { // une heure déjà passée : c'est la prochaine fois qu'il est cette heure-là (minuit choisi avec la date d'hier, par exemple)
        if (t - debut < 600000) return json(res, 400, { erreur: 'Cette heure vient de passer. Choisis une heure à venir.' });
        const k = Math.ceil((t - debut) / 86400000) * 86400000; debut += k; if (fin && fin <= debut) fin += k;
      }
      if (fin && (!debut || fin <= debut)) return json(res, 400, { erreur: 'La fin doit venir après le début.' }); }
    else if (b.action === 'ouvrir') { debut = t; fin = t + 60000 * Math.min(600, Math.max(1, +b.minutes || 45)); }
    else if (b.action === 'fermer') { if (ph !== 'ouvert') return json(res, 409, { erreur: 'Le vote n\'est pas ouvert.' }); fin = t; }
    else if (b.action === 'prolonger') { if (!debut) return json(res, 409, { erreur: 'Le vote n\'a pas commencé.' }); fin = Math.max(t, fin || t) + 60000 * Math.min(120, Math.max(1, +b.minutes || 5)); }
    else return json(res, 400, { erreur: 'action' });
    if (b.action === 'ouvrir' && !complet()) return json(res, 409, { erreur: manque() });
    urne.regler('fin', fin); urne.regler('debut', debut, { e: 'temps', a: b.action, debut, fin });
    if (b.action === 'programmer' && debut > t) { // l'heure change : le chrono repart sur tous les écrans, rideau ouvert
      const suite = (x) => ({ mode: ['auto', 'duo', 'attente'].includes(x) ? x : 'duo', t0: Date.now(), rideau: false }), c = reg('ecran');
      urne.regler('ecran', { ...c, ...suite(c.mode) }); urne.regler('ecrans', reg('ecrans').map((x) => (x.propre ? { ...x, propre: { ...x.propre, ...suite(x.propre.mode ?? c.mode) } } : x)));
    }
    veiller(); change(); json(res, 200, etatPanneau(req));
  },
  async qr(req, res) {
    const b = JSON.parse(await corps(req));
    if (b.action !== 'generer') return json(res, 400, { erreur: 'action' });
    if (!complet()) return json(res, 409, { erreur: manque() });
    if (!reg('qr')) urne.regler('qr', Date.now(), { e: 'qr genere' });
    json(res, 200, etatPanneau(req));
  },
  async calcul(req, res) {
    const b = JSON.parse(await corps(req)); if (reg('ouvertUneFois')) return json(res, 409, { erreur: 'Le calcul est verrouillé depuis l\'ouverture du vote.' });
    const c = { mode: b.mode === 'simple' ? 'simple' : 'poids', salle: Math.min(100, Math.max(0, Math.round(+b.salle || 0))) };
    urne.regler('calcul', c, { e: 'calcul', ...c }); json(res, 200, etatPanneau(req));
  },
  async ecran(req, res) {
    const b = JSON.parse(await corps(req)), e = {}, un = b.cible ? reg('ecrans').find((x) => x.n === b.cible) : null; // e : seulement ce qui change
    if (b.cible && !un) return json(res, 404, { erreur: 'Cet écran n\'est plus dans la liste.' });
    if (un && b.reperer) { reperes.set(un.h, Date.now() + 9000); return json(res, 200, etatPanneau(req)); }
    if (un && b.oublier) { urne.regler('ecrans', reg('ecrans').filter((x) => x !== un), { e: 'ecran oublie' }); return json(res, 200, etatPanneau(req)); }
    if (un && b.suivre) { urne.regler('ecrans', reg('ecrans').map((x) => (x === un ? { ...x, propre: null } : x))); return json(res, 200, etatPanneau(req)); }
    if (!complet() && !reg('ouvertUneFois') && b.mode === 'attente' && !(reg('debut') > Date.now())) return json(res, 409, { erreur: 'Programme d\'abord l\'heure d\'ouverture du vote.' });
    if (!complet() && !reg('ouvertUneFois') && b.mode && !['accueil', 'bienvenue', 'duo', 'auto', 'mire', ...(reg('debut') > Date.now() ? ['attente'] : [])].includes(b.mode)) return json(res, 409, { erreur: manque() + ' D\'ici là, les écrans montrent la bienvenue, le titre du gala ou le compte à rebours.' });
    if (['accueil', 'bienvenue', 'attente', 'duo', 'reines', 'rois', 'portraits', 'qr', 'direct', 'fin', 'auto', 'resultat', 'mire'].includes(b.mode)) { e.mode = b.mode; e.t0 = Date.now(); }
    if (['tous', ...CATS, ...IDS.reine, ...IDS.roi].includes(b.qui)) e.qui = b.qui;
    if (b.mode === 'qr' && !reg('qr')) return json(res, 409, { erreur: manque() || 'Génère d\'abord le QR code.' });
    if (b.qr) e.qr = Math.min(120, Math.max(8, +b.qr)); if (b.cartes) e.cartes = Math.min(90, Math.max(8, +b.cartes));
    const TOUS = ['noir', 'rideau', 'damas', 'marbre', ...reg('fonds')];
    if (TOUS.includes(b.fond)) { e.fond = b.fond; e.ronde = []; }
    if (Array.isArray(b.ronde)) { const l = [...new Set(b.ronde)].filter((x) => TOUS.includes(x)); if (l.length > 1) { e.ronde = l; e.fond = l[0]; } } // les fonds qui alternent
    if (Number.isFinite(b.voile)) e.voile = Math.min(85, Math.max(0, Math.round(b.voile)));
    if ([1.5, 3, 5].includes(b.fondu)) e.fondu = b.fondu; if ([0, 2, 3, 5].includes(b.marge)) e.marge = b.marge; if ([0, 5, 10].includes(b.suspens)) e.suspens = b.suspens;
    if (typeof b.rideau === 'boolean') e.rideau = b.rideau;
    if (e.suspens !== undefined) { urne.regler('ecran', { ...reg('ecran'), suspens: e.suspens }); delete e.suspens; } // le suspense est le même partout
    const cles = Object.keys(e); if (!cles.length) return json(res, 200, etatPanneau(req));
    if (un) urne.regler('ecrans', reg('ecrans').map((x) => (x.n === un.n ? { ...x, propre: { ...x.propre, ...e } } : x)));
    else { urne.regler('ecran', { ...reg('ecran'), ...e }); urne.regler('ecrans', COMMUNS(cles)); }
    json(res, 200, etatPanneau(req));
  },
  // Les images de fond ajoutées par le panneau : huit au plus, nettoyées de leurs métadonnées comme les photos
  async fond(req, res, ip, url) {
    const l = reg('fonds'), oter = url.searchParams.get('retirer');
    if (oter) {
      if (!l.includes(oter)) return json(res, 404, { erreur: 'Ce fond n\'existe plus.' });
      urne.regler('fonds', l.filter((x) => x !== oter), { e: 'fond retire' }); const sans = (x) => { if (!x?.ronde?.includes(oter)) return x; const r = x.ronde.filter((y) => y !== oter); return { ...x, ronde: r.length > 1 ? r : [], fond: r[0] }; }; urne.regler('ecran', sans(reg('ecran'))); urne.regler('ecrans', reg('ecrans').map((x) => ({ ...x, propre: sans(x.propre) }))); if (reg('ecran').fond === oter) urne.regler('ecran', { ...reg('ecran'), fond: 'noir' });
      urne.regler('ecrans', reg('ecrans').map((x) => (x.propre?.fond === oter ? { ...x, propre: { ...x.propre, fond: 'noir' } } : x)));
      if (!Object.values(reg('nomines')).some((x) => x.photo === oter || x.large === oter)) fs.rmSync(path.join(DOSSIER, 'photos', oter), { force: true });
      return json(res, 200, etatPanneau(req));
    }
    if (l.length >= 8) return json(res, 409, { erreur: 'Huit images au maximum. Retires-en une.' });
    const b = nettoyer(await corps(req, 5_000_000)); if (!b) return json(res, 400, { erreur: 'Image illisible.' });
    const nom = court(b.toString('latin1') + 'fond') + '.jpg'; fs.writeFileSync(path.join(DOSSIER, 'photos', nom), b);
    urne.regler('fonds', [...l.filter((x) => x !== nom), nom], { e: 'fond', fond: nom }); const c = +url.searchParams.get('cible');
    if (c) urne.regler('ecrans', reg('ecrans').map((x) => (x.n === c ? { ...x, propre: { ...x.propre, fond: nom, ronde: [] } } : x))); else { urne.regler('ecran', { ...reg('ecran'), fond: nom, ronde: [] }); urne.regler('ecrans', COMMUNS(['fond', 'ronde'])); }
    json(res, 200, etatPanneau(req));
  },
  async accepter(req, res) {
    const b = JSON.parse(await corps(req)), a = enAttente.get(String(b.code)); if (!a) return json(res, 404, { erreur: `Code inconnu ici. Le panneau et l'écran doivent être sur la même adresse. Ici, c'est ${req.headers.host}.` });
    enAttente.delete(String(b.code)); autoriser(a.secret); json(res, 200, { ...etatPanneau(req), nouveau: reg('ecrans').at(-1).n });
  },
  async reveler(req, res) {
    const b = JSON.parse(await corps(req)), n = +b.etape; if (!['clos', 'revele'].includes(phase())) return json(res, 409, { erreur: 'Ferme d\'abord le vote.' });
    if (![0, 1, 2].includes(n)) return json(res, 400, { erreur: 'etape' });
    if (n) for (const c of CATS) { const k = classement(urne.totaux, prets(c), reg('calcul')); if (!(k.S + k.N)) return json(res, 409, { erreur: 'Aucun vote à révéler.' }); }
    devoiler(n); json(res, 200, etatPanneau(req));
  },
  // Version de test seulement : jouer chaque moment de la soirée sans attendre
  async simuler(req, res) {
    if (!ESSAI) return json(res, 404, { erreur: 'Réservé à la version de test.' });
    const b = JSON.parse(await corps(req)); if (b.quoi !== 'personnages' && !complet()) return json(res, 409, { erreur: manque() });
    if (!Object.hasOwn(SIMU, b.quoi)) return json(res, 400, { erreur: 'action' });
    simu.splice(0).forEach(clearTimeout); await SIMU[b.quoi](Date.now()); change(); json(res, 200, etatPanneau(req));
  },
  async annoncer(req, res) {
    const b = JSON.parse(await corps(req)), der = reg('annonces').at(-1); if (der && !der.fini) return json(res, 409, { erreur: 'Un envoi est en cours. Attends qu\'il se termine.' });
    let titre = 'Dakar in December', texte = String(b.texte ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (b.genre === 'resultat') {
      if (phase() !== 'revele') return json(res, 409, { erreur: 'Révèle d\'abord le Roi et la Reine.' });
      const [q, r] = CATS.map((c) => reg('nomines')[gagnant(c)].nom); titre = 'La Reine et le Roi du bal'; texte = `${q} et ${r} sont couronnés. Touchez pour les voir.`;
    } else if (!texte) return json(res, 400, { erreur: 'Écris le message.' });
    const a = { t: Date.now(), genre: b.genre === 'resultat' ? 'resultat' : 'message', titre, texte, total: urne.nAbonnes, ok: 0, parti: 0, echec: 0, fini: false };
    urne.regler('annonces', [...reg('annonces'), a].slice(-30), { e: 'annonce', genre: a.genre, texte, total: a.total }); change(); diffuser(); json(res, 200, etatPanneau(req));
  },
  async ecarter(req, res) {
    const b = JSON.parse(await corps(req)); if (!urne.groupes.has(b.g)) return json(res, 404, { erreur: 'groupe' }); if (reg('revele')) return json(res, 409, { erreur: 'Le résultat est déjà révélé.' });
    const s = new Set(reg('ecartes')); b.oui ? s.add(b.g) : s.delete(b.g);
    urne.regler('ecartes', [...s], { e: b.oui ? 'ecarter' : 'remettre', g: b.g, n: urne.groupes.get(b.g).n }); urne.recompter(); json(res, 200, etatPanneau(req));
  },
  async repartir(req, res) {
    const b = JSON.parse(await corps(req)); if (b.mot !== 'EFFACER') return json(res, 400, { erreur: 'Écris EFFACER pour confirmer.' }); if (phase() === 'ouvert') return json(res, 409, { erreur: 'Ferme d\'abord le vote.' });
    const prevu = !reg('ouvertUneFois') && reg('debut') > Date.now() && [reg('debut'), reg('fin')];
    urne.repartir(); if (prevu) { urne.regler('fin', prevu[1]); urne.regler('debut', prevu[0]); } if (b.cartes) urne.regler('nomines', {}, { e: 'cartes videes' }); sansQR(); change(); json(res, 200, etatPanneau(req));
  },
  async verifier(req, res) { json(res, 200, urne.verifierJournal()); },
};
// Entrée : 8 essais par connexion en dix minutes, 150 pour le monde entier, puis attente. Les sessions déjà ouvertes continuent.
const entrer = (role) => async (req, res, ip) => {
  if (!MDP[role]) return json(res, 503, { erreur: 'Cet accès n\'est pas encore activé.' });
  if (trop(role + reseau(ip), 8, 600000) || trop(role + '*', 150, 600000)) return json(res, 429, { erreur: 'Trop d\'essais. Attends dix minutes.' });
  const b = JSON.parse(await corps(req)); if (!egal(b.mdp ?? '', MDP[role])) { await new Promise((r) => setTimeout(r, 700)); return json(res, 401, { erreur: 'Mot de passe incorrect.' }); }
  seaux.delete(role + reseau(ip)); const t = Date.now() + 36 * 3600000; urne.regler('acces', Date.now(), { e: 'entree ' + role });
  json(res, 200, { ok: true }, { 'Set-Cookie': cookie(role, t + '.' + signe(role[0] + t + court(MDP[role]), 40), 36 * 3600, true) });
};
const sortir = (role) => async (req, res) => json(res, 200, { ok: true }, { 'Set-Cookie': cookie(role, '', 0, true) });
Object.assign(api, {
  'POST /api/p/entrer': entrer('panneau'), 'POST /api/p/sortir': sortir('panneau'), 'POST /api/l/entrer': entrer('lecteur'), 'POST /api/l/sortir': sortir('lecteur'),
  async 'GET /api/l/etat'(req, res) { return passe('lecteur', req) ? json(res, 200, etatLecteur()) : json(res, 401, { erreur: 'entrer' }); },
});

const serveur = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), p = url.pathname, ip = ipDe(req);
    if (p.startsWith('/api/')) {
      if (p === '/api/etat' && req.method === 'GET') return json(res, 200, etatPublic());
      if (p === '/api/sante') return json(res, 200, { ok: true });
      if (req.method === 'POST') { const o = req.headers.origin; if (o && (!URL.canParse(o) || new URL(o).host !== req.headers.host)) return json(res, 403, { erreur: 'origine' }); }
      const f = api[req.method + ' ' + p]; if (f) return await f(req, res, ip);
      const m = p.match(/^\/api\/p\/(\w+)$/);
      if (m && Object.hasOwn(P, m[1])) { if (!admin(req)) return json(res, 401, { erreur: 'entrer' }); if (m[1] !== 'etat' && m[1] !== 'verifier' && req.method !== 'POST') return json(res, 405, { erreur: 'methode' }); return await P[m[1]](req, res, ip, url); }
      return json(res, 404, { erreur: 'introuvable' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (/^\/photos\/[\w-]{16}\.jpg$/.test(p)) {
      const f = path.join(DOSSIER, p); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' }); return fs.createReadStream(f).pipe(res);
    }
    if (!PROD && ROUTES[p]) chargerSite();
    const f = fichiers.get(laPage(p) ?? p); if (!f || (f.html && !laPage(p))) { res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' }); return res.end(); }
    const ae = req.headers['accept-encoding'] || '', enc = f.br && /\bbr\b/.test(ae) ? 'br' : f.gz && /gzip/.test(ae) ? 'gzip' : null;
    const h = { 'Content-Type': f.type, 'Cache-Control': f.html || p === '/sw.js' ? 'no-cache' : 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
    if (enc) h['Content-Encoding'] = enc;
    if (f.html) { h['Content-Security-Policy'] = CSP; h['Referrer-Policy'] = 'no-referrer'; h['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=(), payment=()'; if (p !== '/') h['X-Robots-Tag'] = 'noindex'; }
    if (p.endsWith('.mp3')) { // l'iPhone ne lit un son que s'il peut le demander par morceaux
      const n = f.b.length, g = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); h['Accept-Ranges'] = 'bytes';
      if (g && (g[1] || g[2])) {
        const de = g[1] ? +g[1] : Math.max(0, n - +g[2]), a = g[1] && g[2] ? Math.min(+g[2], n - 1) : n - 1;
        if (de > a) { res.writeHead(416, { 'Content-Range': `bytes */${n}` }); return res.end(); }
        res.writeHead(206, { ...h, 'Content-Range': `bytes ${de}-${a}/${n}`, 'Content-Length': a - de + 1 }); return res.end(req.method === 'HEAD' ? undefined : f.b.subarray(de, a + 1));
      }
      h['Content-Length'] = n;
    }
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : enc === 'br' ? f.br : enc ? f.gz : f.b);
  } catch (e) {
    if (!res.headersSent) json(res, e.code === 413 ? 413 : e instanceof SyntaxError ? 400 : 503, { erreur: 'reessayer' });
    if (!(e instanceof SyntaxError) && e.code !== 413) console.error(e);
  }
});
serveur.keepAliveTimeout = 65000;
serveur.listen(PORT, ENV.HOTE || '127.0.0.1', () => console.log(`Vote prêt : http://localhost:${PORT}`));
const finir = () => { serveur.close(); urne.vider(); urne.db.close(); process.exit(0); };
process.on('SIGTERM', finir); process.on('SIGINT', finir);
