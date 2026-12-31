// L'ouverture automatique, sur un serveur à part : à l'heure si les dix cartes sont prêtes, sinon dès la dernière. Port 3043.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let rates = 0; const dors = (ms) => new Promise((r) => setTimeout(r, ms)), bilan = (d, b) => { console.log(b ? 'ok ' : 'RATÉ', d); if (!b) rates++; };
async function partie(PORT, nom, f) {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'vote-ouv-')), M = 'essai-ouverture-local', B = `http://localhost:${PORT}`;
  const lancer = async () => { const s = spawn(process.execPath, ['serveur/serveur.mjs'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PORT, HOTE: '127.0.0.1', NODE_ENV: 'production', ESSAI: '0', ADRESSE: 'https://exemple.test', VOTE_DONNEES: D, PANNEAU_MDP: M, LECTEUR_MDP: '', TURNSTILE_SECRET: '' }, stdio: ['ignore', 'ignore', 'inherit'] }); for (let i = 0; i < 60; i++) { try { if ((await fetch(B + '/api/sante')).ok) return s; } catch {} await dors(100); } };
  let srv = await lancer(); const ck = (await fetch(B + '/api/p/entrer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mdp: M }) })).headers.get('set-cookie').split(';')[0];
  const jpg = fs.readFileSync(path.join(import.meta.dirname, '../site/assets/partage.jpg')), P = async (u, b, t = 'application/json') => { const r = await fetch(B + '/api/p/' + u, { method: 'POST', headers: { 'Content-Type': t, Cookie: ck }, body: b instanceof Buffer ? b : JSON.stringify(b) }); return { c: r.status, o: await r.json() }; };
  const poser = async (id) => { await P('photo?id=' + id, jpg, 'image/jpeg'); return P('nomine', { id, nom: 'Secret' + id }); }, pub = async () => (await fetch(B + '/api/etat')).text().then((t) => ({ ...JSON.parse(t), brut: t })), IDS = ['reine', 'roi'].flatMap((c) => [1, 2, 3, 4, 5].map((i) => `${c}-${i}`));
  try { await f({ P, poser, pub, IDS, relancer: async () => { srv.kill('SIGKILL'); await dors(200); srv = await lancer(); } }); } catch (x) { console.log('RATÉ', nom, x); rates++; } srv.kill(); await dors(300); fs.rmSync(D, { recursive: true, force: true });
}
await Promise.all([
  partie(3043, 'prêt', async ({ P, poser, pub, IDS, relancer }) => {
    const d = Date.now() + 9000; bilan('heure programmée sans aucune carte', (await P('temps', { action: 'programmer', debut: d, fin: d + 5400000 })).c === 200);
    for (const i of IDS) await poser(i); let e = await pub(); bilan('cartes prêtes en avance : toujours en attente', e.phase === 'attente'); bilan('ni prénom ni photo visibles avant l\'heure', !/Secret|\.jpg/.test(e.brut)); bilan('l\'heure est annoncée', e.debut === d);
    await relancer(); bilan('l\'heure survit à un redémarrage', (await pub()).debut === d); await dors(d - Date.now() + 1300); e = await pub(); bilan('à l\'heure : ouvert tout seul, dix cartes', e.phase === 'ouvert' && (e.brut.match(/\.jpg/g) || []).length === 10 && e.fin === d + 5400000);
    bilan('un candidat ne se retire plus', (await P('nomine', { id: 'roi-5', retirer: true })).c === 409);
  }),
  partie(3044, 'retard', async ({ P, poser, pub, IDS }) => {
    const d = Date.now() + 1500; await P('temps', { action: 'programmer', debut: d, fin: d + 5400000 }); for (const i of IDS.slice(0, 9)) await poser(i); await dors(Math.max(0, d - Date.now()) + 4200);
    let e = await pub(); bilan('heure passée, neuf cartes : fermé', e.phase === 'attente' && !/Secret/.test(e.brut)); const t = Date.now(), r = await poser('roi-5'); bilan('dixième carte : ouvert tout de suite', r.o.phase === 'ouvert'); await dors(600); e = await pub(); bilan('le public le voit, avec la durée entière', e.phase === 'ouvert' && Math.abs(e.fin - t - 5400000) < 3000);
  }),
  partie(3045, 'main', async ({ P, poser, pub, IDS }) => {
    const d = Date.now() + 86400000; await P('temps', { action: 'programmer', debut: d, fin: d + 5400000 }); bilan('ouvrir à la main refusé sans les cartes', (await P('temps', { action: 'ouvrir', minutes: 45 })).c === 409);
    for (const i of IDS) await poser(i); await P('nomine', { id: 'roi-1', retirer: true }); bilan('retirer une carte garde l\'heure', (await pub()).debut === d); await poser('roi-1'); const r = await P('temps', { action: 'ouvrir', minutes: 45 }); bilan('ouvrir avant l\'heure, pour la durée choisie', r.o.phase === 'ouvert' && Math.abs(r.o.fin - Date.now() - 2700000) < 3000);
  }),
]);
console.log(rates ? rates + ' à corriger' : 'Ouverture en ordre.'); process.exit(rates ? 1 : 0);
