// Remplit les cadres avec dix portraits d'essai sans visage. Usage : PANNEAU_MDP=... node outils/essai.mjs [adresse] [--ouvrir]
import fs from 'node:fs'; import path from 'node:path';
const B = process.argv.slice(2).find((a) => a.startsWith('http')) || 'http://localhost:3020';
try { process.loadEnvFile(path.join(import.meta.dirname, '../.env')); } catch {}
const lire = (n) => fs.readFileSync(path.join(import.meta.dirname, '../figurines', n + '.jpg'));
const NOMS = { reine: ['Awa', 'Fatou', 'Ndeye Coumba', 'Mariama', 'Khady'], roi: ['Ibrahima', 'Moussa', 'Cheikh', 'Ousmane', 'Abdoulaye'] };
let c = ''; const P = async (u, b, raw) => { const r = await fetch(B + u, { method: 'POST', headers: { Cookie: c, 'Content-Type': raw ? 'image/jpeg' : 'application/json' }, body: raw ? b : JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(u + ' ' + JSON.stringify(j)); const k = r.headers.get('set-cookie'); if (k) c = k.split(';')[0]; return j; };
await P('/api/p/entrer', { mdp: process.env.PANNEAU_MDP });
for (const k of ['reine', 'roi']) for (let i = 1; i <= 5; i++) { await P('/api/p/photo?id=' + k + '-' + i, lire(`${k}-${i}`), true); if (k === 'reine') await P(`/api/p/photo?id=${k}-${i}&large=.2619,0,.47619`, lire(`${k}-${i}-en-pied`), true); await P('/api/p/nomine', { id: k + '-' + i, nom: NOMS[k][i - 1] }); }
if (process.argv.includes('--ouvrir')) await P('/api/p/qr', { action: 'generer' }), await P('/api/p/temps', { action: 'ouvrir', minutes: 240 });
console.log('Dix cartes prêtes', c.length > 10);
