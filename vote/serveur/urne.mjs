// L'urne : enregistre chaque vote sur le disque AVANT de répondre, puis garde les totaux en mémoire.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const CATS = ['reine', 'roi'];
export const PLACES = 5;

export class Urne {
  constructor(dossier) {
    this.dossier = dossier;
    fs.mkdirSync(path.join(dossier, 'photos'), { recursive: true });
    this.ouvrir();
  }

  ouvrir() {
    const db = this.db = new DatabaseSync(path.join(this.dossier, 'votes.db'));
    db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=4000;
      CREATE TABLE IF NOT EXISTS reglages(cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS votants(id TEXT PRIMARY KEY, reine TEXT, roi TEXT, scelle INTEGER NOT NULL DEFAULT 0, salle INTEGER NOT NULL, grp TEXT NOT NULL, t INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS journal(n INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, quoi TEXT NOT NULL, h TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS abonnes(endpoint TEXT PRIMARY KEY, id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, vu INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TRIGGER IF NOT EXISTS journal_fige BEFORE UPDATE ON journal BEGIN SELECT RAISE(ABORT,'journal fige'); END;
      CREATE TRIGGER IF NOT EXISTS journal_garde BEFORE DELETE ON journal BEGIN SELECT RAISE(ABORT,'journal fige'); END;`);
    this.q = {
      set: db.prepare('INSERT INTO reglages VALUES(?,?) ON CONFLICT(cle) DO UPDATE SET valeur=excluded.valeur'),
      vote: db.prepare('INSERT INTO votants VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET reine=excluded.reine, roi=excluded.roi, scelle=excluded.scelle'),
      abonner: db.prepare('INSERT INTO abonnes VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET id=excluded.id, p256dh=excluded.p256dh, auth=excluded.auth'),
      aPrevenir: db.prepare('SELECT endpoint, p256dh, auth FROM abonnes WHERE vu < ? LIMIT 400'),
      prevenu: db.prepare('UPDATE abonnes SET vu=? WHERE endpoint=?'),
      desabonner: db.prepare('DELETE FROM abonnes WHERE endpoint=?'),
      nAbonnes: db.prepare('SELECT count(*) n FROM abonnes'),
      journal: db.prepare('INSERT INTO journal(t,quoi,h) VALUES(?,?,?)'),
    };
    this.charger();
    this.file = [];
    this.nAbonnes = this.q.nAbonnes.get().n;
  }

  // Votants qui ont demandé à être prévenus du résultat
  abonner(id, a) { this.q.abonner.run(a.endpoint, id, a.p256dh, a.auth, Date.now()); this.nAbonnes = this.q.nAbonnes.get().n; }
  prevenus(t, faits) { // [endpoint, 'ok' | 'parti' | 'echec']
    this.db.exec('BEGIN IMMEDIATE');
    try { for (const [e, r] of faits) r === 'parti' ? this.q.desabonner.run(e) : this.q.prevenu.run(t, e); this.db.exec('COMMIT'); } catch (x) { this.db.exec('ROLLBACK'); throw x; }
    this.nAbonnes = this.q.nAbonnes.get().n;
  }

  charger() {
    this.votants = new Map();
    for (const v of this.db.prepare('SELECT * FROM votants').all()) this.votants.set(v.id, { ...v });
    this.reglages = {};
    for (const r of this.db.prepare('SELECT * FROM reglages').all()) this.reglages[r.cle] = JSON.parse(r.valeur);
    this.h = this.db.prepare('SELECT h FROM journal ORDER BY n DESC LIMIT 1').get()?.h ?? 'depart';
    this.recompter();
  }

  recompter() {
    this.totaux = { salle: {}, net: {} };
    this.groupes = new Map();
    this.scelles = 0; this.nVotants = 0; this.nSalle = 0;
    for (const v of this.votants.values()) this.suivre(v);
  }

  suivre(v) { // premier passage d'un votant
    this.nVotants++; if (v.salle) this.nSalle++; if (v.scelle) this.scelles++;
    const g = this.groupes.get(v.grp) ?? { n: 0, deb: v.t, fin: v.t, voix: {}, salle: 0 };
    g.n++; g.salle += v.salle; g.deb = Math.min(g.deb, v.t); g.fin = Math.max(g.fin, v.t);
    this.groupes.set(v.grp, g);
    for (const c of CATS) if (v[c]) this.ajouter(v, v[c], 1);
  }

  ajouter(v, id, d) {
    const g = this.groupes.get(v.grp); g.voix[id] = (g.voix[id] ?? 0) + d;
    if (this.reglages.ecartes?.includes(v.grp)) return;
    const t = this.totaux[v.salle ? 'salle' : 'net']; t[id] = (t[id] ?? 0) + d;
  }

  noter(quoi) {
    const t = Date.now(), s = JSON.stringify(quoi);
    this.h = createHash('sha256').update(this.h + '|' + t + '|' + s).digest('hex');
    this.q.journal.run(t, s, this.h);
  }

  regler(cle, valeur, note) {
    this.db.exec('BEGIN IMMEDIATE');
    const h = this.h;
    try {
      this.q.set.run(cle, JSON.stringify(valeur));
      if (note) this.noter(note);
      this.db.exec('COMMIT');
      this.reglages[cle] = valeur;
    } catch (e) { this.db.exec('ROLLBACK'); this.h = h; throw e; }
  }

  // op : {id, grp, salle, cat, choix} ou {id, sceller:true}. La réponse part seulement après l'écriture.
  deposer(op) {
    return new Promise((ok, non) => {
      this.file.push({ op, ok, non });
      if (this.file.length === 1) setTimeout(() => this.vider(), 4);
    });
  }

  vider() {
    const lot = this.file; this.file = [];
    if (!lot.length) return;
    const rep = [];
    try {
      this.db.exec('BEGIN IMMEDIATE');
      for (const { op } of lot) rep.push(this.appliquer(op));
      this.db.exec('COMMIT');
    } catch (e) {
      try { this.db.exec('ROLLBACK'); } catch {}
      console.error('Écriture refusée', e.message);
      this.charger();
      for (const l of lot) l.non(e);
      return;
    }
    lot.forEach((l, i) => l.ok(rep[i]));
  }

  appliquer(op) {
    let v = this.votants.get(op.id);
    if (op.sceller) {
      if (!v || !v.reine || !v.roi) return { erreur: 'incomplet' };
      if (!v.scelle) { v.scelle = 1; this.scelles++; this.ecrire(v); this.noter({ e: 'sceau', v: v.id }); }
      return vue(v);
    }
    if (v?.scelle) return { ...vue(v), erreur: 'scelle' };
    if (!v) {
      v = { id: op.id, reine: null, roi: null, scelle: 0, salle: op.salle ? 1 : 0, grp: op.grp, t: Date.now() };
      v[op.cat] = op.choix; this.votants.set(v.id, v); this.suivre(v);
    } else {
      if (v[op.cat] === op.choix) return vue(v);
      if (v[op.cat]) this.ajouter(v, v[op.cat], -1);
      v[op.cat] = op.choix; this.ajouter(v, op.choix, 1);
    }
    this.ecrire(v);
    this.noter({ e: 'vote', v: v.id, s: v.salle, c: op.choix });
    return vue(v);
  }

  ecrire(v) { this.q.vote.run(v.id, v.reine, v.roi, v.scelle, v.salle, v.grp, v.t); }

  verifierJournal() {
    let h = 'depart', n = 0;
    for (const l of this.db.prepare('SELECT t,quoi,h FROM journal ORDER BY n').iterate()) {
      h = createHash('sha256').update(h + '|' + l.t + '|' + l.quoi).digest('hex');
      if (h !== l.h) return { bon: false, n };
      n++;
    }
    return { bon: true, n };
  }

  // Les votes d'essai sont archivés, jamais détruits.
  repartir() {
    const garde = { ...this.reglages, debut: null, fin: null, revele: 0, suspens: null, ecartes: [], ouvertUneFois: false, annonces: [] };
    this.vider();
    this.db.exec('DELETE FROM abonnes'); // les adresses des téléphones ne sont jamais archivées
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    this.db.close();
    const arch = path.join(this.dossier, 'archives'); fs.mkdirSync(arch, { recursive: true });
    fs.renameSync(path.join(this.dossier, 'votes.db'), path.join(arch, `votes-${new Date().toISOString().replace(/[:.]/g, '-')}.db`));
    for (const s of ['-wal', '-shm']) fs.rmSync(path.join(this.dossier, 'votes.db' + s), { force: true });
    this.ouvrir();
    for (const [k, v] of Object.entries(garde)) this.regler(k, v);
    this.regler('debut', null, { e: 'nouvelle urne' });
  }
}

const vue = (v) => ({ reine: v.reine, roi: v.roi, scelle: !!v.scelle });

// Classement : chaque côté en pourcentage, puis salle x part + internet x (100 - part).
export function classement(totaux, ids, calcul) {
  const S = ids.reduce((a, i) => a + (totaux.salle[i] ?? 0), 0), N = ids.reduce((a, i) => a + (totaux.net[i] ?? 0), 0);
  let ps = calcul.mode === 'simple' ? (S + N ? S / (S + N) : 0) : calcul.salle / 100;
  if (!S) ps = 0; else if (!N) ps = 1;
  const l = ids.map((id) => {
    const s = totaux.salle[id] ?? 0, n = totaux.net[id] ?? 0;
    return { id, salle: s, net: n, note: (S ? s / S : 0) * ps * 100 + (N ? n / N : 0) * (1 - ps) * 100 };
  });
  l.sort((a, b) => (Math.abs(b.note - a.note) > 1e-9 ? b.note - a.note : b.salle - a.salle || b.net - a.net));
  const egalite = l.length > 1 && l[0].salle + l[0].net > 0 && Math.abs(l[0].note - l[1].note) < 1e-9 && l[0].salle === l[1].salle && l[0].net === l[1].net;
  return { S, N, liste: l, egalite };
}
