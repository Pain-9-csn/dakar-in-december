'use strict';
(() => {
  const CAT = { reine: { mon: 'Ma Reine', art: 'votre Reine' }, roi: { mon: 'Mon Roi', art: 'votre Roi' } };
  let etat = null, decal = 0, jeton = memoire.lire('vote-jeton'), verifie = true, choix = { reine: null, roi: null, scelle: false }, scene = null, ouverte = false, cat = 'reine', ordre = {}, pos = 2, occupe = false;
  const cleQR = new URLSearchParams(location.search).get('s') || '';
  if (cleQR) history.replaceState(null, '', '/');
  const trouve = (id) => (etat[id.split('-')[0]] || []).find((n) => n.id === id);
  const avis = (t) => { const a = $('#avis'); a.hidden = !t; a.textContent = t || ''; };
  const maintenant = () => Date.now() + decal;

  /* ── Réseau : on réessaie tant que la réponse n'est pas arrivée ── */
  async function parler(url, corps, tenir = true) {
    for (let i = 0; ; i++) {
      try {
        const c = new AbortController(), h = setTimeout(() => c.abort(), 9000);
        const r = await fetch(url, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: c.signal } : { signal: c.signal, cache: 'no-store' });
        const o = await r.json(); clearTimeout(h);
        if (![425, 429, 502, 503, 504].includes(r.status)) { avis(''); return { code: r.status, ...o }; }
        if (r.status !== 425 && i > 1) avis('Beaucoup de monde vote. Votre choix part dans un instant.');
      } catch { if (i > 0) avis('Connexion faible. On réessaie tout seul.'); }
      if (!tenir) return null;
      await new Promise((r) => setTimeout(r, Math.min(6000, 500 * 1.7 ** i) * (.7 + Math.random() * .6)));
    }
  }

  // Empreinte simple du téléphone : sert seulement à repérer des votes répétés.
  function empreinte() {
    const l = [screen.width, screen.height, devicePixelRatio, screen.colorDepth, navigator.hardwareConcurrency, navigator.maxTouchPoints, navigator.platform, Intl.DateTimeFormat().resolvedOptions().timeZone];
    try { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 160; c.height = 40; x.font = '18px Georgia'; x.fillStyle = '#c79a4b'; x.fillText('Reine & Roi', 3, 25); l.push(c.toDataURL().slice(-90)); const g = document.createElement('canvas').getContext('webgl'), e = g?.getExtension('WEBGL_debug_renderer_info'); if (e) l.push(g.getParameter(e.UNMASKED_RENDERER_WEBGL)); } catch {}
    return l.join('~').slice(0, 900);
  }
  const defi = () => new Promise((ok) => {
    const fin = setTimeout(() => ok(null), 25000), s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onerror = () => ok(null);
    s.onload = () => turnstile.ready(() => turnstile.render('#humain', { sitekey: etat.site, theme: 'light', appearance: 'interaction-only', language: 'fr', callback: (t) => { clearTimeout(fin); ok(t); $('#humain').textContent = ''; }, 'error-callback': () => ok(null) }));
    document.head.append(s);
  });
  let entree = null;
  const entrer = () => (entree ??= (async () => {
    const base = { jeton, s: cleQR, emp: empreinte(), neuf: !!etat.essai };
    let r = await parler('/api/entrer', base);
    if (r.jeton) { jeton = r.jeton; memoire.ecrire('vote-jeton', jeton); }
    for (let i = 0; !r.verifie && etat.site && i < 3; i++) { const ts = await defi(); if (ts) { r = await parler('/api/entrer', { ...base, neuf: false, jeton, ts }); jeton = r.jeton || jeton; memoire.ecrire('vote-jeton', jeton); } }
    if (r.choix) choix = { ...choix, ...r.choix };
    return r;
  })());

  /* ── Scènes ── */
  async function aller(nom) {
    if (scene === nom) return;
    const a = scene && $('#s-' + scene), b = $('#s-' + nom); scene = nom;
    if (a) { await anime(a, [{ opacity: 1 }, { opacity: 0 }], { duration: 420 }); a.hidden = true; a.getAnimations().forEach((x) => x.cancel()); }
    b.hidden = false; anime(b, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 }).then(() => b.getAnimations().forEach((x) => x.cancel()));
    $('h2', b)?.focus({ preventScroll: true });
  }

  /* ── Vibrations très légères. Android : un seul petit coup de quelques millisecondes. iPhone : le « clic » d'un interrupteur caché, gardé pour les deux gestes qui comptent ── */
  const vibre = (ms, fort) => { try { if (navigator.vibrate) navigator.vibrate(ms); else if (fort) $('#tic').click(); } catch {} };
  const reseau = navigator.connection || {}, econome = !!reseau.saveData || /2g/.test(reseau.effectiveType || ''); // connexion très faible : seulement l'essentiel
  const lourd = navigator.deviceMemory <= 2 || (navigator.hardwareConcurrency <= 4 && /Android/.test(navigator.userAgent)) || !!(navigator.connection && navigator.connection.saveData); // petit téléphone : rideau en image, sans calcul 3D
  if (lourd) document.documentElement.classList.add('leger');

  /* ── Snapchat, Instagram, TikTok : leur navigateur se ferme quand on glisse le doigt. On garde les gestes pour les cartes, et les flèches suffisent pour tout voir ── */
  const UA = navigator.userAgent, appli = /Snapchat|Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance|TikTok|trill|Twitter|; wv\)/i.test(UA) || (/iPhone|iPad|iPod/.test(UA) && /AppleWebKit/.test(UA) && !/Safari\//.test(UA));
  if (appli) document.documentElement.classList.add('appli');
  const defile = () => document.documentElement.scrollHeight > innerHeight + 2; // petit écran couché : la page doit pouvoir défiler
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !e.cancelable) return; if (!defile() || e.target.closest('.eventail')) e.preventDefault(); }, { passive: false }); // deux doigts : le zoom reste possible
  $('#c-eventail').addEventListener('touchstart', (e) => { if (e.touches.length < 2 && e.cancelable && !defile()) e.preventDefault(); }, { passive: false });
  // le premier « retour » garde la personne dans son vote, le deuxième la laisse partir
  let garde = false; const VOTE = ['choix', 'sceller', 'fini'];
  const garder = () => { if (appli && !garde && VOTE.includes(scene)) { garde = true; history.pushState({ vote: 1 }, ''); } };
  document.addEventListener('click', garder); document.addEventListener('touchend', garder, { passive: true });
  addEventListener('popstate', () => { if (!garde) return; garde = false; if (!plein.hidden) return plein.click(); if (VOTE.includes(scene)) { avis('Encore un retour pour quitter le vote.'); setTimeout(() => avis(''), 3500); } });

  /* ── La musique, et un seul autre son : le tampon du sceau. Elle commence très bas et monte un peu à chaque étape du vote ── */
  // Le morceau est décodé en mémoire, sans lecteur audio : rien ne s'affiche sur l'écran verrouillé, et glisser les cartes ne peut pas le faire décrocher
  let au = null, gain = null, fond = null, piste = null, charge = null, choc = null, coupe = memoire.lire('vote-son') === '0', niveau = .22, finie = false, reprise = 0, depart = 0, rampe = [0, 0, 0, 1];
  const AC = window.AudioContext || window.webkitAudioContext, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const majSon = () => { const b = $('#son'); b.setAttribute('aria-pressed', String(!coupe)); b.setAttribute('aria-label', coupe ? 'Mettre la musique' : 'Couper la musique'); };
  const session = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
  async function decoder(url, hz) {
    const r = await fetch(url, { priority: 'low' }); if (!r.ok) throw new Error('son'); const b = await r.arrayBuffer();
    let c; try { c = new OC(1, 1, hz); } catch { c = new OC(1, 1, 44100); } // les vieux iPhone n'acceptent que 44100
    return new Promise((ok, non) => { const q = c.decodeAudioData(b, ok, non); if (q && q.catch) q.catch(non); });
  }
  const preparerSon = () => { // chargée avant le premier toucher : la musique part avec le rideau
    if (charge || !AC || !OC || !etat || !etat.musique) return charge || Promise.resolve(); 
    const photos = Promise.race([Promise.all(etat.reine.map((n) => n.photo && new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = '/photos/' + n.photo; }))), pause(12000)]); // les visages d'abord, la musique ensuite
    return (charge = photos.then(() => decoder(`/assets/musique-legere.mp3?v=${etat.musique}`, 24000)).then((b) => { piste = b; return decoder('/assets/tampon.mp3?v=7', 44100).then((t) => { choc = t; }).catch(() => {}); }, () => { charge = null; }));
  };
  const volume = () => { const [a, b, t, d] = rampe, u = au ? Math.min(1, Math.max(0, (au.currentTime - t) / d)) : 1; return a + (b - a) * u; };
  function monter(v, s = 5) { if (finie) return; niveau = v; if (!fond) return; const g = gain.gain, t = au.currentTime, n = volume(); rampe = [n, v, t, s]; g.cancelScheduledValues(t); g.setValueAtTime(n, t); g.linearRampToValueAtTime(v, t + s); }
  function lancer() { if (fond || !piste || !au || coupe || finie || document.hidden) return; fond = au.createBufferSource(); fond.buffer = piste; fond.loop = true; fond.connect(gain); depart = au.currentTime; fond.start(0, reprise); rampe = [0, 0, depart, 1]; monter(niveau, 4); }
  function musique() { // toujours appelée depuis un toucher
    if (!etat.musique || !AC || finie) return; if (econome && !charge && memoire.lire('vote-son') !== '1') coupe = true; $('#son').hidden = false; majSon(); if (coupe) return;
    if (!au) { try { session('playback'); au = new AC(); gain = au.createGain(); gain.gain.value = 0; gain.connect(au.destination); } catch { au = gain = null; return; } }
    if (au.state !== 'running') { const q = au.resume(); if (q && q.catch) q.catch(() => {}); } if (piste) lancer(); else { const q = preparerSon(); (function voir() { if (piste) lancer(); else if (au && charge === q) setTimeout(voir, 120); })(); }
  }
  function taire() { // tout est coupé et rendu au téléphone, il ne reste aucun lecteur ouvert
    if (fond) { reprise = (reprise + au.currentTime - depart) % piste.duration; try { fond.stop(); } catch {} fond = null; }
    if (au) { const c = au; au = gain = null; try { c.close().catch(() => {}); } catch {} } session('auto');
  }
  function finirSon(s = 6) { // la musique descend pendant que le rideau se ferme, continue un souffle, puis s'arrête pour de bon
    if (finie) return; finie = true; $('#son').hidden = true; if (!fond) return taire(); const g = gain.gain, t = au.currentTime, n = volume();
    g.cancelScheduledValues(t); g.setValueAtTime(n, t); for (const [u, v] of [[.35, .5], [.7, .16], [.9, .04], [1, 0]]) g.linearRampToValueAtTime(n * v, t + s * u); setTimeout(taire, s * 1000 + 150);
  }
  function tamponner() { if (coupe || !choc || !au || au.state !== 'running') return; try { const n = au.createBufferSource(); n.buffer = choc; n.connect(au.destination); n.start(); } catch {} }
  $('#son').onclick = () => { coupe = !coupe; memoire.ecrire('vote-son', coupe ? '0' : '1'); majSon(); vibre(5); if (coupe) taire(); else musique(); };
  // après un appel, ou en revenant sur la page, le toucher suivant relance la musique là où elle en était
  const relancer = (e) => { if (!coupe && !finie && ['choix', 'sceller', 'fini'].includes(scene) && !(e.target.closest && e.target.closest('#son')) && (!fond || au.state !== 'running')) musique(); };
  document.addEventListener('click', relancer); document.addEventListener('touchend', relancer, { passive: true });
  // quitter la page, changer d'onglet ou verrouiller le téléphone : le son s'arrête tout de suite
  document.addEventListener('visibilitychange', () => document.hidden && taire()); addEventListener('pagehide', taire);

  /* ── Le rideau : le photocall du gala, imprimé sur le tissu ── */
  const tissu = $('#tissu'), FOND = '#1b0709', ROUGE = '#8f1312'; let ferme = true, rideau = null, genre = 'debut';
  const teinte = (c) => $('meta[name=theme-color]').setAttribute('content', c);
  function imprimer(g = genre) { // l'image est recomposée à la taille de l'écran, puis posée sur le tissu
    genre = g; const d = Math.min(2, devicePixelRatio || 1), W = Math.round(tissu.clientWidth * d), H = Math.round(tissu.clientHeight * d); if (!W) return;
    const c = photocall(W, H, g, Math.min(.36, 176 / tissu.clientHeight), Math.max(.078, 62 / tissu.clientHeight)); if (rideau) { rideau.motif(c); if (ferme) rideau.dessiner(0); }
    $$('#tissu i canvas').forEach((k, i) => { k.width = Math.ceil(W / 2); k.height = H; k.getContext('2d').drawImage(c, i ? -(W >> 1) : 0, 0); }); tissu.classList.add('pret');
  }
  function allumer() { if (lourd) return; // le tissu vivant remplace l'image dès qu'il est prêt, jamais au milieu d'un mouvement
    const r = creerRideau($('#rideau')); if (!r) return;
    (function adopter() {
      if (occupe || tissu.getAnimations({ subtree: true }).length) return setTimeout(adopter, 400);
      rideau = r; if (ferme) imprimer(); else tissu.hidden = true; tissu.classList.add('vif'); if (!calme && ferme) r.jouer();
      setTimeout(() => { if (r.E.trop && ferme && !occupe) { r.arreter(); rideau = null; tissu.classList.remove('vif'); } }, 2500); // trop lent sur cet appareil : on revient à l'image
    })();
  }
  $('#rideau').addEventListener('webglcontextlost', () => { rideau = null; tissu.classList.remove('vif'); });
  let taille = 0; addEventListener('resize', () => { if (!ferme) return; clearTimeout(taille); taille = setTimeout(imprimer, 160); });
  tissu.onclick = () => { if (ferme) scene === 'merci' ? revoir() : ouvrir(); };
  function lever() { // les deux pans s'ouvrent, le bas traîne derrière le haut
    ferme = false; tissu.classList.add('ouvert'); teinte(FOND);
    if (!rideau || calme) { if (rideau) tissu.hidden = true; return pause(900); }
    const E = rideau.E; E.raideur = 10.5; E.but = 1; rideau.jouer();
    return new Promise((ok) => { const d = Date.now(); (function f() { if (ferme) return ok(); if (E.o[2] > .97 || Date.now() - d > 5500) { rideau.arreter(); tissu.hidden = true; return ok(); } setTimeout(f, 60); })(); });
  }
  async function refermer() {
    ferme = true; tissu.hidden = false; imprimer('fin'); tissu.offsetWidth; tissu.classList.remove('ouvert'); teinte(ROUGE);
    if (rideau) { const E = rideau.E; if (calme) { E.o = [0, 0, 0]; E.but = 0; rideau.dessiner(0); } else { E.o = [1, 1, 1]; E.v = [0, 0, 0]; E.raideur = 10; E.but = 0; rideau.jouer(); const d = Date.now(); while (E.o[2] > .004 && Date.now() - d < 4500) await pause(50); E.o = [0, 0, 0]; E.v = [0, 0, 0]; } } else await pause(1300);
  }

  /* ── Accueil ── */
  function accueil() {
    const p = etat.phase, b = $('#a-ouvrir'), t = $('#a-etat'), n = maintenant();
    const ouvrable = p === 'ouvert'; b.hidden = !ouvrable;
    $('#a-titre').textContent = ouvrable ? 'Choisissez la Reine et le Roi du bal' : 'La Reine et le Roi du bal';
    const h = p === 'ouvert' && etat.fin ? `Fin du vote dans <b>${duree(etat.fin - n)}</b>` : p === 'attente' ? `Le vote ouvre dans <b>${duree(etat.debut - n)}</b>` : p === 'clos' ? 'Le vote est clos. Le résultat arrive.' : p === 'prepare' ? 'Le vote ouvre pendant la soirée du 30 décembre.' : '';
    if (t.innerHTML !== h) t.innerHTML = h;
  }
  async function ouvrir() {
    if (occupe || etat?.phase !== 'ouvert') return; occupe = true;
    vibre(6); musique(); entrer(); melanger(); $('#a-ouvrir').disabled = true;
    $('#e-urne').src = '/assets/urne.webp?v=5'; $('#e-ombre').src = '/assets/urne-ombre.webp?v=5'; $('#e-tampon').src = '/assets/tampon.webp'; for (const n of ['cire', 'poche-rouge', 'rabat-rouge', 'rabat-dedans-rouge', 'sceau']) new Image().src = `/assets/${n}.webp`;
    for (const q of ['header', '.bas']) anime($('#s-accueil ' + q), [{ opacity: 1 }, { opacity: 0 }], { duration: 480 });
    await Promise.all([pause(320), entree]); ouverte = true; $('#s-accueil').hidden = true; occupe = false;
    if (etat.phase === 'ouvert' && !choix.scelle && !(choix.reine && choix.roi)) return montrer(choix.reine ? 'roi' : 'reine', 'rideau');
    scene = null; suite(); if (ferme && !['merci', 'accueil'].includes(scene)) lever(); else if (scene === 'accueil') location.reload(); // le vote a fermé pendant l'ouverture
  }
  $('#a-ouvrir').onclick = ouvrir;

  /* ── Avant l'ouverture : le rideau s'écarte seul sur les dix cartes de dos, avec le temps qui reste ── */
  const avant = () => etat.phase === 'attente' || etat.phase === 'prepare';
  const chiffres = [];
  function compter() {
    const d = etat.phase === 'attente' && etat.debut, s = d ? Math.ceil((d - maintenant()) / 1000) : 0, court = s > 0, z = (n) => String(n).padStart(2, '0'), dit = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    dit('#w-dit', court ? 'Les votes commencent dans' : d ? 'Les votes commencent dans un instant' : 'Les votes commencent le 30 décembre'); $('#w-temps').hidden = !court;
    if (d) { const j = new Date(d), o = { timeZone: 'Africa/Dakar' }, m = j.getUTCMinutes(); dit('#w-date', court ? `${j.toLocaleDateString('fr-FR', { ...o, weekday: 'long', day: 'numeric', month: 'long' })} à ${j.getUTCHours()} h${m ? ' ' + z(m) : ''}, heure de Dakar` : ''); } // Dakar est à l'heure universelle
    else dit('#w-date', '');
    if (!court) return;
    const l = [[s / 86400 | 0, 'jour'], [(s % 86400) / 3600 | 0, 'heure'], [(s % 3600) / 60 | 0, 'minute'], [s % 60, 'seconde']];
    if (!chiffres.length) { $('#w-temps').innerHTML = l.map(() => '<span><b></b><i></i></span>').join(''); chiffres.push(...$$('#w-temps span')); }
    l.forEach(([n, mot], i) => { const e = chiffres[i], a = z(n), b = mot + (n > 1 ? 's' : ''); e.hidden = !i && !n; if (e.firstChild.textContent !== a) e.firstChild.textContent = a; if (e.lastChild.textContent !== b) e.lastChild.textContent = b; });
  }
  let demande = 0;
  function guetter() { // à zéro, chaque téléphone redemande à un moment un peu différent : le serveur n'est jamais pris d'assaut
    if (etat.phase !== 'attente' || maintenant() < etat.debut || demande) return;
    demande = setTimeout(async () => { await lireEtat(); demande = 0; suite(); }, 700 + Math.random() * 4500);
  }
  async function attendre() {
    if (scene === 'attente') return compter(); if (scene) return location.reload();
    scene = 'attente'; $('#w-cartes').innerHTML = [...etat.reine, ...etat.roi].map((n) => carte('div', { id: n.id }, true)).join(''); compter(); $('#s-attente').hidden = false;
    await Promise.race([pieces(), new Promise((r) => setTimeout(r, 3000))]); await pause(1500); if (scene === 'attente' && ferme) lever();
  }

  /* ── Choix : l'éventail ── */
  const melanger = () => { for (const c of ['reine', 'roi']) { const l = etat[c].filter((n) => n.photo); if (ordre[c]?.length === l.length) { ordre[c] = ordre[c].map((n) => trouve(n.id)); continue; } for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } ordre[c] = l; } };
  const zone = $('#c-eventail'); let cartes = [], vis = 2, vit = 0, tire = null, boucle = 0, sort = [], modif = false; // sort[i] = [décalage de côté, décalage vers le bas] pendant l'entrée, en largeurs et hauteurs d'écran
  const PETIT = .86, ESPACE = .1, PAS = (1 + PETIT) / 2 + ESPACE; // les cartes défilent côte à côte : toujours un espace entre elles, jamais l'une sur l'autre
  // les cinq cartes forment un cercle : pos et vis avancent sans fin, tour() ramène au numéro de carte, ecart() prend le chemin le plus court
  const tour = (p) => ((p % cartes.length) + cartes.length) % cartes.length, ecart = (d) => { const n = cartes.length; return d - n * Math.round(d / n); };
  const place = (d) => Math.sign(d) * (Math.min(Math.abs(d), 1) * PAS + Math.max(0, Math.abs(d) - 1) * (PETIT + ESPACE));
  function poser() {
    if (!cartes.length) return; const l = cartes[0].offsetWidth || 240, W = innerWidth, H = innerHeight;
    cartes.forEach((c, i) => {
      const [x, y] = sort[i] || [0, 0], d = ecart(i - vis), a = Math.min(1, Math.abs(d)), o = Math.max(0, Math.min(1, (cartes.length / 2 - Math.abs(d)) / .4)), px = place(d) * l + x * W;
      c.style.transform = `translate3d(${px}px,${y * H}px,0) scale(${1 - a * (1 - PETIT)})`; c.style.visibility = Math.abs(px) > W / 2 + l * .7 || y > .98 ? 'hidden' : ''; c.lastChild.style.opacity = a * .3;
      if (c.bord !== o) { c.bord = o; c.style.opacity = o < 1 ? o : ''; } // grand écran : la carte s'efface d'un côté et revient de l'autre
    });
  }
  function ressort() { cancelAnimationFrame(boucle); if (calme) { vis = pos; poser(); return; } let t0 = 0; (function f(t) { const n = t0 && t ? Math.min(4, Math.max(1, Math.round((t - t0) / 16.7))) : 1; t0 = t || 0; for (let i = 0; i < n; i++) { vit = (vit + (pos - vis) * .05) * .76; vis += vit; } if (Math.abs(pos - vis) + Math.abs(vit) < .002) { vis = pos; poser(); return; } poser(); boucle = requestAnimationFrame(f); })(); }
  const doux = (u) => (u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2), pose = (u) => 1 - (1 - u) ** 3;
  // déroule un mouvement image par image ; s'arrête toujours à l'heure, même si le téléphone saute des images
  const derouler = (ms, pas) => new Promise((ok) => { let fini = false; const fin = () => { if (!fini) { fini = true; pas(ms); ok(); } }; if (calme) return fin(); const t0 = performance.now(); setTimeout(fin, ms + 400); requestAnimationFrame(function f(t) { if (fini) return; const e = Math.max(0, t - t0); if (e >= ms) return fin(); pas(e); requestAnimationFrame(f); }); });
  // une par une : la première monte et se retourne, puis chaque suivante arrive par son côté et s'arrête à sa place, sans passer sur une autre
  function distribuer() {
    const rang = cartes.map((_, i) => i).sort((a, b) => Math.abs(ecart(a - pos)) - Math.abs(ecart(b - pos)) || ecart(b - pos) - ecart(a - pos)), dep = rang.map((_, j) => (j ? 900 + (j - 1) * 420 : 0)), D = 1250, faites = new Set(), siennes = cartes, centre = pos;
    if (!calme && zone.animate && window.CSS && CSS.supports && CSS.supports('translate', '1px')) { // la carte graphique déplace les cartes seule : rien ne saccade, même si le téléphone est occupé
      sort = []; poser();
      rang.forEach((i, j) => { cartes[i].animate([{ translate: j ? `${Math.sign(ecart(i - centre)) * innerWidth}px 0px` : `0px ${innerHeight}px` }, { translate: '0px 0px' }], { duration: D, delay: dep[j], easing: 'cubic-bezier(.3333,1,.6667,1)', fill: 'backwards' }); setTimeout(() => siennes[i].classList.remove('cachee'), dep[j] + D * (j ? .3 : .4)); });
      return pause(1050);
    }
    sort = cartes.map((_, i) => (i === pos ? [0, 1] : [Math.sign(ecart(i - pos)), 0])); poser();
    const total = dep[dep.length - 1] + D;
    const tout = derouler(total, (t) => { if (cartes !== siennes) return; rang.forEach((i, j) => { const u = Math.max(0, Math.min(1, (t - dep[j]) / D)), r = 1 - pose(u); sort[i] = j ? [Math.sign(ecart(i - centre)) * r, 0] : [0, r]; if (u > (j ? .3 : .4) && !faites.has(i)) { faites.add(i); cartes[i].classList.remove('cachee'); } }); poser(); });
    return Promise.race([tout, pause(1050)]); // dès que la première carte est là, on peut déjà choisir ou glisser
  }
  // Répétition invisible pendant l'accueil : une carte se retourne une fois, presque transparente, pour que le téléphone ait déjà tout préparé quand les vraies arrivent
  function repeter() {
    const n = etat && etat.reine.find((x) => x.photo); if (calme || !n || scene !== 'accueil' || occupe) return;
    const d = document.createElement('div'); d.className = 'repete eventail'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = carte('div', n, true); document.body.append(d);
    photosPretes($$('img', d)).then(() => { setTimeout(() => d.firstChild.classList.remove('cachee'), 60); setTimeout(() => d.remove(), 1200); });
  }
  // La carte du milieu montre le visage, puis toute la tenue, une fois. Elle rejoue quand on glisse ailleurs et qu'on revient sur la personne
  let souffle = null, soufflee = null;
  function animer() {
    const k = cartes[tour(pos)]; if (k === soufflee) return; if (souffle) souffle(); soufflee = k; souffle = k ? respirer([k], { debut: 1000, large: 5000 }) : null;
    if (k && !econome) preparerPrise(k).then(() => setTimeout(() => { if (soufflee === k) for (const d of [1, -1]) { const v = cartes[tour(pos + d)]; if (v && v.dataset.large) new Image().src = '/photos/' + v.dataset.large; } }, 2600)); // les voisines arrivent après, sans gêner le mouvement
  }
  function viser(i) { pos = i; ressort(); nommer(); }
  function nommer() {
    const n = ordre[cat][tour(pos)]; if (n) $('#c-choisir').textContent = `Choisir ${n.nom}`;
    cartes.forEach((c, i) => c.setAttribute('aria-current', i === tour(pos))); animer();
  }
  const photosPretes = (els) => Promise.race([Promise.all(els.map((i) => (i.decode ? i.decode().catch(() => {}) : 0))), new Promise((r) => setTimeout(r, 2200))]);
  async function montrer(c, depart) {
    occupe = true; const deplace = scene === 'choix' && cartes.length; modif = !!choix[c];
    if (deplace) { cancelAnimationFrame(boucle); await anime(zone, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-60vw)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.5,0,.8,.5)' }); } // toute la rangée s'en va ensemble
    monter(c === 'roi' ? .42 : .3); $('#c-choisir').disabled = false;
    cat = c; const l = ordre[c], autre = c === 'reine' ? 'roi' : 'reine';
    $('#c-titre').textContent = c === 'roi' && choix.reine && !modif ? 'Et votre Roi ?' : `Choisissez ${CAT[c].art}`;
    $('#c-sous').textContent = `${['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq'][l.length]} ${c === 'reine' ? 'candidates' : 'candidats'}. ${appli ? 'Touchez les flèches.' : 'Glissez pour les voir.'}`;
    zone.innerHTML = l.map((n) => carte('button', n, true)).join(''); cartes = $$('.carte', zone);
    cartes.forEach((k, i) => { k.type = 'button'; k.setAttribute('aria-label', `${l[i].nom}, carte ${i + 1} sur ${l.length}. Toucher pour choisir`); });
    const deja = l.findIndex((n) => n.id === choix[c]); pos = deja >= 0 ? deja : Math.floor(l.length / 2); vis = pos; vit = 0; nommer(); sort = cartes.map(() => [0, 1]); poser();
    const pretes = photosPretes($$('img', zone));
    if (depart === 'rideau') { scene = 'choix'; $('#s-choix').hidden = false; places(); $('#c-titre').focus({ preventScroll: true }); await pretes; lever(); await pause(1250); }
    else { await aller('choix'); places(); await pretes; }
    zone.getAnimations().forEach((x) => x.cancel()); await distribuer(); occupe = false;
    autre === 'roi' && l.length && etat.roi.forEach((n) => { if (n.photo) new Image().src = '/photos/' + n.photo; });
  }
  function places() {
    for (const p of $$('.place')) {
      const c = p.dataset.cat, n = choix[c] && trouve(choix[c]);
      p.classList.toggle('pleine', !!n); p.classList.toggle('active', c === cat && !n); p.disabled = c === cat || !n;
      $('.mini', p).innerHTML = n ? carte('span', n) : couronne(p.dataset.cat); $('.txt i', p).textContent = n ? n.nom : 'À choisir';
      p.setAttribute('aria-label', n ? `${CAT[c].mon} : ${n.nom}. Changer` : `${CAT[c].mon} : à choisir`);
    }
  }
  zone.addEventListener('pointerdown', (e) => { if (occupe || tire) return; tire = { id: e.pointerId, x: e.clientX, y: e.clientY, v: vis, t: performance.now(), bouge: 0, k: e.target.closest('.carte') }; cancelAnimationFrame(boucle); });
  addEventListener('pointermove', (e) => { if (!tire || e.pointerId !== tire.id || !cartes.length) return; const d = e.clientX - tire.x; tire.bouge = Math.max(tire.bouge, Math.abs(d), Math.abs(e.clientY - tire.y)); const l = cartes[0].offsetWidth * PAS; vis = tire.v - d / l; poser(); });
  const lache = (e) => { if (!tire || e.pointerId !== tire.id) return; const t = tire; tire = null; if (!cartes.length) return; const d = e.clientX - t.x, v = d / Math.max(30, performance.now() - t.t); if (t.bouge < 10) { const i = cartes.indexOf(t.k); viser(i >= 0 ? pos + ecart(i - pos) : pos); if (i >= 0 && e.type === 'pointerup' && !occupe) { if (Math.abs(ecart(t.v - i)) < .35) choisir(); else vibre(4); } return; } viser(Math.abs(v) > .35 && Math.round(vis) === pos ? pos - Math.sign(d) : Math.round(vis)); };
  addEventListener('pointerup', lache); addEventListener('pointercancel', lache);
  zone.addEventListener('click', (e) => { const i = cartes.indexOf(e.target.closest('.carte')); if (e.detail === 0 && i >= 0 && !occupe) { if (i === tour(pos)) choisir(); else viser(pos + ecart(i - pos)); } }); // clavier et lecteurs d'écran
  zone.addEventListener('focusin', (e) => { const i = cartes.indexOf(e.target); if (!tire && i >= 0 && e.target.matches(':focus-visible')) viser(pos + ecart(i - pos)); });
  addEventListener('keydown', (e) => { if (scene !== 'choix' || occupe) return; if (e.key === 'ArrowLeft') viser(pos - 1); if (e.key === 'ArrowRight') viser(pos + 1); });
  $('#c-prec').onclick = () => !occupe && viser(pos - 1); $('#c-suiv').onclick = () => !occupe && viser(pos + 1);
  addEventListener('resize', () => scene === 'choix' && poser());
  $$('.place').forEach((p) => (p.onclick = () => { if (!occupe && p.dataset.cat !== cat) montrer(p.dataset.cat); }));

  /* ── La lumière dorée : seulement quand on touche ou survole une carte. Elle suit le doigt sur la personne, puis s'éteint ── */
  let eclairee = null, extinction = 0;
  const eteindre = (ms = 0) => { clearTimeout(extinction); const k = eclairee; if (!k) return; extinction = setTimeout(() => { k.classList.remove('lumi'); if (eclairee === k) eclairee = null; }, ms); };
  function eclairer(k, x, y) {
    if (!k || k.classList.contains('cachee')) return; clearTimeout(extinction); if (eclairee && eclairee !== k) eclairee.classList.remove('lumi'); eclairee = k; k.classList.add('lumi');
    const r = k.getBoundingClientRect(), e = $('.eclat i', k); if (e && r.width) e.style.transform = `translate(${((x === undefined ? .5 : (x - r.left) / r.width) - .5) * 100 / 1.7}%,${((y === undefined ? .4 : (y - r.top) / r.height) * 1.6 - .85) * 100 / 1.7}%)`;
  }
  for (const z of [zone, $('#e-duo')]) {
    const vers = (e) => { if (occupe) return; const k = tire ? tire.k : e.target.closest('.carte'); if (k) eclairer(k, e.clientX, e.clientY); else eteindre(); };
    z.addEventListener('pointermove', vers); z.addEventListener('pointerdown', vers); z.addEventListener('pointerleave', () => !tire && eteindre()); z.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && eteindre(500)); z.addEventListener('pointercancel', () => eteindre(200));
  }
  $('#c-choisir').addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && !occupe && eclairer(cartes[tour(pos)])); $('#c-choisir').addEventListener('pointerleave', () => !occupe && eteindre());

  /* ── Choisir : le bouton ou la carte de devant. Le choix reste modifiable jusqu'au sceau ── */
  const ecartRect = (a, b) => `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`;
  let vole = null; const finirVol = (rendre) => { if (!vole) return; vole.g.remove(); if (rendre) vole.k.style.opacity = ''; vole = null; };
  async function choisir() {
    const c = cat, n = ordre[c] && ordre[c][tour(pos)], k = cartes[tour(pos)]; if (occupe || scene !== 'choix' || !n || !k) return; occupe = true; $('#c-choisir').disabled = true; vibre(10, true);
    cancelAnimationFrame(boucle); vis = pos; vit = 0; poser(); if (!k.classList.contains('lumi')) eclairer(k); clearTimeout(extinction);
    const envoi = entrer().then(() => parler('/api/vote', { jeton, cat: c, id: n.id })); await pause(calme ? 0 : 420); // la lumière dit : c'est elle
    const a = k.getBoundingClientRect(), g = document.createElement('div'); g.className = 'carte vol lumi'; g.innerHTML = k.innerHTML; g.style.cssText = `--l:${a.width}px;left:${a.left}px;top:${a.top}px`; document.body.append(g); k.style.opacity = 0; vole = { g, k };
    const b = $('.mini', $(`.place[data-cat=${c}]`)).getBoundingClientRect(); requestAnimationFrame(() => g.classList.remove('lumi'));
    await anime(g, [{ transform: 'none', easing: 'cubic-bezier(.3,0,.6,1)' }, { transform: 'translateY(-12px) scale(1.012)', offset: .26, easing: 'cubic-bezier(.5,0,.2,1)' }, { transform: ecartRect(b, a) }], { duration: 1000, easing: 'linear' });
    const r = await envoi; eclairee = null;
    if (r.code === 200) { choix.reine = r.reine; choix.roi = r.roi; modif = false; places(); finirVol(); occupe = false; return suite(); }
    finirVol(true); k.classList.remove('lumi'); $('#c-choisir').disabled = false; occupe = false;
    if (r.code === 401) { entree = null; avis('Votre téléphone n\'a pas pu être vérifié. Touchez encore « Choisir ».'); return; }
    if (r.erreur === 'scelle') { choix = { ...choix, ...r, scelle: true }; return suite(); }
    await lireEtat(); if (etat.phase !== 'ouvert') return suite(); avis('Ce choix n\'est plus disponible. Choisissez encore.'); setTimeout(() => avis(''), 4000); ordre = {}; melanger(); montrer(c);
  }
  $('#c-choisir').onclick = choisir;

  /* ── Sceller : les deux cartes sur le socle de marbre, puis dans l'enveloppe, puis dans l'urne ── */
  $$('#e-changer .lien').forEach((b) => (b.onclick = () => !occupe && montrer(b.dataset.cat)));
  const DECOR = ['#s-sceller header', '#s-sceller .bas', '#e-changer', '#e-podium'];
  async function preparer() {
    occupe = true; const dep = scene === 'choix' ? $$('.mini').map((m) => m.getBoundingClientRect()) : null;
    $('#e-duo').innerHTML = ['reine', 'roi'].map((c) => carte('div', trouve(choix[c]))).join('');
    $('#e-chute').innerHTML = enveloppe('ouverte'); $('#e-chute').classList.remove('coupe'); $('.dedans-cartes', $('#e-chute')).innerHTML = carte('div', trouve(choix.reine)) + carte('div', trouve(choix.roi));
    $('#e-theatre').classList.remove('vu'); for (const q of [...DECOR, '#e-urne', '#e-ombre', '#e-tampon']) $(q).getAnimations().forEach((x) => x.cancel());
    $('#e-duo').style.visibility = ''; $('#e-sceller').disabled = false; $$('#e-changer .lien').forEach((b) => (b.disabled = false)); const k = $$('#e-duo .carte'); k.forEach((x) => (x.style.opacity = 0));
    anime($('#e-podium'), [{ transform: 'translateY(34px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1100, delay: 260 }); monter(.58);
    await aller('sceller'); await Promise.all(k.map((x, i) => { const a = dep && dep[i], b = x.getBoundingClientRect(); x.style.opacity = ''; // chaque carte grandit et vient se poser sur le piédestal
      return anime(x, [a ? { transform: ecartRect(a, b), opacity: 1 } : { transform: 'translateY(40px)', opacity: 0 }, { transform: 'translateY(-16px)', opacity: 1, offset: .78, easing: 'cubic-bezier(.4,0,.5,1)' }, { transform: 'none', opacity: 1 }], { duration: 1250, delay: 220 * i, easing: 'cubic-bezier(.4,0,.2,1)' }).then(() => x.getAnimations().forEach((y) => y.cancel())); }));
    vibre(5); occupe = false;
  }
  $('#e-sceller').onclick = async () => {
    if (occupe) return; occupe = true; $('#e-sceller').disabled = true; $$('#e-changer .lien').forEach((b) => (b.disabled = true));
    vibre(6); const envoi = parler('/api/vote', { jeton, sceller: true }), th = $('#e-theatre'), env = $('.enveloppe', th), sc = $('.sceau', env), cire = $('.entier img', sc), urne = $('#e-urne'), om = $('#e-ombre'), tp = $('#e-tampon'), dc = $('.dedans-cartes', env), rab = $('.rabat', env);
    for (const [q, n] of [[urne, 'urne'], [om, 'urne-ombre'], [tp, 'tampon']]) if (!q.src) q.src = `/assets/${n}.webp?v=5`;
    sc.style.opacity = 0; cire.src = '/assets/cire.webp'; th.classList.add('vu'); const image = souvenir(), eteindre = { duration: 520 };
    for (const q of DECOR) anime($(q), [{ opacity: 1 }, { opacity: 0 }], eteindre);
    dc.style.transform = 'translateY(-104%)'; dc.style.opacity = 0;
    await anime(env, [{ transform: 'translateY(110%) rotate(3deg)' }, { transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.22,1,.36,1)' });
    // les deux cartes viennent au-dessus de l'enveloppe, puis glissent dedans
    await Promise.all($$('#e-duo .carte').map((k, i) => { const a = k.getBoundingClientRect(), b = $$('.carte', dc)[i].getBoundingClientRect(); return anime(k, [{ transform: 'none' }, { transform: ecartRect(b, a) }], { duration: 900, delay: i * 90, easing: 'cubic-bezier(.55,0,.2,1)' }); }));
    dc.style.opacity = 1; $('#e-duo').style.visibility = 'hidden';
    await anime(dc, [{ transform: 'translateY(-104%)' }, { transform: 'translateY(-34%)', offset: .5, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: 'translateY(0)' }], { duration: 1000, easing: 'cubic-bezier(.5,0,.4,1)' });
    setTimeout(() => (rab.style.zIndex = 4), calme ? 0 : 450);
    await anime(rab, [{ transform: 'perspective(1400px) rotateX(180deg)' }, { transform: 'perspective(1400px) rotateX(0)' }], { duration: 900, easing: 'cubic-bezier(.55,0,.35,1)' });
    // la cire chaude coule et s'étale
    const c = 'translate(-50%,-50%)'; sc.style.opacity = 1;
    await anime(sc, [{ transform: `${c} scale(.12)`, opacity: 0 }, { transform: `${c} scale(.4)`, opacity: 1, offset: .2 }, { transform: `${c} scale(.94)`, offset: .75 }, { transform: `${c} scale(.97)` }], { duration: 900, easing: 'cubic-bezier(.2,.6,.3,1)' });
    // le tampon de laiton descend, appuie, puis dévoile l'empreinte
    const b = sc.getBoundingClientRect(), l = b.width * .8, dh = l * tp.naturalHeight / tp.naturalWidth || l * 1.6; tp.style.width = l + 'px'; tp.style.height = dh + 'px';
    const tx = b.left + b.width / 2 - l / 2, ty = b.top + b.height / 2 - dh + l * .39, P = (x, y, z) => `translate(${tx + x}px,${ty + y}px) scale(${z})`;
    await anime(tp, [{ transform: P(l * 1.1, -l * 2.1, 1.5), opacity: 0 }, { transform: P(l * .5, -l * 1.1, 1.3), opacity: 1, offset: .4 }, { transform: P(0, 0, 1), opacity: 1 }], { duration: 860, easing: 'cubic-bezier(.5,0,.6,1)' });
    tamponner(); vibre(14, true); monter(.85, 2.5); cire.src = '/assets/sceau.webp'; sc.style.transform = c; sc.getAnimations().forEach((x) => x.cancel());
    anime(tp, [{ transform: P(0, 0, 1) }, { transform: P(0, 2, .985) }], { duration: 110 }); await anime(env, [{ transform: 'none' }, { transform: 'scale(.982)' }, { transform: 'none' }], { duration: 420 });
    const [res] = await Promise.all([envoi, pause(420)]);
    await anime(tp, [{ transform: P(0, 2, .985), opacity: 1 }, { transform: P(l * .15, -l * .8, 1.15), opacity: 1, offset: .5 }, { transform: P(l * 1.1, -l * 2.4, 1.5), opacity: 0 }], { duration: 700, easing: 'cubic-bezier(.4,0,.7,.6)' });
    if (res.code !== 200 && res.erreur !== 'scelle') { occupe = false; await lireEtat(); return suite(true); }
    choix.scelle = true; await pause(260);
    // la caméra descend vers l'urne ; l'enveloppe se redresse au-dessus de la fente
    const U = urne.offsetWidth, fente = $('#e-chute').clientHeight, w = env.offsetWidth, h = env.offsetHeight, z = U * .416 / w, dy = fente - 26 - (h * z) / 2 - (env.offsetTop + h / 2), T = (y, a = -11) => `translateY(${y}px) perspective(900px) rotateX(${a}deg) scale(${z})`;
    anime($('.env-ombre', env), [{ opacity: 1 }, { opacity: 0 }], { duration: 420 });
    anime(urne, [{ transform: 'translateY(46%)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 1300, easing: 'cubic-bezier(.3,0,.1,1)' });
    await anime(env, [{ transform: 'translateY(0) perspective(900px) rotateX(0deg) scale(1)' }, { transform: T(dy - 14) }], { duration: 1300, easing: 'cubic-bezier(.4,0,.15,1)' });
    $('#e-chute').classList.add('coupe');
    // son ombre et son reflet arrivent sur le vernis, le bord s'engage, puis le papier file
    anime(om, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-in' });
    await anime(env, [{ transform: T(dy - 14) }, { transform: T(dy + 26 + h * z * .16) }], { duration: 760, easing: 'cubic-bezier(.45,0,.4,1)' });
    await pause(90); const bas = T(dy + 60 + h * z, -11);
    anime(om, [{ opacity: 1 }, { opacity: 1, offset: .45 }, { opacity: 0 }], { duration: 620, easing: 'linear' });
    await anime(env, [{ transform: T(dy + 26 + h * z * .16) }, { transform: T(dy + 26 + h * z * .42), offset: .5, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: bas }], { duration: 760, easing: 'cubic-bezier(.4,0,.6,1)' });
    vibre(8); await anime(urne, [{ transform: 'none' }, { transform: 'translateY(1.5px)' }, { transform: 'none' }], { duration: 120 });
    await Promise.all([pause(900), image]); occupe = false; await fini(); th.classList.remove('vu');
  };

  /* ── La carte « J'ai voté » ── */
  let fichier = null, pret = null;
  const chargeImg = (s) => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = non; i.src = s; });
  const souvenir = (essai = 0) => (pret ??= (async () => {
    await Promise.all(['400 40px Pinyon', '500 40px Cinzel', 'italic 500 40px Cormorant'].map((f) => document.fonts.load(f)));
    const L = 1080, H = 1920, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = L; c.height = H; const souffle = () => pause(30); // on rend la main entre deux dessins : rien ne se fige
    const [a, b] = await Promise.all([chargeImg('/photos/' + trouve(choix.reine).photo), chargeImg('/photos/' + trouve(choix.roi).photo)]);
    // un bulletin : fond uni, les deux cartes du vote côte à côte, et presque rien d'autre
    const M = L / 2, or = (x0, y0, x1, y1) => { const g = x.createLinearGradient(x0, y0, x1, y1); [[0, '#a9782f'], [.22, '#d9ae5e'], [.4, '#fbe8b5'], [.58, '#d2a350'], [.78, '#f3d796'], [1, '#a9782f']].forEach((q) => g.addColorStop(...q)); return g; };
    const arrondi = (a0, b0, l, h, r) => { x.beginPath(); x.moveTo(a0 + r, b0); x.arcTo(a0 + l, b0, a0 + l, b0 + h, r); x.arcTo(a0 + l, b0 + h, a0, b0 + h, r); x.arcTo(a0, b0 + h, a0, b0, r); x.arcTo(a0, b0, a0 + l, b0, r); x.closePath(); };
    const g = x.createRadialGradient(M, 960, 60, M, 960, 1080); g.addColorStop(0, '#6a1013'); g.addColorStop(1, '#2a0508'); x.fillStyle = g; x.fillRect(0, 0, L, H); await souffle();
    const texte = (t, police, taille, cx, y, coul, max = 900) => { x.textAlign = 'center'; x.fillStyle = coul; do { x.font = police.replace('#', taille); taille -= 2; } while (x.measureText(t).width > max && taille > 20); x.fillText(t, cx, y); };
    const une = (im, cx, cy, l, ang, titre, nom) => {
      const h = l * 1.67, hp = l * 1.4; x.save(); x.translate(cx, cy); x.rotate(ang); x.shadowColor = 'rgba(8,0,1,.6)'; x.shadowBlur = 44; x.shadowOffsetY = 26; arrondi(-l / 2, -h / 2, l, h, 26); x.fillStyle = '#0d0b08'; x.fill(); x.shadowColor = 'transparent'; x.clip();
      const e = Math.max(l / im.width, hp / im.height), sx = l / e, sy = hp / e; x.drawImage(im, (im.width - sx) / 2, (im.height - sy) / 2, sx, sy, -l / 2, -h / 2, l, hp); // toute la tenue, le nom dessous
      x.strokeStyle = or(-l / 2, -h / 2, l / 2, h / 2); x.lineWidth = 3; arrondi(-l / 2 + 9, -h / 2 + 9, l - 18, h - 18, 18); x.stroke(); x.beginPath(); x.moveTo(-l / 2 + 9, -h / 2 + hp); x.lineTo(l / 2 - 9, -h / 2 + hp); x.lineWidth = 2; x.stroke();
      texte(titre, 'italic 500 #px Cormorant', 33, 0, h / 2 - 79, '#f5dfa6'); texte(nom, '400 #px Cinzel', 44, 0, h / 2 - 31, '#fff6e2', l - 60); x.restore();
    };
    texte('J’ai voté', '400 #px Pinyon', 232, M, 474, '#fff3da');
    une(a, 294, 960, 446, -.026, 'Ma Reine', trouve(choix.reine).nom); await souffle(); une(b, 786, 960, 446, .026, 'Mon Roi', trouve(choix.roi).nom); await souffle();
    texte('Dakar in December', '400 #px Pinyon', 104, M, 1512, '#f3dca6');
    texte('Votez sur ' + (/^(localhost|[\d.]+)$/.test(location.hostname) ? 'dakarindecember.com' : location.host.replace(/^www\./, '')), '500 #px Cormorant', 44, M, 1602, '#e6cda0');
    await souffle(); const bl = await new Promise((r) => c.toBlob(r, 'image/jpeg', .9)); if (!bl || bl.size < 40000) throw new Error('image vide'); // une image vide ou sans décor est bien plus légère ; on ne relit pas les pixels, cela figeait les petits téléphones
    fichier = new File([bl], 'jai-vote-dakar-in-december.jpg', { type: 'image/jpeg' });
    $('#f-image').src = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(bl); }); // reste une vraie image : appui long pour l'enregistrer
  })().catch(() => { pret = null; return essai < 2 ? pause(400).then(() => souvenir(essai + 1)) : null; }));
  // iPhone : la feuille de partage propose « Enregistrer l'image », seul chemin vers Photos. Ailleurs : téléchargement direct.
  const pomme = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  async function fini() {
    monter(.75, 6); await souvenir(); await aller('fini'); anime($('#f-image'), [{ transform: 'translateY(22px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700 });
    if (!fichier) $('#f-garder').hidden = true; $('#f-note').textContent = '';
  }
  /* Le final : les rideaux se referment, merci. La carte reste à portée de main. */
  async function merci(direct) {
    if (occupe) return; occupe = true;
    if (!direct) { finirSon(); await refermer(); $('#s-fini').hidden = true; } else { finie = true; imprimer('fin'); }
    const [a, b] = ['reine', 'roi'].map((c) => trouve(choix[c])); $('#m-voix').textContent = `${a.nom} et ${b.nom} ont votre voix.`; offrir(); scene = null; await aller('merci'); occupe = false; annoncer();
  }
  /* ── Être prévenu du résultat : seulement si le navigateur sait le faire, et seulement si la personne le demande ── */
  const peutPrevenir = () => window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && Notification.permission !== 'denied' && etat.phase !== 'revele';
  let prevenu = false;
  const limite = (p, ms) => Promise.race([p, new Promise((_, non) => setTimeout(() => non(new Error('lent')), ms))]); // le bouton ne reste jamais bloqué
  function offrir(dit) { const o = !prevenu && !dit && peutPrevenir(), n = $('#m-note'); $('#m-prevenir').hidden = !o; $('#m-prevenir').disabled = false; n.textContent = dit || ''; n.hidden = !dit; $('#m-revoir').className = o ? 'lien' : 'btn clair'; }
  $('#m-prevenir').onclick = async () => {
    const b = $('#m-prevenir'); if (b.disabled) return; b.disabled = true; vibre(5);
    try {
      if ((await Notification.requestPermission()) !== 'granted') return offrir('Sans votre accord, pas de notification. Le résultat s\'affichera sur cette page.');
      await limite(navigator.serviceWorker.register('/sw.js'), 10000); const reg = await limite(navigator.serviceWorker.ready, 10000), { cle } = await (await fetch('/api/prevenir', { cache: 'no-store' })).json();
      const k = Uint8Array.from(atob(cle.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), opt = { userVisibleOnly: true, applicationServerKey: k };
      const abo = await limite(reg.pushManager.subscribe(opt).catch(async () => { const vieux = await reg.pushManager.getSubscription(); if (!vieux) throw new Error('refus'); await vieux.unsubscribe(); return reg.pushManager.subscribe(opt); }), 25000);
      const r = await parler('/api/prevenir', { jeton, abo: abo.toJSON() }); if (r.code !== 200) throw new Error('refus');
      prevenu = true; offrir('C\'est noté. Vous recevrez le résultat sur ce téléphone.');
    } catch (x) { if (x.message === 'lent') { offrir('Connexion trop lente. Réessayez, ou gardez cette page ouverte.'); $('#m-prevenir').hidden = false; $('#m-revoir').className = 'lien'; } else offrir('Ce navigateur n\'a pas accepté. Le résultat s\'affichera sur cette page.'); }
  };
  // Petit message envoyé depuis le panneau : visible sur les pages ouvertes de ceux qui ont voté
  function annoncer() { const a = etat && etat.annonce, q = $('#annonce'); if (!a || !choix.scelle || +memoire.lire('vote-annonce') >= a.t) return; memoire.ecrire('vote-annonce', String(a.t)); $('b', q).textContent = a.titre; $('p', q).textContent = a.texte; q.hidden = false; anime(q, [{ transform: 'translateY(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420 }); }
  $('#annonce button').onclick = () => { $('#annonce').hidden = true; };
  async function revoir() {
    if (occupe) return; occupe = true; vibre(5); anime($('#s-merci'), [{ opacity: 1 }, { opacity: 0 }], { duration: 380 });
    await Promise.all([pause(320), souvenir()]); $('#s-merci').hidden = true; $('#s-merci').getAnimations().forEach((x) => x.cancel()); occupe = false; if (etat.phase === 'revele') { scene = null; return sacre(); }
    scene = null; fini(); await lever();
  }
  $('#m-revoir').onclick = revoir; $('#f-terminer').onclick = () => { vibre(5); merci(); };
  $('#f-garder').onclick = async () => {
    if (!fichier) return;
    if (pomme && navigator.canShare?.({ files: [fichier] })) { try { await navigator.share({ files: [fichier] }); await pause(700); return merci(); } catch (e) { if (e.name === 'AbortError') return; } }
    if (pomme || appli) { const t = pomme ? 'Appuyez longuement sur la carte, ou faites une capture d\'écran.' : 'Faites une capture d\'écran pour garder votre carte.'; $('#f-note').textContent = t; $('#f-voir').click(); const c = document.createElement('p'); c.className = 'conseil'; c.textContent = t; plein.append(c); return void setTimeout(() => anime(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 500 }).then(() => c.remove()), 3200); } // ces navigateurs refusent les téléchargements ; le conseil s'efface pour laisser la carte seule
    const a = document.createElement('a'); a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('#f-note').textContent = 'Carte enregistrée dans vos téléchargements.'; await pause(1900); if (scene === 'fini') merci();
  };
  const plein = $('#plein'); $('#f-voir').onclick = () => { if (!fichier) return; plein.innerHTML = ''; const i = new Image(); i.src = $('#f-image').src; i.alt = $('#f-image').alt; plein.append(i); plein.hidden = false; plein.focus(); };
  plein.onclick = () => { plein.hidden = true; $('#f-voir').focus(); }; addEventListener('keydown', (e) => e.key === 'Escape' && !plein.hidden && plein.click());

  /* ── Résultat, seulement après la révélation dans la salle ── */
  function sacre() {
    if (scene === 'sacre') return; $('#annonce').hidden = true; if (scene) $('#s-' + scene).hidden = true; if (scene && ferme) scene = null; if (ferme) lever(); $('#r-duo').innerHTML = ['reine', 'roi'].map((c) => `<figure>${carte('div', trouve(etat.gagnants[c]), true)}</figure>`).join('');
    aller('sacre'); setTimeout(() => { $$('#r-duo .carte').forEach((k, i) => setTimeout(() => k.classList.remove('cachee'), i * 700)); respirer($$('#r-duo .carte'), { debut: 1000, large: 6000, pas: 200 }); pluieOr($('#r-pluie'), 70); }, 900);
  }

  /* ── Qui voit quoi ── */
  function suite(force) {
    if (occupe) return;
    if (etat.phase === 'revele') return sacre();
    if (choix.scelle && choix.reine && choix.roi) { if (scene !== 'fini' && scene !== 'merci') ferme ? merci(true) : fini(); return; }
    if (avant()) return attendre();
    if (etat.phase === 'ouvert' && modif && scene === 'choix' && !force) return; // il change d'avis : on ne le bouscule pas
    if (etat.phase !== 'ouvert' || !ouverte) { accueil(); if (scene !== 'accueil') { ouverte = false; if (scene) { location.reload(); return; } aller('accueil'); } return; }
    melanger();
    if (choix.reine && choix.roi) { if (scene !== 'sceller' || force) { if (force) scene = null, $('#s-sceller').hidden = true; preparer(); } return; }
    const manque = choix.reine ? 'roi' : 'reine'; if (scene !== 'choix' || manque !== cat) montrer(manque);
  }
  async function lireEtat() { const e = await parler('/api/etat', null, !etat); if (e) { etat = e; decal = e.t - Date.now(); if (scene) annoncer(); } }
  (async () => {
    pieces().then(() => ferme && imprimer()); await lireEtat(); melanger(); if (!coupe && !avant()) setTimeout(preparerSon, 900); if (etat.essai) jeton = null; // essai local : chaque actualisation est un nouveau votant
    if (avant()) {} else if (jeton || cleQR || document.cookie) await Promise.race([entrer(), new Promise((r) => setTimeout(r, 2500))]); else if (etat.phase === 'ouvert') entrer();
    suite(); pieces().then(() => setTimeout(allumer, 60)); if (etat.phase === 'ouvert') setTimeout(() => etat.reine.forEach((n) => { if (n.photo) new Image().src = '/photos/' + n.photo; }), 900), setTimeout(repeter, 2200);
    setInterval(() => { if (scene === 'attente') { compter(); return guetter(); } if (scene === 'accueil' && !occupe) { accueil(); const n = maintenant(); if ((etat.phase === 'attente' && n >= etat.debut) || (etat.phase === 'ouvert' && etat.fin && n >= etat.fin)) { etat.phase = etat.phase === 'attente' ? 'ouvert' : 'clos'; accueil(); } } }, 1000);
    addEventListener('unhandledrejection', () => { if (occupe) { occupe = false; finirVol(true); $('#c-choisir').disabled = false; tire = null; suite(true); } }); // filet de sécurité : jamais d'écran figé
    // Une seule petite demande toutes les 12 à 20 secondes par téléphone
    (async function veille() { await new Promise((r) => setTimeout(r, (scene === 'attente' && !(etat.debut - maintenant() < 600000) ? 45000 : 12000) + Math.random() * 8000)); if (!document.hidden && !occupe) { const p = etat.phase; await lireEtat(); if (p !== etat.phase && !(etat.phase === 'ouvert' && scene === 'choix')) suite(); else if (scene === 'accueil') { melanger(); accueil(); } } veille(); })();
    document.addEventListener('visibilitychange', async () => { if (!document.hidden && !occupe) { await lireEtat(); suite(); } });
  })();
})();
