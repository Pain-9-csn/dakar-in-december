'use strict';
(() => {
  let e = null, decal = 0, voir = true, sig = '', rate = 0;
  const mot = (t) => { const m = $('#mot'); m.textContent = t; m.hidden = !t; };
  const porte = () => { e = null; $('#app').hidden = true; $('#porte').hidden = false; };
  async function lire() {
    let r, o; try { r = await fetch('/api/l/etat', { cache: 'no-store' }); o = await r.json(); } catch { if (++rate > 2) mot('Connexion perdue. Les chiffres reviendront tout seuls.'); return; }
    if (r.status === 401) return porte(); if (!r.ok) return; if (rate > 2) mot(''); rate = 0; e = o; decal = e.t - Date.now(); dessiner();
  }
  function vivre() { if (!e) return; const n = Date.now() + decal; entete(e, n); direEcran($('#e-la'), e, n); }
  function dessiner() {
    $('#porte').hidden = true; $('#app').hidden = false; vivre(); poserChiffres(e); poserRythme($('#s-rythme'), e);
    ecrire($('#g-titre'), ['clos', 'revele'].includes(e.phase) ? 'Les gagnants' : 'En tête pour le moment'); ecrire($('#s-dit'), e.calcul.mode === 'poids' ? `La salle pèse ${e.calcul.salle} %, internet ${100 - e.calcul.salle} %.` : 'Chaque voix compte pareil.');
    $('#s-voile').hidden = voir; $('#g-duo').hidden = !voir; $('#b-detail').hidden = !voir; ecrire($('#b-voir'), voir ? 'Cacher' : 'Afficher'); $('#b-voir').setAttribute('aria-pressed', voir);
    if (voir) { const s = JSON.stringify([e.resultats, e.nomines]); if (s !== sig) { sig = s; $('#g-duo').innerHTML = duoHTML(e); } poserClassement($('#s-liste'), e); }
  }
  $('#b-voir').onclick = () => { voir = !voir; dessiner(); };
  $('#porte').onsubmit = async (ev) => { ev.preventDefault(); const b = $('#porte button'), err = $('#porte-err'); b.disabled = true; err.textContent = ''; try { const r = await fetch('/api/l/entrer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mdp: $('#mdp').value }) }), o = await r.json(); if (r.ok) { $('#mdp').value = ''; await lire(); } else err.textContent = o.erreur; } catch { err.textContent = 'Connexion perdue. Réessayez.'; } b.disabled = false; };
  $('#b-sortir').onclick = async () => { await fetch('/api/l/sortir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {}); porte(); };
  const veille = async () => { if (!document.hidden && !$('#app').hidden) await lire(); setTimeout(veille, 3000); };
  lire().finally(() => { if (!e) $('#porte').hidden = false; setTimeout(veille, 3000); }); setInterval(vivre, 500);
})();
