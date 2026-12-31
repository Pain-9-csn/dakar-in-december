// sources/js -> site/assets : mêmes fichiers, réécrits pour les vieux téléphones (Android ancien, iPhone sous iOS 12) et allégés.
import { execFileSync } from 'node:child_process'; import path from 'node:path'; import os from 'node:os';
const R = path.join(import.meta.dirname, '..'), eb = process.env.ESBUILD || path.join(os.homedir(), 'AppData/Roaming/npm/node_modules/omniroute/node_modules/esbuild/bin/esbuild');
for (const n of ['commun', 'rideau', 'vote']) execFileSync(process.execPath, [eb, path.join(R, 'sources/js', n + '.js'), '--target=es2017', '--minify-whitespace', '--minify-syntax', '--charset=utf8', '--outfile=' + path.join(R, 'site/assets', n + '.js'), '--log-level=error'], { stdio: 'inherit' });
console.log('compat prêt');
