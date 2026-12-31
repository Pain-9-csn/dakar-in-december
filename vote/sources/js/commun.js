'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause = (ms) => new Promise((r) => setTimeout(r, calme ? Math.min(ms, 60) : ms));
/* Une animation finit toujours, même si le téléphone l'interrompt : rien ne reste jamais bloqué. Vieux navigateurs : on passe directement à la dernière image. */
if (!Element.prototype.getAnimations) Element.prototype.getAnimations = function () { return this.__anims || []; };
const anime = (el, k, o) => {
  const duration = calme ? 1 : o.duration, delay = calme ? 0 : o.delay || 0; if (!el.animate) { const { offset, easing, ...fin } = k[k.length - 1]; const avant = {}; for (const c in fin) avant[c] = el.style[c]; Object.assign(el.style, fin); const l = (el.__anims = el.__anims || []), x = { playState: 'running', cancel() { Object.assign(el.style, avant); el.__anims = el.__anims.filter((y) => y !== x); } }; l.unshift(x); return pause(Math.min(duration + delay, 260)); }
  const a = el.animate(k, { fill: 'both', easing: 'cubic-bezier(.22,1,.36,1)', ...o, duration, delay }); (el.__anims = (el.__anims || []).filter((x) => x.playState === 'running')).push(a);
  return Promise.race([new Promise((r) => { a.onfinish = a.oncancel = r; }), new Promise((r) => setTimeout(r, duration + delay + 500))]);
};
const memoire = { lire(k) { try { return localStorage.getItem(k); } catch { return null; } }, ecrire(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const echap = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ROMAIN = ['I', 'II', 'III', 'IV', 'V'];
const COURONNE = {
  roi: '<path d="M7 27 4 10l10.500 7.200L24 4l9.500 13.200L44 10l-3 17z"/><path d="M7.600 30.200h32.800v3.600H7.600z"/><circle cx="24" cy="2.600" r="2.300"/><circle cx="3.600" cy="8.200" r="2.100"/><circle cx="44.400" cy="8.200" r="2.100"/>',
  reine: '<path d="M6 30C6 22 5 16 3.500 11c4 6.500 8.500 6.500 11-1.500C17 17 21 16 24 4.500 27 16 31 17 33.500 9.500c2.500 8 7 8 11 1.500C43 16 42 22 42 30 31 26.500 17 26.500 6 30z"/><path d="M6.600 33.600c11.400-3.300 23.400-3.300 34.800 0" fill="none" stroke="currentColor" stroke-width="1.700"/><circle cx="24" cy="2.800" r="2"/><circle cx="14.500" cy="7.600" r="1.600"/><circle cx="33.500" cy="7.600" r="1.600"/><circle cx="3.400" cy="9.400" r="1.500"/><circle cx="44.600" cy="9.400" r="1.500"/>',
};
const couronne = (c) => `<svg viewBox="0 0 48 36" fill="currentColor" aria-hidden="true">${COURONNE[c]}</svg>`;

/* Défs communes : un seul exemplaire dans la page */
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="or" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9782f"/><stop offset=".28" stop-color="#fbe8b5"/><stop offset=".55" stop-color="#c79a4b"/><stop offset=".8" stop-color="#f5dfa6"/><stop offset="1" stop-color="#a9782f"/></linearGradient>
  <symbol id="cadre" viewBox="0 0 500 700"><g fill="none" stroke="url(#or)">
    <rect x="15" y="15" width="470" height="670" rx="16" stroke-width="2.600"/>
    <path stroke-width="1.300" d="M46 25H454a21 21 0 0 0 21 21V654a21 21 0 0 0-21 21H46a21 21 0 0 0-21-21V46A21 21 0 0 0 46 25Z"/></g>
    <g fill="url(#or)"><path d="M250 8l7 7-7 7-7-7zM250 678l7 7-7 7-7-7z"/></g></symbol>
</defs></svg>`);
const CADRE = '<svg class="cadre" viewBox="0 0 500 700" aria-hidden="true"><use href="#cadre"/></svg>';

/* Page de vote : carte haute, la photo entière (5 x 7) en haut, le nom dans son bandeau, rien sur la tenue */
const HAUTE = document.body.classList.contains('haute');
const CADRE_H = `<svg class="cadre" viewBox="0 0 500 800" aria-hidden="true"><g fill="none" stroke="url(#or)"><rect x="9" y="9" width="482" height="782" rx="15" stroke-width="3"/><path d="M9 700H491" stroke-width="2.400"/></g><path d="M250 690l10 10-10 10-10-10z" fill="url(#or)"/></svg>`;
const CADRE_DOS = '<svg class="cadre" viewBox="0 0 500 800" aria-hidden="true"><g fill="none" stroke="url(#or)"><rect x="15" y="15" width="470" height="770" rx="16" stroke-width="2.600"/><rect x="26" y="26" width="448" height="748" rx="10" stroke-width="1.300"/></g></svg>';
function carteHaute(c, n, cachee) {
  const cat = n.id.split('-')[0];
  return `<${c} class="carte${cachee || !n.photo ? ' cachee' : ''}" data-id="${n.id}"${n.large ? ` data-large="${echap(n.large)}" data-cadre="${n.cadre.join()}"${n.deux ? ' data-deux="1"' : ''}` : ''}><span class="halo"></span><span class="tourne"><span class="face">${n.photo ? `<img src="/photos/${n.photo}" alt="" width="900" height="1260" draggable="false" decoding="async"><span class="eclat"><i></i></span>${CADRE_H}<span class="nom"><i>${cat === 'reine' ? 'Reine' : 'Roi'}</i><strong class="${n.nom.length > 11 ? 'long' : ''}">${echap(n.nom)}</strong></span>` : ''}</span><span class="dos">${CADRE_DOS}<span class="medaillon"><img src="/assets/relief-${cat}.webp?v=1" alt="" width="288" height="216" draggable="false"></span></span></span><span class="voile"></span></${c}>`;
}
function carte(c, n, cachee) {
  if (HAUTE) return carteHaute(c, n, cachee);
  const cat = n.id.split('-')[0], i = +n.id.split('-')[1] - 1;
  const face = n.photo ? `<img src="/photos/${n.photo}" alt="" draggable="false" decoding="async">${CADRE}<span class="rang">${couronne(cat)}<b>${ROMAIN[i]}</b></span><span class="nom"><i>${cat === 'reine' ? 'Reine' : 'Roi'}</i><strong class="${n.nom.length > 11 ? 'long' : ''}">${echap(n.nom)}</strong></span>` : '';
  return `<${c} class="carte${cachee || !n.photo ? ' cachee' : ''}" data-id="${n.id}"${n.large ? ` data-large="${echap(n.large)}" data-cadre="${n.cadre.join()}"${n.deux ? ' data-deux="1"' : ''}` : ''}><span class="tourne"><span class="face">${face}</span><span class="dos">${CADRE}<span class="medaillon"><img src="/assets/relief-${cat}.webp?v=1" alt="" width="288" height="216" draggable="false"></span></span></span></${c}>`;
}

/* ── Les deux prises : le visage, puis la caméra recule et montre toute la tenue. La prise serrée est nette et posée à sa place exacte dans la large : les deux bougent ensemble ── */
function preparerPrise(k) {
  if (!k.dataset.large) return Promise.resolve(false); if (k.__prise) return k.__prise;
  const pres = k.querySelector('.face img'), [x, y, z] = k.dataset.cadre.split(',').map(Number), loin = new Image(); loin.alt = ''; loin.draggable = false; loin.src = '/photos/' + k.dataset.large;
  k.__recul = (oui) => { loin.style.transform = oui ? 'translate(0%,0%) scale(1)' : `translate(${-x / z * 100}%,${-y / z * 100}%) scale(${1 / z})`; pres.style.transform = k.dataset.deux ? 'none' : oui ? `translate(${x * 100}%,${y * 100}%) scale(${z})` : 'translate(0%,0%) scale(1)'; k.classList.toggle('recul', oui); };
  const charge = loin.decode ? loin.decode() : new Promise((ok, non) => { loin.onload = ok; loin.onerror = non; });
  return (k.__prise = charge.then(() => { const p = document.createElement('span'); p.className = k.dataset.deux ? 'prise deux' : 'prise'; k.__recul(false); pres.before(p); p.append(loin, pres); return true; }).catch(() => { k.__prise = null; return false; }));
}
// Joue une fois : une seconde sur le visage, recul rapide, cinq secondes sur la tenue, puis retour au visage, et on n'y touche plus. Rend de quoi arrêter
function respirer(cartes, o) {
  let vie = true, t = 0; const pas = o.pas || 0, vague = (oui) => cartes.forEach((k, i) => setTimeout(() => k.__recul && k.querySelector('.prise') && (vie || !oui) && k.__recul(oui), i * pas));
  const leger = (oui) => cartes.forEach((k) => k.classList.toggle('joue', oui)), fin = () => { vie = false; clearTimeout(t); vague(false); setTimeout(() => leger(false), 1100 + pas * cartes.length); };
  let vues = 0; const pret = Promise.all(cartes.map(preparerPrise));
  (function voir() { if (!vie) return; if (cartes.some((k) => k.classList.contains('cachee'))) { vues = 1; t = setTimeout(voir, 80); return; } const d = Date.now(), attente = o.debut + (vues ? 800 : 0); // le temps que la carte finisse de se retourner
    pret.then((l) => { if (!vie || !l.some(Boolean)) return; leger(true); t = setTimeout(() => { vague(true); t = setTimeout(fin, 900 + o.large + pas * cartes.length); }, Math.max(120, attente - (Date.now() - d))); }); })();
  return () => vie && fin();
}

/* ── L'enveloppe et le sceau des invitations, en images tirées de leur dessin (sources/papier.mjs) ── */
const image = (n, k = '') => `<img src="/assets/${n}.webp" alt="" class="${k}" draggable="false">`;
function enveloppe(classe = '') {
  return `<div class="enveloppe ${classe}"><div class="env-ombre"></div><div class="env-fond"></div><div class="dedans-cartes"></div>${image('poche-rouge', 'env-poche')}
  <div class="rabat">${image('rabat-rouge')}${image('rabat-dedans-rouge', 'dedans')}</div>
  <button class="sceau" type="button">${['entier', 'moitie g', 'moitie d'].map((k) => `<span class="${k}">${image('sceau')}</span>`).join('')}</button></div>`;
}
/* ── Feuilles d'or ── */
function pluieOr(cv, n = 90) {
  if (calme) return () => {};
  const x = cv.getContext('2d'), d = Math.min(2, devicePixelRatio || 1); let L, H, vie = true;
  const taille = () => { L = cv.width = cv.clientWidth * d; H = cv.height = cv.clientHeight * d; }; taille(); addEventListener('resize', taille);
  const P = Array.from({ length: n }, () => ({ x: Math.random(), y: -Math.random() * 1.2, s: (2 + Math.random() * 6) * d, v: .0009 + Math.random() * .0017, a: Math.random() * 6, r: .02 + Math.random() * .05, c: ['#fbe8b5', '#d9ae5e', '#a9782f', '#f3d796'][Math.random() * 4 | 0] }));
  (function f() { if (!vie) return; x.clearRect(0, 0, L, H); for (const p of P) { p.y += p.v; p.a += p.r; if (p.y > 1.05) { p.y = -.05; p.x = Math.random(); } x.save(); x.translate((p.x + Math.sin(p.a * .6) * .012) * L, p.y * H); x.rotate(p.a); x.scale(1, Math.abs(Math.cos(p.a * 1.7)) + .12); x.fillStyle = p.c; x.globalAlpha = .9; x.fillRect(-p.s, -p.s * .6, p.s * 2, p.s * 1.2); x.restore(); } requestAnimationFrame(f); })();
  return () => { vie = false; removeEventListener('resize', taille); x.clearRect(0, 0, L, H); };
}
const duree = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = s / 3600 | 0, m = (s % 3600) / 60 | 0, z = (n) => String(n).padStart(2, '0'); return h ? `${h} h ${z(m)}` : `${z(m)}:${z(s % 60)}`; };
