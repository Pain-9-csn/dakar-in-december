'use strict';
(() => {
  let e = null, cible = 0, decal = 0, voir = false, sigC = '', sigQ = '', tMot = 0;
  const mot = (t) => { const m = $('#mot'); m.textContent = t; m.hidden = !t; clearTimeout(tMot); tMot = setTimeout(() => (m.hidden = true), 4500); };
  async function api(route, corps, brut) {
    let r, o; try { r = await fetch('/api/p/' + route, corps === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': brut ? 'image/jpeg' : 'application/json' }, body: brut ? corps : JSON.stringify(corps) }); o = await r.json(); } catch { throw new Error('Connexion perdue. Réessaie.'); }
    if (r.status === 401 && route !== 'entrer') { $('#app').hidden = true; $('#porte').hidden = false; throw new Error('Connecte-toi de nouveau.'); }
    if (!r.ok) throw new Error(o.erreur === 'reessayer' ? 'Le serveur est occupé. Réessaie.' : o.erreur);
    if (o.nomines) { e = o; decal = e.t - Date.now(); dessiner(); } return o;
  }
  // Tout ce qui touche aux écrans vise soit tous les écrans (cible 0), soit celui choisi
  const lui = () => e.ecrans.find((x) => x.n === cible), vu = (x) => ({ ...e, ecran: { ...e.ecran, ...x?.propre } }), ou = () => (cible ? `sur l'écran ${cible}` : 'sur tous les écrans');
  const regler = (corps, dit) => faire('ecran', { ...corps, ...(cible && { cible }) }, dit);
  const faire = async (route, corps, dit) => { try { await api(route, corps); if (dit) mot(dit); return true; } catch (x) { mot(x.message); return false; } };
  const sur = (t, p, ok) => new Promise((r) => { const d = $('#sur'); $('#sur-t').textContent = t; $('#sur-p').textContent = p; $('#sur-ok').textContent = ok; d.returnValue = 'non'; d.showModal(); d.onclose = () => r(d.returnValue === 'oui'); });

  $('#porte').onsubmit = async (ev) => { ev.preventDefault(); const b = $('#porte button'); b.disabled = true; $('#porte-err').textContent = ''; try { await api('entrer', { mdp: $('#mdp').value }); $('#mdp').value = ''; await api('etat'); } catch (x) { $('#porte-err').textContent = x.message; } b.disabled = false; };

  /* ── Onglets ── */
  // Arrivé en scannant un écran : son code est déjà rempli, il reste à toucher Autoriser
  let codeScan = (/[?&]code=(\d{4})\b/.exec(location.search) || [])[1]; if (codeScan) history.replaceState(null, '', location.pathname);
  const onglets = $$('nav button');
  const onglet = (b) => { onglets.forEach((o) => { const s = o === b; o.setAttribute('aria-selected', s); o.tabIndex = s ? 0 : -1; $('#' + o.getAttribute('aria-controls')).hidden = !s; }); scrollTo(0, 0); };
  onglets.forEach((b, i) => { b.onclick = () => onglet(b); b.onkeydown = (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[ev.key]; if (d) { const n = onglets[(i + d + onglets.length) % onglets.length]; n.focus(); onglet(n); } }; });

  /* ── Affichage ── */
  const pret = (n) => n.photo && n.nom, liste = (c) => Object.entries(e.nomines).filter(([i]) => i.startsWith(c + '-')).map(([id, n]) => ({ id, ...n }));
  function temps() { if (!e) return; const n = Date.now() + decal; entete(e, n); if (lui() && !lui().la) { ecrire($('#e-la b'), 'Hors ligne'); ecrire($('#e-la span'), 'Rouvre la page sur cette télé'); } else direEcran($('#e-la'), vu(lui()), n); for (const x of e.ecrans) { const b = $(`#e-liste [data-n="${x.n}"] span`); if (b) ecrire(b, x.la ? aLEcran(vu(x), n).la : 'Hors ligne'); } }
  function dessiner() {
    $('#porte').hidden = true; $('#app').hidden = false; ecrans(); temps(); const E = vu(lui()).ecran;
    if (codeScan) { $('#e-code').value = codeScan; codeScan = ''; $('#f-code').classList.add('pret'); setTimeout(() => { $('#f-code').scrollIntoView({ block: 'center' }); mot('Écran reconnu. Touche Autoriser.'); }, 60); }
    const p = e.phase, ouvert = p === 'ouvert';
    ecrire($('#v-dit'), { prepare: 'Le vote est fermé. Les cartes restent retournées côté public.', attente: e.debut > e.t ? `${e.complet ? 'Tout est prêt. Ouverture' : 'Ouverture'} automatique le ${jour(e.debut)}, si les dix cartes sont prêtes. D'ici là, le public voit seulement le dos des cartes et le compte à rebours.` : 'L\'heure est passée. Le vote s\'ouvre dès que la dernière carte a sa photo et son prénom.', ouvert: `Fermeture automatique à ${heure(e.fin || 0)}. ${nb(e.scelles)} votes scellés.`, clos: 'Le vote est fermé. Tu peux encore ajouter du temps.', revele: 'La soirée a son Roi et sa Reine.' }[p]);
    for (const c of ['reine', 'roi']) ecrire($('#k-' + c), `${liste(c).filter(pret).length} sur 5`);
    ecrire($('#k-dit'), e.complet ? 'Les cinq Reines et les cinq Rois sont prêts.' : `${e.manque} Le vote et le QR code attendent la dernière.`); $('#b-cartes').hidden = e.complet;
    ecrire($('#g-dit'), e.qr ? `Généré à ${heure(e.qr)}. Il change tout seul chaque minute : seul celui des écrans marche dans la salle.` : e.complet ? 'Tout est prêt. Tu peux le générer.' : 'Il se débloque avec les dix cartes.');
    $('#g-faire').hidden = !!e.qr; $('#g-faire').disabled = !e.complet; $('#g-montrer').hidden = !e.qr; $('#g-code').hidden = !e.qr; if (sigQ !== e.lienQR) { sigQ = e.lienQR; $('#g-code').innerHTML = e.lienQR ? qrSVG(e.lienQR, '#14100a') : ''; }
    $('#b-ouvrir').disabled = !e.complet; const bloque = !e.complet && ['prepare', 'attente'].includes(p); $('[data-vue="qr"]').disabled = !e.qr; $('[data-vue="direct"]').disabled = bloque || (['prepare', 'attente'].includes(p) && !e.essai); $('#b-simu').hidden = !e.essai; affiches(E, bloque); for (const v of ['reines', 'rois', 'portraits']) $(`[data-vue="${v}"]`).disabled = bloque; $('[data-vue="fin"]').disabled = !ouvert; $('[data-vue="duo"]').disabled = !['prepare', 'attente'].includes(p) && !e.essai; $('[data-vue="attente"]').disabled = (bloque && !(e.debut > e.t)) || (!['prepare', 'attente'].includes(p) && !e.essai); fonds();
    $('#v-ouvrir').hidden = !['prepare', 'attente'].includes(p); $('#v-cours').hidden = !['ouvert', 'clos'].includes(p) || e.revele > 0; $('#b-fermer').hidden = !ouvert; $('#v-prog').hidden = p === 'revele' || e.revele > 0;
    $$('[data-vue]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vue === E.mode));
    for (const [q, v] of [['#e-qr', E.qr], ['#e-cartes', E.cartes], ['#f-fondu', E.fondu], ['#f-marge', E.marge], ['#r-suspens', e.ecran.suspens]]) if (document.activeElement !== $(q)) $(q).value = v;
    ecrire($('#e-n'), e.ecrans.length ? 'Un écran de plus ?' : 'Aucun écran pour le moment.');
    const clos = ['clos', 'revele'].includes(p); ecrire($('#r-court'), !clos ? 'Disponible quand le vote est fermé.' : ['Le vote est fermé. Les gagnants attendent d\'être révélés.', 'Le Roi est révélé. La Reine attend.', 'Les deux sont révélés.'][e.revele]);
    ecrire($('#r-dit'), clos ? ['Rien n\'est encore visible par le public. Commence par le Roi : sa carte se retourne sur les écrans de la salle.', 'Le Roi est révélé. La Reine attend.', 'Les deux sont révélés, dans la salle et sur les téléphones.'][e.revele] : 'La révélation se débloque quand le vote est fermé.');
    $('[data-etape="1"]').hidden = e.revele !== 0; $('[data-etape="1"]').disabled = !clos; $('[data-etape="2"]').hidden = e.revele !== 1; $('[data-etape="0"]').hidden = !e.revele; $('#r-prevenir').hidden = e.revele !== 2;
    const nu = e.lien.replace(/^https?:\/\//, '').replace(/\/$/, ''); ecrire($('#l-lien'), nu); ecrire($('#l-lecteur'), nu + '/lecteur');
    const s = JSON.stringify(e.nomines); if (s !== sigC) { sigC = s; for (const c of ['reine', 'roi']) { const g = $(`.cartes[data-cat=${c}]`); g.innerHTML = liste(c).map((n) => `<button type="button" data-id="${n.id}">${carte('span', { nom: '', ...n })}<small class="${n.photo && !n.nom ? 'manque' : ''}">${n.photo ? (n.nom ? 'Modifier' : 'Prénom manquant') : 'Ajouter'}</small></button>`).join(''); } }
    resultats(); annonces();
  }
  /* ── Les écrans, chacun avec son numéro : on choisit celui qu'on commande ── */
  let sigE = '';
  function ecrans() {
    if (cible && !lui()) cible = 0; const l = e.ecrans, x = lui(), s = l.map((y) => y.n).join(), choix = $$('.cibles');
    if (s !== sigE) {
      sigE = s; $('#e-liste').innerHTML = [`<button type="button" data-n="0"><b>Tous les écrans</b><span></span></button>`, ...l.map((y) => `<button type="button" data-n="${y.n}"><b>Écran ${y.n}</b><span></span></button>`)].join('');
      choix.forEach((c) => (c.innerHTML = ['Tous', ...l.map((y) => 'Écran ' + y.n)].map((t, i) => `<button type="button" data-n="${i ? l[i - 1].n : 0}">${t}</button>`).join('')));
    }
    $('#e-liste').hidden = !l.length; choix.forEach((c) => (c.hidden = !l.length)); $$('#e-liste button, .cibles button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.n === cible));
    l.forEach((y) => $(`#e-liste [data-n="${y.n}"]`).classList.toggle('absent', !y.la));
    const part = l.filter((y) => y.propre).length; if (l.length) ecrire($('#e-liste [data-n="0"] span'), part ? `${part} réglé${part > 1 ? 's' : ''} à part` : 'Même image partout');
    $('#e-un').hidden = !x; if (x) { $('#e-reperer').disabled = !x.la; $('#e-suivre').disabled = !x.propre; }
  }
  // Une seule personne par affiche : tout le monde à tour de rôle, les Reines, les Rois, ou quelqu'un de précis
  let sigQui = '';
  function affiches(E, bloque) {
    const l = [...liste('reine'), ...liste('roi')].filter(pret).sort((a, b) => (a.id < b.id ? -1 : 1)), s = JSON.stringify(l.map((x) => [x.id, x.nom])), q = $('#e-qui'); q.disabled = bloque;
    if (s !== sigQui) { sigQui = s; const g = (c, t) => `<optgroup label="${t}">${l.filter((x) => x.id.startsWith(c + '-')).map((x) => `<option value="${x.id}">${echap(x.nom)}</option>`).join('')}</optgroup>`; q.innerHTML = '<option value="tous">Les dix, un par un</option><option value="reine">Les Reines, une par une</option><option value="roi">Les Rois, un par un</option>' + g('reine', 'Une Reine') + g('roi', 'Un Roi'); }
    if (document.activeElement !== q) q.value = E.qui;
  }
  $('#e-qui').onchange = (ev) => { regler({ mode: 'portraits', qui: ev.target.value }, `Affiche changée ${ou()}.`); ev.target.blur(); };
  $$('[data-simu]').forEach((b) => (b.onclick = () => faire('simuler', { quoi: b.dataset.simu }, { ouverture: 'Regarde les écrans : ouverture dans 20 secondes.', votes: 'Les votes arrivent sur les écrans.', fin: 'La dernière minute commence.', gagnants: 'Le rideau se ferme.', debut: 'Titre du gala sur tous les écrans.', personnages: 'Les personnages d\'essai sont revenus.' }[b.dataset.simu])));
  const viser = (ev) => { const b = ev.target.closest('button[data-n]'); if (b) { cible = +b.dataset.n; dessiner(); } };
  $('#e-liste').onclick = viser; $$('.cibles').forEach((c) => (c.onclick = viser));
  $('#e-reperer').onclick = () => regler({ reperer: true }, `L'écran ${cible} affiche son numéro.`);
  $('#e-suivre').onclick = () => regler({ suivre: true }, `L'écran ${cible} suit de nouveau les autres.`);
  $('#e-oublier').onclick = async () => { if (await sur(`Retirer l'écran ${cible} ?`, 'Il redemandera un code pour revenir.', 'Retirer')) regler({ oublier: true }, 'Écran retiré.'); };

  /* ── Les fonds : quatre faits pour le gala, plus tes images ── */
  const FONDS = [['noir', 'Noir et or'], ['rideau', 'Rideau de scène'], ['damas', 'Bordeaux brodé'], ['marbre', 'Marbre noir']]; let sigF = '', pose = false;
  function fonds() {
    const s = JSON.stringify(e.fonds), x = vu(lui()).ecran, ronde = x.ronde || [], perso = !ronde.length && e.fonds.includes(x.fond), genre = ronde.length > 2 ? 'tous' : ronde.length ? 'deux' : 'un';
    if (s !== sigF) { sigF = s; $('#f-liste').innerHTML = [...FONDS.map(([i, n]) => [i, n, `/assets/vignette-${i}.webp?v=2`]), ...e.fonds.map((i, k) => [i, `Ton image ${k + 1}`, `/photos/${i}`])].map(([i, n, u]) => `<button type="button" data-fond="${echap(i)}"><img src="${echap(u)}" alt="" width="480" height="270" decoding="async"><span>${n}</span></button>`).join(''); }
    $$('[data-fond]').forEach((b) => b.setAttribute('aria-pressed', ronde.length ? ronde.includes(b.dataset.fond) : b.dataset.fond === x.fond)); $$('[data-ronde]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ronde === genre));
    $('#f-aide').hidden = genre === 'un'; ecrire($('#f-aide'), genre === 'deux' ? 'Ces deux fonds changent toutes les 20 secondes. Touche un autre fond pour changer la paire.' : 'Les fonds dorés défilent, 20 secondes chacun. Touche un fond pour garder seulement celui-là.');
    $('#f-retirer').hidden = !perso; $('#f-ombre').hidden = !perso && !ronde.some((i) => e.fonds.includes(i)); $('#f-ajouter').disabled = pose || e.fonds.length >= 8;
    if (!pose && document.activeElement !== $('#f-voile')) $('#f-voile').value = x.voile; ecrire($('#f-dit'), $('#f-voile').value + ' %');
    const r = $('#e-rideau'); r.setAttribute('aria-pressed', x.rideau); ecrire(r, x.rideau ? 'Ouvrir le rideau' : 'Fermer le rideau');
  }
  const toutFond = () => [...FONDS.map(([i]) => i), ...e.fonds];
  $('#f-liste').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; const f = b.dataset.fond, r = vu(lui()).ecran.ronde || [];
    if (r.length !== 2) return regler({ fond: f }, `Fond changé ${ou()}.`); if (r.includes(f)) return mot('Ce fond est déjà dans la paire. Touche un autre fond.'); regler({ ronde: [r[1], f] }, `Paire changée ${ou()}.`); };
  $('#f-alterne').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; const x = vu(lui()).ecran, t = toutFond(), g = b.dataset.ronde;
    if (g === 'un') return regler({ fond: x.fond }, `Un seul fond ${ou()}.`); regler({ ronde: g === 'tous' ? t : [x.fond, x.fond === 'noir' ? 'rideau' : 'noir'] }, `Les fonds alternent ${ou()}.`); };
  $('#e-rideau').onclick = () => regler({ rideau: !vu(lui()).ecran.rideau });
  let tV = 0; $('#f-voile').oninput = (ev) => { ecrire($('#f-dit'), ev.target.value + ' %'); clearTimeout(tV); tV = setTimeout(() => regler({ voile: +ev.target.value }), 220); };
  for (const [q, k] of [['#f-fondu', 'fondu'], ['#f-marge', 'marge'], ['#r-suspens', 'suspens']]) $(q).onchange = (ev) => regler({ [k]: +ev.target.value }, 'Réglage enregistré.');
  $('#f-ajouter').onclick = () => { $('#f-fichier').value = ''; $('#f-fichier').click(); };
  $('#f-fichier').onchange = async (ev) => { // recadrée au format de la télé, allégée, sans métadonnées
    const f = ev.target.files[0]; if (!f) return; const b = $('#f-ajouter'), u = URL.createObjectURL(f); pose = true; b.disabled = true; b.textContent = 'Envoi en cours';
    try {
      const i = new Image(); i.src = u; await i.decode().catch(() => { throw new Error('Image illisible. Essaie en JPG ou PNG.'); });
      const c = document.createElement('canvas'), W = 2560, H = 1440, z = Math.max(W / i.naturalWidth, H / i.naturalHeight), x = c.getContext('2d'); c.width = W; c.height = H; x.imageSmoothingQuality = 'high'; x.drawImage(i, (W - i.naturalWidth * z) / 2, (H - i.naturalHeight * z) / 2, i.naturalWidth * z, i.naturalHeight * z);
      let b2; for (const q of [.85, .75, .62, .48, .3]) { b2 = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); if (b2.size < 1.8e6) break; } // le serveur refuse au-delà de 2 Mo
      await api('fond' + (cible ? '?cible=' + cible : ''), b2, true); mot(i.naturalWidth < 1600 ? 'Image ajoutée. Elle est petite : elle sera un peu floue sur la télé.' : 'Image ajoutée et affichée.');
    } catch (x) { mot(x.message); }
    URL.revokeObjectURL(u); pose = false; b.textContent = 'Ajouter une image'; if (e) fonds();
  };
  $('#f-retirer').onclick = async () => { if (await sur('Retirer cette image ?', 'Elle disparaît du panneau et des écrans. Le fond Noir et or revient.', 'Retirer')) faire('fond?retirer=' + vu(lui()).ecran.fond, {}, 'Image retirée.'); };
  let sigG = '', sigA = '';
  function resultats() {
    poserChiffres(e); poserRythme($('#s-rythme'), e);
    const fini = ['clos', 'revele'].includes(e.phase); ecrire($('#g-titre'), fini ? 'Les gagnants' : 'En tête pour le moment'); ecrire($('#s-dit'), voir ? 'Visible par toi et par les organisateurs.' : 'Touche Afficher plus haut pour voir les chiffres.');
    $('#s-voile').hidden = voir; $('#g-duo').hidden = !voir; $('#s-liste').hidden = !voir;
    if (voir) { const sg = JSON.stringify([e.resultats, e.nomines]); if (sigG !== sg) { sigG = sg; $('#g-duo').innerHTML = duoHTML(e); } poserClassement($('#s-liste'), e); }
    $('#b-voir').textContent = voir ? 'Cacher' : 'Afficher'; $('#b-voir').setAttribute('aria-pressed', voir);
    const al = e.alertes, h = al.length ? al.map((a) => `<div class="al ${a.ecarte ? 'hors' : ''}"><p>${a.n} votes d'appareils identiques sur le même réseau, un toutes les ${a.rythme} s. ${voir ? `${a.voix} pour ${echap(e.nomines[a.pour]?.nom || '')}.` : 'Tous ou presque pour la même personne.'}</p><button data-g="${echap(a.g)}" data-oui="${a.ecarte ? '' : 1}">${a.ecarte ? 'Remettre' : 'Mettre de côté'}</button></div>`).join('') : '<p class="aide">Rien à signaler.</p>'; if ($('#s-al').innerHTML !== h) $('#s-al').innerHTML = h;
    const v = e.ouvertUneFois; for (const q of ['#c-mode', '#c-salle', '#f-calcul button']) $(q).disabled = v; const sm = $('#c-mode'); if (!$('#f-calcul').contains(document.activeElement)) { sm.value = e.calcul.mode; $('#c-salle').value = e.calcul.salle; }
    ecrire($('#c-dit'), (e.calcul.mode === 'poids' ? `La salle pèse ${e.calcul.salle} %, internet ${100 - e.calcul.salle} %.` : 'Chaque voix compte pareil.') + (v ? ' Verrouillé depuis l\'ouverture.' : ''));
  }
  /* ── Annonces ── */
  function annonces() {
    const rev = e.phase === 'revele', g = e.gagnants?.map((i) => e.nomines[i].nom), der = e.annonces[0], cours = der && !der.fini, deja = e.annonces.some((a) => a.genre === 'resultat' && g && a.texte.startsWith(`${g[0]} et ${g[1]} `));
    ecrire($('#a-dit'), !rev ? 'Disponible quand le Roi et la Reine sont révélés, pour ne rien gâcher dans la salle.' : deja ? 'C\'est envoyé. Tu peux renvoyer si besoin.' : 'Tout est révélé. Tu peux prévenir les votants.');
    ecrire($('#a-apercu'), rev ? `${g[0]} et ${g[1]} sont couronnés. Touchez pour les voir.` : 'Les deux prénoms s\'afficheront ici après la révélation.');
    $('#a-resultat').disabled = !rev || cours; ecrire($('#a-resultat'), deja ? 'Renvoyer les gagnants' : 'Envoyer les gagnants'); $('#f-message .or').disabled = cours;
    ecrire($('#a-n'), e.abonnes ? `${nb(e.abonnes)} ${e.abonnes > 1 ? 'votants ont demandé' : 'votant a demandé'} une notification, sur ${nb(e.scelles)} ${e.scelles > 1 ? 'votes scellés' : 'vote scellé'}.` : 'Personne n\'a encore demandé de notification.');
    const h = e.annonces.map((a) => `<div class="envoi"><p><b>${heure(a.t)}</b> ${echap(a.texte)}</p><small>${a.fini ? (a.total ? `${nb(a.ok)} ${a.ok > 1 ? 'notifications envoyées' : 'notification envoyée'}${a.parti + a.echec ? `, ${nb(a.parti + a.echec)} non ${a.parti + a.echec > 1 ? 'remises' : 'remise'}` : ''}` : 'Affiché sur les pages ouvertes seulement') : `Envoi en cours, ${nb(a.ok + a.parti + a.echec)} sur ${nb(a.total)}`}</small></div>`).join('') || '<p class="aide">Aucun message pour le moment.</p>'; if (sigA !== h) { sigA = h; $('#a-liste').innerHTML = h; }
  }
  const pour = () => (e.abonnes ? `${nb(e.abonnes)} ${e.abonnes > 1 ? 'téléphones vont' : 'téléphone va'} le recevoir tout de suite. Impossible de le reprendre ensuite.` : 'Personne n\'a demandé de notification : il s\'affichera seulement sur les pages ouvertes.');
  $('#r-aller').onclick = () => onglet($('#t-resultats')); $('#r-prevenir').onclick = () => onglet($('#t-annonces'));
  $('#a-resultat').onclick = async () => { if (await sur('Envoyer les gagnants ?', pour(), 'Envoyer')) faire('annoncer', { genre: 'resultat' }, 'Annonce envoyée.'); };
  const reste = () => ecrire($('#a-reste'), String(140 - $('#a-texte').value.length)); $('#a-texte').oninput = reste;
  $$('[data-modele]').forEach((b) => (b.onclick = () => { $('#a-texte').value = b.dataset.modele; reste(); }));
  $('#f-message').onsubmit = async (ev) => { ev.preventDefault(); const t = $('#a-texte').value.trim(); if (!t) return; if (await sur('Envoyer ce message ?', pour(), 'Envoyer') && await faire('annoncer', { genre: 'message', texte: t }, 'Message envoyé.')) { $('#a-texte').value = ''; reste(); } };
  $('#b-voir').onclick = () => { voir = !voir; resultats(); };
  $('#s-al').onclick = (ev) => { const b = ev.target.closest('button'); if (b) faire('ecarter', { g: b.dataset.g, oui: !!b.dataset.oui }, b.dataset.oui ? 'Votes mis de côté. Tu peux les remettre.' : 'Votes remis.'); };

  /* ── Soirée ── */
  $('#k-aller').onclick = () => onglet($('#t-cartes'));
  $('#g-faire').onclick = () => faire('qr', { action: 'generer' }, 'QR code généré.'); $('#g-montrer').onclick = () => faire('ecran', { mode: 'qr' }, 'QR code affiché sur tous les écrans.');
  $('#b-ouvrir').onclick = async () => { const m = +$('#v-min').value; if (await sur('Ouvrir le vote ?', `Il se fermera tout seul dans ${m} minutes. Le calcul sera verrouillé.${e.qr ? '' : ' Attention : le QR code de la salle n\'est pas encore généré.'}`, 'Ouvrir')) faire('temps', { action: 'ouvrir', minutes: m }, 'Le vote est ouvert.'); };
  $('#b-fermer').onclick = async () => { if (await sur('Fermer le vote ?', 'Plus personne ne pourra voter. Tu pourras encore ajouter du temps.', 'Fermer')) faire('temps', { action: 'fermer' }, 'Le vote est fermé.'); };
  $$('[data-plus]').forEach((b) => (b.onclick = () => faire('temps', { action: 'prolonger', minutes: +b.dataset.plus }, `${b.dataset.plus} minutes ajoutées.`)));
  $('#v-prog').ontoggle = () => { const l = (t) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16), d = e.debut || Date.parse('2026-12-30T21:00'); $('#d-debut').value = l(d); $('#d-fin').value = l(e.fin || d + 3600000 * 1.5); };
  $('#f-prog').onsubmit = async (ev) => { ev.preventDefault(); const d = +new Date($('#d-debut').value); if (await faire('temps', { action: 'programmer', debut: e.phase === 'ouvert' ? e.debut : d, fin: +new Date($('#d-fin').value) })) { mot(e.debut > e.t ? `Chrono relancé. Ouverture le ${jour(e.debut)}.` : 'Heures enregistrées.'); $('#v-prog').ontoggle(); } };
  $$('[data-vue]').forEach((b) => (b.onclick = () => regler({ mode: b.dataset.vue }, b.dataset.vue === 'auto' && !e.complet ? 'Noté. Les images défileront quand les dix cartes seront prêtes.' : '')));
  $('#e-qr').onchange = (ev) => regler({ qr: +ev.target.value }); $('#e-cartes').onchange = (ev) => regler({ cartes: +ev.target.value });
  $('#f-code').onsubmit = async (ev) => { ev.preventDefault(); try { const r = await api('accepter', { code: $('#e-code').value.trim() }); mot(`C'est l'écran ${r.nouveau}.`); $('#e-code').value = ''; $('#f-code').classList.remove('pret'); } catch (x) { mot(x.message); } };
  $$('[data-etape]').forEach((b) => (b.onclick = async () => { const n = +b.dataset.etape; if (n && !(await sur(n === 1 ? 'Révéler le Roi ?' : 'Révéler la Reine ?', (n === 1 && (e.resultats.roi.egalite || e.resultats.reine.egalite) ? `Attention, égalité parfaite en tête chez ${e.resultats.roi.egalite && e.resultats.reine.egalite ? 'les Rois et les Reines' : e.resultats.roi.egalite ? 'les Rois' : 'les Reines'}. Tu peux annuler et ajouter 5 minutes de vote. ` : '') + (e.ecran.suspens ? `Le rideau se ferme, ${e.ecran.suspens} secondes de compte à rebours, puis la carte se retourne sur tous les écrans.` : 'La carte se retourne tout de suite sur tous les écrans.'), 'Révéler'))) return; faire('reveler', { etape: n }); }));
  const copier = async (t) => { try { await navigator.clipboard.writeText(t); mot('Lien copié.'); } catch { mot(t); } }; $('#b-lien').onclick = () => copier(e.lien); $('#b-lecteur').onclick = () => copier(e.lien + 'lecteur');
  $('#b-sortir').onclick = async () => { if (await sur('Se déconnecter ?', 'Le vote continue. Il faudra le mot de passe pour revenir.', 'Se déconnecter')) { await api('sortir', {}).catch(() => {}); location.reload(); } };
  $('#f-calcul').onsubmit = (ev) => { ev.preventDefault(); faire('calcul', { mode: $('#c-mode').value, salle: +$('#c-salle').value }, 'Calcul enregistré.'); };
  $('#b-verif').onclick = async () => { try { const r = await api('verifier'); $('#o-verif').textContent = r.bon ? `Journal intact, ${nb(r.n)} lignes.` : `Le journal a été modifié à la ligne ${r.n + 1}.`; } catch (x) { mot(x.message); } };
  $('#f-vider').onsubmit = async (ev) => { ev.preventDefault(); if (await faire('repartir', { mot: $('#x-mot').value.trim(), cartes: $('#x-cartes').checked }, 'Urne vide. Prête pour la soirée.')) { $('#x-mot').value = ''; $('#x-cartes').checked = false; } };

  /* ── Atelier photo ── */
  const at = $('#atelier'), toile = $('#at-toile'), ctx = toile.getContext('2d', { willReadFrequently: true }), L = 900, H = 1260; let img = null, vue = { z: 1, x: 0, y: 0 }, id = null, file = [], doigts = new Map(), courbe = null, viseCat = null, prise = 'large', prises = {};
  // Photo plus haute que la carte : on garde toute la personne, le décor est prolongé en flou sur les côtés
  const mini = () => (img ? Math.min(1, Math.min(L / img.width, H / img.height) / Math.max(L / img.width, H / img.height)) : 1);
  let flou = null, flouDe = null, marge = null;
  function decor() { if (flouDe === img) return flou; let c = img, k = 320; while (k >= 10) { const d = document.createElement('canvas'); d.width = k; d.height = Math.round(k * 1.4); const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; if (c === img) { const q = Math.max(d.width / img.width, d.height / img.height); x.drawImage(img, (d.width - img.width * q) / 2, (d.height - img.height * q) / 2, img.width * q, img.height * q); } else x.drawImage(c, 0, 0, d.width, d.height); c = d; k /= 2; } while (c.width < L) { const d = document.createElement('canvas'); d.width = Math.min(L, c.width * 2); d.height = Math.round(d.width * 1.4); const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, d.width, d.height); c = d; } flou = c; flouDe = img; return c; }
  const fond = () => ctx.drawImage(decor(), 0, 0, L, H);
  function bords(px, py, w, h) { marge ??= Object.assign(document.createElement('canvas'), { width: L, height: H }); const x = marge.getContext('2d'), f = 46; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, L, H); x.drawImage(decor(), 0, 0, L, H); x.globalCompositeOperation = 'destination-in'; const v = w < L - 1, a = v ? px : py, t = v ? w : h, g = v ? x.createLinearGradient(a, 0, a + t, 0) : x.createLinearGradient(0, a, 0, a + t); g.addColorStop(0, '#000'); g.addColorStop(f / t, 'transparent'); g.addColorStop(1 - f / t, 'transparent'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, L, H); return marge; }
  function peindre(final) {
    ctx.fillStyle = '#14100b'; ctx.fillRect(0, 0, L, H); toile.style.filter = 'none'; if (!img) return; const s = Math.max(L / img.width, H / img.height) * vue.z; if (vue.z < .999) fond(); const w = img.width * s, h = img.height * s;
    const bx = Math.abs(w - L) / 2, by = Math.abs(h - H) / 2; vue.x = Math.max(-bx, Math.min(bx, vue.x)); vue.y = Math.max(-by, Math.min(by, vue.y));
    ctx.imageSmoothingQuality = final ? 'high' : 'medium'; const px = (L - w) / 2 + vue.x, py = (H - h) / 2 + vue.y; ctx.drawImage(img, px, py, w, h);
    if (vue.z < .999) { ctx.save(); ctx.drawImage(bords(px, py, w, h), 0, 0); ctx.restore(); } // les bords de la photo se fondent dans le décor flou
    const lum = $('#at-lum').checked && courbe; toile.style.filter = lum && !final ? `brightness(${courbe.b}) contrast(${courbe.c})` : 'none';
    if (lum && final) { const d = ctx.getImageData(0, 0, L, H), t = Uint8ClampedArray.from({ length: 256 }, (_, v) => (Math.min(255, v * courbe.b) - 127.5) * courbe.c + 127.5); for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = t[d.data[i + k]]; ctx.putImageData(d, 0, 0); }
  }
  function mesurer() { // remonte doucement une photo trop sombre ou trop plate, sans changer la peau
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64; x.drawImage(img, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data, l = []; for (let i = 0; i < d.length; i += 4) l.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]); l.sort((a, b) => a - b);
    const haut = l[l.length * .97 | 0], ecart = haut - l[l.length * .05 | 0]; courbe = { b: Math.min(1.35, Math.max(.94, 225 / Math.max(haut, 1))).toFixed(3), c: Math.min(1.1, Math.max(1, 190 / Math.max(ecart, 1))).toFixed(3) };
  }
  // Deux prises, deux photos : la large montre la tenue, la serrée le visage. Sans photo serrée à elle, la large est recadrée
  let imgs = {}, courbes = {}, stock = {}, tour = 0;
  const propre = (p) => imgs[p] || (p === 'serree' && !stock.serree ? imgs.large : null);
  const place = (v) => { const s = Math.max(L / img.width, H / img.height) * v.z; return { s, px: (L - img.width * s) / 2 + v.x, py: (H - img.height * s) / 2 + v.y }; };
  function cadrer(p) {
    if (img) prises[prise] = { ...vue }; prise = p; img = propre(p); courbe = img && courbes[imgs[p] ? p : 'large']; const garde = !img && stock[p], n = ++tour;
    if (img) { $('#at-zoom').min = mini(); vue = { ...prises[p] }; $('#at-zoom').value = vue.z; } peindre(); if (img) prises[p] = { ...vue };
    if (garde) { const k = new Image(); k.onload = () => { if (n === tour) ctx.drawImage(k, 0, 0, L, H); }; k.src = '/photos/' + garde; }
    $$('[data-prise]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.prise === p)); $('#at-zoom').disabled = !img; $('#at-cadre').classList.toggle('pris', !!(img || garde));
    $('#at-choisir').textContent = imgs[p] || garde ? 'Changer la photo' : img ? 'Mettre une autre photo' : 'Choisir une photo';
    $('#at-aide').textContent = p === 'large' ? 'La tenue entière, de la tête aux pieds.' : 'Le visage, dans le haut du cadre.';
  }
  $('#at-prises').onclick = (ev) => { const b = ev.target.closest('button'); if (b) cadrer(b.dataset.prise); };
  async function prendre(f) {
    $('#at-err').textContent = ''; let b;
    try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { $('#at-err').textContent = /hei[cf]/i.test(f.type + f.name) ? 'Photo HEIC : demande un JPEG au photographe, ou envoie-la depuis ton iPhone.' : 'Cette photo ne s\'ouvre pas. Essaie un JPEG.'; return; }
    const p = prise; if (img) prises[p] = { ...vue }; const m = Math.min(1, 3200 / Math.max(b.width, b.height)); img = document.createElement('canvas'); img.width = b.width * m; img.height = b.height * m; const x = img.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, img.width, img.height); b.close();
    if (p === 'large' && stock.large && !stock.deux) stock = {}; // la carte n'avait qu'une photo pour les deux prises : la nouvelle la remplace partout
    mesurer(); imgs[p] = img; courbes[p] = courbe; const z = img.height / img.width > 1.4 ? mini() : 1; prises[p] = { z, x: 0, y: 1e9 }; if (p === 'large' && !imgs.serree) prises.serree = { z: Math.min(3.5, z * 2.1), x: 0, y: 1e9 }; img = null; cadrer(p);
  }
  function ouvrir(i, f) {
    id = i; const n = e.nomines[i], c = i.split('-')[0]; img = null; imgs = {}; courbes = {}; prises = {}; stock = { large: n.large, serree: n.photo, deux: n.deux }; vue = { z: 1, x: 0, y: 0 }; $('#at-titre').textContent = `${NOMCAT[c]} ${ROMAIN[i.split('-')[1] - 1]}`; $('#at-nom').value = n.nom || ''; $('#at-err').textContent = ''; $('#at-retirer').hidden = !n.photo && !n.nom; $('#at-retirer').disabled = e.ouvertUneFois; cadrer('large'); if (!at.open) at.showModal(); if (f) prendre(f); if (matchMedia('(hover:hover)').matches) $('#at-nom').focus();
  }
  function suivant() { const f = file.shift(); if (!f) { at.close(); return; } const v = liste(viseCat).find((n) => !n.photo); if (!v) { file = []; at.close(); mot('Les cinq places sont prises.'); return; } ouvrir(v.id, f); }
  $('#p-cartes').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; const inp = $('#fichiers'); if (b.dataset.id) { file = []; ouvrir(b.dataset.id); } else if (b.dataset.plusieurs) { viseCat = b.dataset.plusieurs; inp.multiple = true; inp.value = ''; inp.click(); } };
  $('#at-choisir').onclick = () => { viseCat = null; const i = $('#fichiers'); i.multiple = false; i.value = ''; i.click(); };
  $('#fichiers').onchange = (ev) => { const f = [...ev.target.files]; if (!f.length) return; if (at.open) prendre(f[0]); else { file = f; suivant(); } };
  const cad = $('#at-cadre'), ech = () => L / cad.clientWidth, dist = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  cad.onpointerdown = (ev) => { if (ev.target.id === 'at-choisir' || !img) return; cad.setPointerCapture(ev.pointerId); doigts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); };
  cad.onpointermove = (ev) => { const p = doigts.get(ev.pointerId); if (!p) return; const av = doigts.size === 2 ? dist() : 0, dx = ev.clientX - p.x, dy = ev.clientY - p.y; p.x = ev.clientX; p.y = ev.clientY; if (doigts.size === 2) { vue.z = Math.min(3.5, Math.max(mini(), vue.z * dist() / av)); $('#at-zoom').value = vue.z; } vue.x += dx * ech() / doigts.size; vue.y += dy * ech() / doigts.size; peindre(); };
  cad.onpointerup = cad.onpointercancel = (ev) => doigts.delete(ev.pointerId);
  cad.addEventListener('wheel', (ev) => { if (!img) return; ev.preventDefault(); vue.z = Math.min(3.5, Math.max(mini(), vue.z * (1 - ev.deltaY * .001))); $('#at-zoom').value = vue.z; peindre(); }, { passive: false });
  $('#at-zoom').oninput = (ev) => { if (!img) return; const z = +ev.target.value, k = z / vue.z; vue.z = z; vue.x *= k; vue.y *= k; peindre(); }; $('#at-lum').onchange = () => { if (img) peindre(); };
  $('#at-annuler').onclick = () => { file = []; at.close(); }; at.oncancel = () => (file = []);
  $('#at-retirer').onclick = async () => { if (await faire('nomine', { id, retirer: true }, 'Carte vidée.')) at.close(); };
  $('#at-form').onsubmit = async (ev) => {
    ev.preventDefault(); const b = $('#at-ok'), nom = $('#at-nom').value.trim(); if (!imgs.large && !imgs.serree && !e.nomines[id].photo) { $('#at-err').textContent = 'Choisis d\'abord une photo.'; return; } if (!nom) { $('#at-err').textContent = 'Écris le prénom.'; return; }
    b.disabled = true; b.textContent = 'Envoi';
    try {
      const rendre = (p) => { cadrer(p); peindre(true); const jpeg = (c, k) => new Promise((r) => c.toBlob(r, 'image/jpeg', k)), t = document.createElement('canvas'); t.width = 640; t.height = 896; const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(toile, 0, 0, 640, 896); return Promise.all([jpeg(toile, .84), jpeg(t, .74)]); },
        envoyer = async ([b, leger], q = '') => { await api(`photo?id=${id}${q}`, b, true); await api(`photo?id=${id}&petite=${/large=/.test(q) ? 'large' : 'serree'}`, leger, true); }, la = '&large=0.262,0,0.476&deux=1';
      if (imgs.large && !imgs.serree && !stock.serree) { // une seule photo : la serrée est prise dedans
        const serree = await rendre('serree'), a = place(vue), large = await rendre('large'), g = place(vue), k = g.s / a.s; await envoyer(k < .92 ? serree : large); if (k < .92) await envoyer(large, `&large=${[(g.px - a.px * k) / L, (g.py - a.py * k) / H, k].map((v) => v.toFixed(5)).join()}`);
      } else { if (imgs.serree) await envoyer(await rendre('serree'), stock.large ? '&garde=1' : ''); if (imgs.large) await envoyer(await rendre('large'), la); }
      if (img) peindre();
      await api('nomine', { id, nom }); mot(`Carte de ${nom} enregistrée.`); viseCat ??= id.split('-')[0]; suivant(); } catch (x) { $('#at-err').textContent = x.message; }
    b.disabled = false; b.textContent = 'Enregistrer';
  };

  const veille = async () => { if (!document.hidden && !$('#app').hidden) await api('etat').catch((x) => mot(x.message)); setTimeout(veille, 2000); };
  api('etat').catch(() => {}).finally(() => { if (!e) $('#porte').hidden = false; setTimeout(veille, 2000); }); setInterval(temps, 500);
})();
