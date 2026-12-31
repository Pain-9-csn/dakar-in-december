'use strict';
/* La régie : ce que montrent les écrans de la salle, calculé de la même façon sur la télé, dans le panneau et chez les organisateurs */
const VUES = { accueil: 'Titre du gala', bienvenue: 'Bienvenue', attente: 'Compte à rebours', reines: 'Les Reines', rois: 'Les Rois', portraits: 'Affiches', qr: 'QR code', direct: 'Vote en direct', fin: 'Dernières minutes', resultat: 'La révélation', mire: 'Mire de réglage' };
const PORTRAIT = 8000; // chaque candidat reste exactement le même temps à l'écran
const surAffiche = (l, m) => (m.mode !== 'portraits' || !m.qui || m.qui === 'tous' ? l : l.filter((x) => x.id === m.qui || x.id.startsWith(m.qui + '-'))); // qui passe seul à l'affiche
// L'attente : chrono, bienvenue et titre, jusqu'à l'ouverture ; ensuite l'écran reprend seul l'alternance de la soirée
const ACCUEIL = [['attente', 20000], ['bienvenue', 12000], ['accueil', 12000]];
function duo(e, n) {
  const m = e.ecran, reste = e.debut - n, attend = ['prepare', 'attente'].includes(e.phase), demo = e.essai && e.phase === 'ouvert' && m.t0 > e.debut; // version de test : visible même quand le vote est déjà ouvert
  if (!demo && !(reste > 0) && !attend) return null;
  const suite = demo || reste > 0 ? ACCUEIL : ACCUEIL.slice(1); // l'heure est passée et les cartes manquent encore : bienvenue et titre continuent
  if (!demo && reste > 0 && reste < 60000) return { vue: 'attente' }; // la dernière minute reste entière sur le chrono
  let t = Math.max(0, n - m.t0) % suite.reduce((x, y) => x + y[1], 0), i = 0; while (t >= suite[i][1]) t -= suite[i++][1];
  return { vue: suite[i][0], puis: suite[(i + 1) % suite.length][0], dans: Math.ceil((suite[i][1] - t) / 1000) };
}
function programme(e, n, aQR, portraits) {
  if (e.ecran.mode === 'duo' || (e.ecran.mode === 'auto' && !e.complet && ['prepare', 'attente'].includes(e.phase))) { const d = duo(e, n); if (d) return d; e = { ...e, ecran: { ...e.ecran, mode: 'auto', t0: Math.max(e.ecran.t0, e.debut || 0) } }; }
  const m = e.ecran, ph = e.phase, ouvert = ph === 'ouvert', fini = ph === 'clos' || ph === 'revele', t0 = m.t0, seul = (vue) => ({ vue }), q = m.qr * 1000, c = m.cartes * 1000, reste = e.fin - n;
  const visage = (t) => Math.floor(Math.max(0, t) / PORTRAIT) % Math.max(1, portraits);
  if (!e.complet && !ouvert && !fini && m.mode === 'attente' && e.debut > n) return seul('attente'); // le compte à rebours peut tourner dès que l'heure est programmée
  if (!e.complet && !ouvert && !fini && m.mode === 'bienvenue') return seul('bienvenue');
  if (!e.complet && !ouvert && !fini && m.mode !== 'mire') return { vue: 'accueil', attend: true }; // rien d'autre que le titre avant les dix cartes
  if (m.mode !== 'auto') {
    if (m.mode === 'portraits') return portraits ? { vue: 'portraits', i: visage(n - t0) } : seul('accueil');
    if (m.mode === 'qr' && !aQR) return seul('accueil');
    if (m.mode === 'fin' && !ouvert && !(e.essai && !fini)) return seul(fini ? 'resultat' : 'accueil');
    return seul(m.mode);
  }
  if (fini) return seul('resultat');
  if (!ouvert && !(e.debut > n)) return seul('accueil');
  if (ouvert && reste < 60000) return seul('fin');
  const code = reste < 300000 ? 'fin' : 'qr';
  const suite = !ouvert ? [['attente', q], ['bienvenue', 12000], ['accueil', c]] : aQR ? [[code, q], ['reines', c], ['direct', c], [code, q], ['rois', c], ['portraits', portraits * PORTRAIT], ['bienvenue', 10000]] : [['reines', c], ['rois', c], ['direct', c], ['portraits', portraits * PORTRAIT]];
  let t = Math.max(0, n - t0) % suite.reduce((s, x) => s + x[1], 0), i = 0; while (t >= suite[i][1]) t -= suite[i++][1];
  const suivant = suite[(i + 1) % suite.length]; return { vue: suite[i][0], i: visage(t), puis: suivant[0], dans: Math.ceil((suite[i][1] - t) / 1000) };
}
