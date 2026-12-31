'use strict';
/* Partagé par le panneau et la page des organisateurs : en-tête, classement, rythme, image à l'écran */
const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const jour = (t) => `${new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${heure(t)}`;
const nb = (n) => n.toLocaleString('fr-FR'), virg = (x) => x.toFixed(1).replace('.', ',');
const ecrire = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const NOMCAT = { reine: 'Reine', roi: 'Roi' };
function entete(e, n) {
  const p = e.phase, prets = Object.values(e.nomines).filter((x) => x.photo && x.nom).length;
  const [titre, gros, sous] = { prepare: ['En préparation', `${prets} sur 10`, 'cartes prêtes'], attente: e.debut > n ? ['Vote programmé', duree(e.debut - n), `avant l'ouverture, le ${jour(e.debut)}`] : ['Le vote attend les cartes', `${prets} sur 10`, 'Il s\'ouvre dès que les dix sont prêtes'], ouvert: ['Vote ouvert', duree(e.fin - n), `avant la fermeture, à ${heure(e.fin || 0)}`], clos: ['Vote fermé', heure(e.fin || 0), 'heure de fermeture'], revele: ['Résultat révélé', 'Bravo', 'La Reine et le Roi sont couronnés'] }[p];
  ecrire($('#h-phase'), titre); ecrire($('#h-gros'), gros); ecrire($('#h-temps'), sous); ecrire($('#h-n'), nb(e.votants)); ecrire($('#h-mot'), e.votants > 1 ? 'votants' : 'votant'); $('#h-essai').hidden = !e.essai;
}
/* Ce que montrent les télés : même calcul que la page écran */
function aLEcran(e, n) {
  const l = surAffiche(Object.keys(e.nomines).sort().map((id) => ({ id, ...e.nomines[id] })).filter((x) => x.photo && x.nom), e.ecran), p = programme(e, n, e.aQR, l.length), s = e.suspens;
  if (s && n < s.t) return { la: 'Suspense', note: `Révélation dans ${Math.ceil((s.t - n) / 1000)} s` };
  if (e.ecran.rideau) return { la: 'Rideau fermé', note: `Derrière : ${VUES[p.vue]}` };
  if (p.attend) return { la: VUES[p.vue], note: 'Le reste attend les dix cartes' };
  if (p.vue === 'portraits' && l.length) { const x = l[p.i % l.length]; return { la: `${NOMCAT[x.id.split('-')[0]]} ${x.nom}`, note: p.puis ? 'Affiches, puis ' + VUES[p.puis] : l.length > 1 ? 'Une affiche toutes les 8 s' : 'Affiche fixe' }; }
  return { la: VUES[p.vue], puis: VUES[p.puis], dans: p.dans };
}
function direEcran(el, e, n) { const x = aLEcran(e, n); ecrire($('b', el), x.la); ecrire($('span', el), x.note || (x.puis ? `${x.puis} dans ${x.dans} s` : 'Image fixe')); }
/* Qui mène, et de combien */
function meneur(e, c) {
  const r = e.resultats[c], [x, y] = r.liste; if (!x || !(r.S + r.N)) return { mot: 'Pas encore de vote.' }; const n = echap(e.nomines[x.id].nom); if (!y) return { id: x.id, note: x.note, mot: `${n} est seul en course.` };
  const d = x.note - y.note, m = echap(e.nomines[y.id].nom); return { id: x.id, note: x.note, serre: r.egalite || d < 5, mot: r.egalite ? `Égalité parfaite entre ${n} et ${m}.` : d < 5 ? `Très serré : ${virg(d)} ${d < 2 ? 'point' : 'points'} devant ${m}.` : `${virg(d)} points devant ${m}.` };
}
const duoHTML = (e) => ['reine', 'roi'].map((c) => { const m = meneur(e, c); return `<figure>${m.id ? carte('span', { id: m.id, ...e.nomines[m.id] }) : `<span class="vide">${couronne(c)}</span>`}<figcaption>${m.id ? `<strong>${virg(m.note)} %</strong>` : ''}<span class="${m.serre ? 'serre' : ''}">${m.mot}</span></figcaption></figure>`; }).join('');
const classementHTML = (e) => ['reine', 'roi'].map((c) => { const r = e.resultats[c]; return `<div><h3>${c === 'reine' ? 'Les Reines' : 'Les Rois'}</h3><ol>${r.liste.map((x, i) => { const n = e.nomines[x.id]; return `<li class="rg ${i || !(r.S + r.N) ? '' : 'un'}"><img src="/photos/${echap(n.photo)}" alt="" width="44" height="62" loading="lazy"><div class="qui"><b>${echap(n.nom)}</b><strong>${virg(x.note)} %</strong></div><div class="jauge"><i data-x="${(x.note / 100).toFixed(4)}"></i></div><small>${nb(x.salle)} dans la salle, ${nb(x.net)} sur internet</small></li>`; }).join('') || '<li class="aide">Les candidats ne sont pas encore prêts.</li>'}</ol></div>`; }).join('');
function poserClassement(el, e) { // les barres glissent quand un chiffre bouge
  const s = JSON.stringify([e.resultats, e.nomines]); if (el.dataset.s === s) return; const avant = {}; $$('.rg', el).forEach((l) => (avant[$('b', l).textContent] = $('i', l).dataset.x)); el.dataset.s = s; el.innerHTML = classementHTML(e);
  $$('.rg', el).forEach((l) => { const i = $('i', l); i.style.transform = `scaleX(${avant[$('b', l).textContent] ?? 0})`; }); requestAnimationFrame(() => requestAnimationFrame(() => $$('.jauge i', el).forEach((i) => (i.style.transform = `scaleX(${i.dataset.x})`))));
}
/* Rythme : une barre par minute, la dernière heure */
function poserRythme(el, e) {
  const l = e.minutes, max = Math.max(...l, 1), tot = l.reduce((a, b) => a + b, 0), s = l.join(); if (el.dataset.s === s) return; el.dataset.s = s; const pic = l.lastIndexOf(max);
  const quand = (i) => heure(e.t - (59 - i) * 60000), dit = (i) => `${quand(i)} : ${nb(l[i])} ${l[i] > 1 ? 'nouveaux votants' : 'nouveau votant'}`, defaut = tot ? `Le plus fort : ${nb(max)} à ${quand(pic)}. ${nb(tot)} en une heure.` : 'Aucun nouveau votant depuis une heure.';
  el.innerHTML = `<div class="barres" role="img" aria-label="${defaut}">${l.map((v) => `<i style="height:${v ? Math.max(4, (v / max) * 100) : 0}%"></i>`).join('')}</div><div class="axe"><span>${quand(0)}</span><span>${quand(59)}</span></div><p class="aide">${defaut}</p>`;
  const b = $('.barres', el), p = $('p', el), lire = (ev) => { const r = b.getBoundingClientRect(), i = Math.max(0, Math.min(59, Math.floor(((ev.clientX - r.left) / r.width) * 60))); $$('i', b).forEach((x, k) => x.classList.toggle('vu', k === i)); p.textContent = dit(i); }; b.onpointermove = b.onpointerdown = lire; b.onpointerleave = () => { $$('.vu', b).forEach((x) => x.classList.remove('vu')); p.textContent = defaut; };
}
function poserChiffres(e) { for (const [q, v] of [['tous', e.votants], ['salle', e.salle], ['net', e.net], ['scelles', e.scelles]]) ecrire($('#n-' + q), nb(v)); }
