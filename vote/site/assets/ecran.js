'use strict';
(() => {
  let meilleur = Infinity, secret = memoire.lire('ecran-secret') || '', etat = null, decal = 0, vue = null, sigC = '', sigQ = '', revele = -1, stop = null, ratés = 0, tCode = 0, tLire = 0, gel = false, phaseVue = null, fiche = '';
  const LISTE = ['code', ...Object.keys(VUES)], maintenant = () => Date.now() + decal, racine = document.documentElement.style;
  const fondu = () => (etat?.ecran.fondu || 3) * 1000;

  /* ── Changer d'image ── */
  function montrer(v) {
    if (v === vue) return; const avant = vue; vue = v; $('#v-' + v).classList.remove('repete'); for (const x of LISTE) $('#v-' + x).classList.toggle('la', x === v);
    const f = $('.faisceau'), aDroite = v === 'qr' || v === 'fin'; f.style.opacity = { qr: .3, fin: .3, accueil: .8, bienvenue: .8, resultat: 1, portraits: .45 }[v] ?? .6; f.style.transform = `translateX(calc(-50% + ${aDroite ? '24vw' : v === 'portraits' ? '-20vw' : '0px'})) scaleX(var(--ec, 1))`;
    souffler(null); if ((v === 'reines' || v === 'rois') && avant !== v) { souffler(v, 1000); // les cartes se retournent l'une après l'autre
      const k = $$(`#v-${v} .carte`); k.forEach((c) => c.classList.add('cachee')); setTimeout(() => k.forEach((c, i) => setTimeout(() => c.querySelector('img') && c.classList.remove('cachee'), i * 420)), fondu() * .55);
    }
    if (v === 'attente') { sigT = ''; rebours(); const k = $$('.temps-c'); k.forEach((c) => c.classList.add('cachee')); setTimeout(() => k.forEach((c, i) => setTimeout(() => c.classList.remove('cachee'), i * 320)), fondu() * .6); }
    if (v === 'direct') { recu = affiche = etat.scelles; ecrireVotes(); }
  }
  const candidats = () => surAffiche([...etat.reine, ...etat.roi].filter((n) => n.photo), etat.ecran);
  function cartes() {
    const s = JSON.stringify([etat.reine, etat.roi]); if (s === sigC) return; sigC = s;
    for (const [v, c] of [['reines', 'reine'], ['rois', 'roi']]) { const l = etat[c].filter((n) => n.photo), r = $(`#v-${v} .rangee`); r.innerHTML = (l.length && l.length < 5 && etat.complet ? l : etat[c]).map((n) => carteHaute('div', n, vue !== v)).join(''); r.classList.toggle('quatre', r.children.length < 5); } if (vue === 'reines' || vue === 'rois') souffler(vue, 1000); setTimeout(repeter, 700);
  }
  let souffle = null; // les cartes à l'écran respirent en vague, de gauche à droite : le visage, puis la tenue
  function souffler(v, debut) { souffle?.(); souffle = v ? respirer($$(`#v-${v} .carte`).filter((c) => c.dataset.large), { debut, large: 5000, pas: 110 }) : null; }
  // Répétition invisible : dès que les photos sont là, les cartes se retournent une fois, presque transparentes, sous l'image en cours. La télé a tout préparé avant la vraie arrivée
  let tRep = 0;
  function repeter() {
    const moi = ++tRep, suite = (l) => { const v = l.shift(); if (!v || moi !== tRep) return; const z = $('#v-' + v), k = $$('.carte', z).filter((c) => c.querySelector('.face img')); if (vue === v || !k.length) return suite(l);
      Promise.all([...$$('img', z).map((i) => i.decode().catch(() => {})), ...k.map(preparerPrise)]).then(() => { if (moi !== tRep || vue === v) return suite(l); z.classList.add('repete'); setTimeout(() => vue !== v && k.forEach((c) => c.classList.remove('cachee')), 80); setTimeout(() => { if (vue !== v) { z.classList.remove('repete'); k.forEach((c) => c.classList.add('cachee')); } suite(l); }, 1300); }); };
    suite(['reines', 'rois']);
  }
  function portrait(i) {
    const l = candidats(), n = l[i % l.length]; if (!n) return; const sig = n.id + n.photo + n.nom; if (sig === fiche) return; fiche = sig;
    const t = document.createElement('div'), mots = Math.max(...n.nom.split(/[\s-]+/).map((x) => x.length)); t.className = 'fiche'; t.style.setProperty('--t', `calc(var(--u)*${Math.min(9, 54 / Math.max(4, mots), 20 / n.nom.split(/[\s-]+/).length).toFixed(2)})`);
    t.innerHTML = carte('div', n) + `<div class="qui"><i class="dore">${n.id.startsWith('reine') ? 'Reine' : 'Roi'}</i><strong>${echap(n.nom)}</strong></div>`;
    const v = $('#v-portraits'), vieux = [...v.children]; v.append(t); const gros = t.querySelector('.carte'); Promise.all([t.querySelector('img').decode().catch(() => {}), Promise.race([preparerPrise(gros), new Promise((r) => setTimeout(r, 1500))])]).then(() => { if (n.large) setTimeout(() => gros.querySelector('.prise') && gros.__recul(true), fondu() * .55 + 1000); t.offsetWidth; t.classList.add('la'); vieux.forEach((x) => { x.classList.remove('la'); setTimeout(() => x.remove(), fondu()); }); });
  }
  function qr() { if (!etat.lien || etat.lien === sigQ) return; sigQ = etat.lien; const s = qrSVG(etat.lien, '#14100a'); $$('.qr:not(#c-qr)').forEach((q) => (q.innerHTML = s)); }

  /* ── Vote en direct : une enveloppe par vote scellé ; si tout le monde vote en même temps, elles se suivent plus vite et le total reste juste ── */
  let recu = 0, affiche = 0, enVol = 0, prochaine = 0;
  const ecrireVotes = () => { $('#d-n').textContent = affiche.toLocaleString('fr-FR'); $('#d-mot').textContent = affiche > 1 ? 'votes dans l\'urne' : 'vote dans l\'urne'; };
  function deposer() {
    if (vue !== 'direct' || !etat) return; if (etat.scelles < recu) { recu = affiche = etat.scelles; ecrireVotes(); return; }
    const reste = etat.scelles - recu; if (!reste || enVol > 2 || Date.now() < prochaine) return;
    const lot = reste > 12 ? Math.ceil(reste / 8) : 1, d = reste > 4 ? 1500 : 2300; recu += lot; enVol++; prochaine = Date.now() + d * .42;
    const e = document.createElement('img'); e.src = '/assets/enveloppe.webp?v=2'; e.alt = ''; $('.chute').append(e);
    const biais = (Math.random() - .5) * 7;
    anime(e, [{ transform: `translateY(-125%) rotate(${biais}deg) scale(1.12)`, opacity: 0, easing: 'cubic-bezier(.22,1,.36,1)' }, { transform: `translateY(-34%) rotate(${biais / 3}deg) scale(1.04)`, opacity: 1, offset: .46, easing: 'cubic-bezier(.45,0,.75,.4)' }, { transform: 'translateY(-14%) rotate(0deg) scale(1)', opacity: 1, offset: .62, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: 'translateY(108%) rotate(0deg) scale(1)', opacity: 1 }], { duration: d })
      .then(() => { e.remove(); enVol--; affiche = Math.min(affiche + lot, recu); ecrireVotes(); anime($('.urne'), [{ transform: 'none' }, { transform: 'translateY(.35%)' }, { transform: 'none' }], { duration: 160 }); });
  }
  setInterval(deposer, 120);

  /* ── Le fond choisi dans le panneau ── */
  // Un seul fond, ou plusieurs qui alternent : tous les écrans changent au même instant, le suivant est préparé d'avance pour que le fondu ne saccade pas
  const RONDE = 20000, poses = new Map(); let fondLa = '';
  const srcFond = (f) => (/^[\w-]{16}\.jpg$/.test(f) ? `/photos/${f}` : `/assets/fond-${f}.webp?v=2`);
  function poserFond(f) {
    if (f === 'noir') return Promise.resolve(null); if (poses.has(f)) return poses.get(f);
    const i = new Image(); i.src = srcFond(f); const p = i.decode().then(() => { const d = document.createElement('div'); d.style.backgroundImage = `url("${srcFond(f)}")`; $('#fonds').append(d); d.offsetWidth; return d; }); poses.set(f, p); p.catch(() => poses.delete(f)); return p;
  }
  function fond() {
    const e = etat.ecran, l = e.ronde?.length > 1 ? e.ronde : null, k = Math.floor(maintenant() / RONDE), f = l ? l[k % l.length] : e.fond, suivant = l && l[(k + 1) % l.length], perso = srcFond(f)[1] === 'p';
    racine.setProperty('--f', e.fondu + 's'); racine.setProperty('--m', 1 - e.marge / 50); racine.setProperty('--voile', e.voile / 100);
    if (f !== fondLa) { fondLa = f; poserFond(f).then((d) => { if (fondLa !== f) return; d?.classList.toggle('photo', perso); d?.classList.add('la'); for (const [g, p] of poses) if (g !== f) p.then((x) => { x.classList.remove('la'); setTimeout(() => { if (fondLa !== g && prochain !== g && poses.get(g) === p) { poses.delete(g); x.remove(); } }, 2300); }).catch(() => {}); document.body.classList.toggle('f-rideau', f === 'rideau'); document.body.classList.toggle('f-image', perso); }).catch(() => { if (fondLa === f) fondLa = ''; }); }
    prochain = suivant; if (suivant && suivant !== f && maintenant() % RONDE > 6000) poserFond(suivant).catch(() => {});
  }
  let prochain = null;

  /* ── Le rideau : fermé à la main, à l'ouverture du vote et avant la révélation ── */
  const scene = $('#scene'), cv = $('#tissu'); const toiles = {}; let rid = null, ferme = false, auto = false, tRid = 0, motif = '';
  const toile = (g) => { if (toiles[g]) return toiles[g]; const h = Math.round(1920 * innerHeight / innerWidth), c = photocall(1920, h, g); if (g !== 'nu') c.getContext('2d').drawImage(toile('nu'), 0, 0, 1920, h * .12 | 0, 0, 0, 1920, h * .12 | 0); return (toiles[g] = c); }; // peintes d'avance, sans la rangée de logos que la frange couperait
  function habiller(genre) { if (motif === genre || !rid) return; motif = genre; rid.motif(rid.cuit ? genre : toile(genre)); }
  async function preparerRideau() { await pieces(); await document.fonts.ready; scene.hidden = false; rid = creerRideauSalle(cv, toile) || creerRideau(cv, { net: Math.min(1.5, 1920 / innerWidth) }); scene.hidden = !ferme; if (!rid) scene.classList.add('sans'); else { toile('nu'); habiller('debut'); if (ferme) { rid.E.o = [0, 0, 0]; rid.E.but = 0; rid.E.pel = rid.E.pelBut = .13; rid.dessiner(0); } } }
  let tTaille = 0; addEventListener('resize', () => { clearTimeout(tTaille); tTaille = setTimeout(() => { if (!rid?.cuit) return; for (const k in toiles) delete toiles[k]; rid.refaire(); }, 500); }); // passage en plein écran : le tissu est repeint aux bonnes proportions
  cv.addEventListener('webglcontextlost', () => { rid = null; scene.classList.add('sans'); });
  function tirer(f, genre = 'debut') { // f : fermer ou non
    if (f === ferme) return; ferme = f; const moi = ++tRid;
    if (!rid) { scene.hidden = false; scene.offsetWidth; scene.classList.toggle('ferme', f); if (!f) setTimeout(() => moi === tRid && (scene.hidden = true), 1500); return; }
    const E = rid.E; if (f) { habiller(genre); if (scene.hidden) { E.o = [1, 1, 1]; E.v = [0, 0, 0]; E.pel = 1; } scene.hidden = false; E.raideur = 24; E.but = 0; E.pelBut = .13; rid.jouer(); setTimeout(() => moi === tRid && rid?.arreter(), 6000); return; }
    E.raideur = 10.5; E.but = 1; E.pelBut = 1; rid.jouer(); const d = Date.now(); (function voir() { if (moi !== tRid) return; if (E.o[2] > .97 || Date.now() - d > 5500 || !rid) { rid?.arreter(); scene.hidden = true; return; } setTimeout(voir, 60); })();
  }
  let chiffre = null;
  function suspense() {
    const s = etat.suspens, n = maintenant(), la = s && n < s.t; $('#suspens').classList.toggle('la', !!la && n > s.t - s.s * 1000 - 500);
    if (!la) { chiffre = null; if (s && etat.revele < s.n) { clearTimeout(tLire); if (!lisant) lire(); } return; }
    $('#s-qui').textContent = s.n === 1 ? 'Le Roi du bal' : 'La Reine du bal'; const c = Math.ceil((s.t - n) / 1000); if (c > s.s || c === chiffre || c < 1) return; chiffre = c;
    const b = document.createElement('b'), z = $('#s-n'), vieux = z.lastElementChild; b.textContent = c; z.append(b); anime(b, [{ opacity: 0, transform: 'scale(1.16)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: vieux ? 130 : 0 }); if (vieux) anime(vieux, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'linear' }).then(() => vieux.remove());
  }
  function rideau() { const s = etat.suspens && etat.revele < etat.suspens.n; tirer(!!(s || auto || etat.ecran.rideau), s ? 'nu' : 'debut'); if (!s && !ferme) { const z = $('#s-n'); z.textContent = ''; } }

  /* ── La révélation ── */
  function resultat() {
    if (etat.revele === revele) return; const avant = revele; revele = etat.revele; const g = etat.gagnants || {}, d = $('#r-duo'), tr = (id) => id && etat[id.split('-')[0]].find((x) => x.id === id), plus = ferme ? 1500 : 0;
    if (revele < 1 || !d.children.length) { stop?.(); stop = null; d.innerHTML = carteHaute('div', { id: 'roi-1' }, true) + carteHaute('div', { id: 'reine-1' }, true); }
    const tourner = (i, id, ms) => { const n = tr(id); if (!n) return; const t = document.createElement('div'); t.innerHTML = carteHaute('div', n, true); const k = t.firstChild; d.children[i].replaceWith(k); k.querySelector('img').decode().catch(() => {}).then(() => setTimeout(() => { k.classList.remove('cachee'); k.classList.add('eclaire'); respirer([k], { debut: 1900, large: 8000 }); }, ms + plus)); };
    if (revele >= 1 && avant < 1) tourner(0, g.roi, 1400);
    if (revele >= 2) { tourner(1, g.reine, avant < 1 ? 3600 : 1400); setTimeout(() => (stop ??= pluieOr($('#v-resultat .pluie'), 150)), (avant < 1 ? 5000 : 2800) + plus); }
    $('#r-titre').textContent = revele === 1 ? 'Votre Roi du bal' : revele === 2 ? 'Votre Reine et votre Roi' : 'Le Roi et la Reine du bal';
  }

  /* ── À chaque instant ── */
  const deux = (x) => String(x).padStart(2, '0');
  // Le compte à rebours : une carte par unité, chiffres en or. Les secondes glissent ; la minute et l'heure retournent leur carte sur le dos, puis montrent le nouveau nombre
  let sigT = '', tSec = 0;
  const poserChiffre = (c, d, glisse) => {
    if (c.dataset.d === d) return; const vieux = c.lastElementChild, i = document.createElement('i'); c.dataset.d = d; i.style.backgroundPosition = `${d * 100 / 9}% 0`; c.append(i); if (!vieux) return; if (!glisse) return vieux.remove();
    const o = { duration: 440, easing: 'cubic-bezier(.3,0,.15,1)', fill: 'both' }; i.animate([{ transform: 'translateY(-104%)' }, { transform: 'none' }], o); vieux.animate([{ transform: 'none' }, { transform: 'translateY(104%)' }], o).finished.catch(() => {}).then(() => vieux.remove());
  };
  function nombre(k, v, tour, rang) {
    const t = deux(v); if (k.dataset.v === t) return; const neuf = !k.dataset.v; k.dataset.v = t; const poser = (g) => $$('.ch', k).forEach((c, i) => poserChiffre(c, t[i], g)); if (neuf || !tour) return poser(!neuf);
    const d = 2100, r = rang * 160; k.querySelector('.tourne').animate([{ transform: 'rotateY(0)', easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: 'rotateY(180deg)', offset: .4 }, { transform: 'rotateY(180deg)', offset: .56, easing: 'cubic-bezier(.5,0,.2,1)' }, { transform: 'rotateY(360deg)' }], { duration: d, delay: r }); setTimeout(() => { const x = k.dataset.v; $$('.ch', k).forEach((c, i) => poserChiffre(c, x[i])); }, r + d * .48);
  }
  function rebours() {
    clearTimeout(tSec); if (!etat || vue !== 'attente') return; const n = maintenant();
    const demo = etat.essai && !(etat.debut > n - 10000), but = demo ? etat.ecran.t0 + 900000 : etat.debut; // version de test : un quart d'heure pour voir l'image
    const r = Math.max(0, Math.ceil((but - n) / 1000)), j = r / 86400 | 0, h = (r % 86400) / 3600 | 0, m = (r % 3600) / 60 | 0, s = r % 60, va = (demo || etat.phase === 'attente') && r > 0;
    $('#t-titre').textContent = va ? 'Les votes ouvrent dans' : etat.phase === 'ouvert' ? 'Le vote est ouvert' : 'Les votes ouvrent bientôt'; $('#t-temps').hidden = !va;
    if (va) {
      const u = [...(j ? [[j, 'jour']] : []), ...(j || h ? [[h, 'heure']] : []), ...(r >= 60 ? [[m, 'minute']] : []), [s, 'seconde']], sig = u.map((x) => x[1]).join(), z = $('#t-temps');
      if (sig !== sigT) { sigT = sig; z.dataset.n = u.length; z.innerHTML = u.map((x, i) => `<div class="carte temps-c"><span class="tourne"><span class="face"><span class="fleurs"></span>${CADRE}<span class="nb"><span class="ch"></span><span class="ch"></span></span><em></em></span><span class="dos">${CADRE}<span class="medaillon"><img src="/assets/relief-${i % 2 ? 'reine' : 'roi'}.webp?v=1" alt="" width="288" height="216"></span></span></span></div>`).join(''); }
      [...z.children].forEach((k, i) => { nombre(k, u[i][0], u[i][1] !== 'seconde', u.length - 2 - i); const e = k.querySelector('em'), t = u[i][1] + (u[i][0] > 1 ? 's' : ''); if (e.textContent !== t) setTimeout(() => (e.textContent = t), e.textContent && u[i][1] !== 'seconde' ? 1000 : 0); });
      const q = new Date(but), jour = (t) => new Date(t).toISOString().slice(0, 10), dit = jour(n) === jour(but) ? (q.getUTCHours() >= 18 ? 'Ce soir' : 'Aujourd\'hui') : jour(n + 86400000) === jour(but) ? 'Demain' : new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(q).replace(/^./, (x) => x.toUpperCase());
      $('#t-quand').textContent = but % 86400000 === 0 && but - n < 43200000 ? 'Ce soir à minuit' : `${dit} à ${q.getUTCHours()} h${q.getUTCMinutes() ? ' ' + deux(q.getUTCMinutes()) : ''}`; // Dakar est à l'heure universelle
      tSec = setTimeout(rebours, ((but - n) % 1000 || 1000) + 8); // la seconde tombe juste
    } else $('#t-quand').textContent = '';
  }
  function dessiner() {
    if (!etat) return; fond(); const n = maintenant(), o = etat.phase === 'ouvert', p = programme(etat, n, !!etat.lien, candidats().length);
    suspense(); rideau(); if (p.vue === 'portraits' && !gel) portrait(p.i); if (!gel) montrer(p.vue);
    $('#q-consigne').textContent = o ? 'Ouvrez l\'appareil photo et visez le code.' : etat.phase === 'clos' ? 'Le vote est clos. Merci à tous.' : 'Le vote va bientôt ouvrir.';
    const t = o ? (etat.essai && etat.ecran.mode === 'fin' ? Math.max(0, Math.min(etat.fin, etat.ecran.t0 + 300000) - n) : etat.fin - n) : etat.phase === 'attente' && etat.debut > n ? etat.debut - n : null; $('#q-tl').parentElement.hidden = t === null; $('#q-tl').textContent = o ? 'Fin du vote dans' : 'Ouverture dans'; if (t !== null) $('#q-temps').textContent = duree(t);
    $('#q-n').textContent = etat.total.toLocaleString('fr-FR'); if (o) $('#compteur b').textContent = $('#f-temps').textContent = duree(t); $('#f-temps').classList.toggle('long', t >= 3600000); if (vue === 'mire') $('#m-taille').textContent = `Image reçue : ${Math.round(innerWidth * devicePixelRatio)} x ${Math.round(innerHeight * devicePixelRatio)} pixels`;
    const petit = o && ['reines', 'rois', 'portraits', 'direct'].includes(vue); $('#coin').classList.toggle('la', petit && !!etat.lien); $('#compteur').classList.toggle('la', o && (vue === 'reines' || vue === 'rois'));
  }
  // Le vote s'ouvre sous les yeux de la salle : le rideau se ferme sur le compte à rebours et se rouvre sur le QR code
  function passage() {
    const p = etat.phase, avant = phaseVue; phaseVue = p; if (p !== 'ouvert' || avant !== 'attente') return;
    auto = gel = true; setTimeout(() => (gel = false), 2600); setTimeout(() => (auto = false), 2700 + fondu());
  }
  let lisant = false;
  async function lire() {
    clearTimeout(tLire); if (lisant) return; lisant = true;
    try {
      const d0 = performance.now(), r = await fetch('/api/ecran', { headers: secret ? { 'x-ecran': secret } : {}, cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (r.status === 401) { if (etat) { etat = null; tirer(false); for (const q of ['#coin', '#compteur', '#suspens']) $(q).classList.remove('la'); $('#repere').hidden = true; } // retiré du panneau : il attend un nouveau code, et le garde affiché
        if (vue !== 'code' || Date.now() - tCode > 780000) { const d = await (await fetch('/api/ecran/demander', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json(); if (d.secret && !d.code) { secret = d.secret; memoire.ecrire('ecran-secret', secret); } else if (d.code) { tCode = Date.now(); secret = d.secret; $('#code').textContent = d.code; $('#c-qr').innerHTML = qrSVG(`${location.origin}/e/${d.code}`, '#14100a'); montrer('code'); } } }
      else if (r.ok) { etat = await r.json(); const rtt = performance.now() - d0, est = etat.t + rtt / 2 - Date.now(); if (rtt <= meilleur || Math.abs(est - decal) > rtt + 500) { decal = est; meilleur = rtt; } meilleur *= 1.004; // l'heure retenue vient de la réponse la plus rapide : le compte à rebours ne tremble pas quand la connexion est lente
        if (secret) memoire.ecrire('ecran-secret', secret); $('#repere').hidden = !etat.repere; $('#repere b').textContent = etat.num; if (vue === 'attente') rebours(); passage(); cartes(); qr(); resultat(); dessiner(); }
      ratés = 0;
    } catch (x) { ratés++; if (!(x instanceof DOMException || x instanceof TypeError)) console.error(x); }
    lisant = false; $('#coupure').hidden = ratés < 6; tLire = setTimeout(lire, vue === 'code' ? 2500 : etat?.suspens ? 400 : 600);
  }
  lire(); setInterval(dessiner, 250); preparerRideau().catch(() => scene.classList.add('sans'));
  let h; addEventListener('mousemove', () => { document.body.classList.add('bouge'); clearTimeout(h); h = setTimeout(() => document.body.classList.remove('bouge'), 2500); });
  $('#plein').onclick = () => document.documentElement.requestFullscreen?.(); addEventListener('keydown', (e) => e.key === 'f' && document.documentElement.requestFullscreen?.());
  const eveil = () => navigator.wakeLock?.request('screen').catch(() => {}); eveil(); document.addEventListener('visibilitychange', () => !document.hidden && eveil());
})();
