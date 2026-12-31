/* Dakar in December — socle commun : invitations signées, accès de l'équipe, stockage local.

   Sécurité
   - Chaque invitation est signée (ECDSA P-256). Seule la clé PUBLIQUE est sur le site : elle permet de
     vérifier une invitation, jamais d'en fabriquer une.
   - La clé privée n'est pas sur le site. Elle arrive sur un téléphone de l'équipe par le code
     d'activation (remis en main propre), chiffrée par le mot de passe de l'équipe (PBKDF2 600 000 tours + AES-GCM).
   - Déverrouillée, elle ne vit qu'en mémoire, non exportable, et se referme après 15 min en arrière-plan.
   - Les essais de mot de passe sont limités sur l'appareil (attente croissante après 5 échecs). */
(function () {
  const PUB = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEcJh6DuZxj1ZA_xUZfRQ_toMS25eOs7XjkeP1XD9Bb5HWus3ojdff4_CbxooKJ-Q1XcPvaM46O14eLkpCTzHstg";
  const B32 = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const enc = new TextEncoder(), dec = new TextDecoder();
  const S = crypto.subtle;

  const bytesToB64u = (b) => { let s = ""; b.forEach((x) => (s += String.fromCharCode(x))); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const b64uToBytes = (s) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
  const b64urlEncode = (str) => bytesToB64u(enc.encode(str));
  const b64urlDecode = (s) => dec.decode(b64uToBytes(s));

  function randomId(n = 10) {
    const a = crypto.getRandomValues(new Uint8Array(n * 2));
    let s = "";
    for (const b of a) { if (b < 248) s += B32[b % 31]; if (s.length === n) break; } // sans biais
    return s.length === n ? s : randomId(n);
  }
  const msg = (id, name) => enc.encode("KER-DID26|" + id + "|" + name);

  /* Contenu du QR : "D2.<id>.<nom base64url>.<signature base64url>". Le lien porte la même chose sans "D2." */
  const pack = (id, name, sig) => "D2." + id + "." + b64urlEncode(name) + "." + sig;
  function unpack(payload) {
    let p = String(payload || "").trim().replace(/^.*#/, "").split(".");
    if (p.length === 3) p = ["D2", ...p];
    if (p.length !== 4 || p[0] !== "D2" || !/^[A-Z2-9]{10}$/.test(p[1]) || !/^[\w-]{86}$/.test(p[3])) return null;
    try { const name = b64urlDecode(p[2]); return name && name.length <= 60 ? { id: p[1], name, sig: p[3] } : null; } catch (e) { return null; }
  }

  let pubKey = null;
  async function verify(payload) {
    const d = unpack(payload);
    if (!d) return null;
    try {
      pubKey = pubKey || await S.importKey("spki", b64uToBytes(PUB), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      const ok = await S.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, b64uToBytes(d.sig), msg(d.id, d.name));
      return ok ? d : null;
    } catch (e) { return null; }
  }
  async function signInvite(privKey, id, name) {
    return bytesToB64u(new Uint8Array(await S.sign({ name: "ECDSA", hash: "SHA-256" }, privKey, msg(id, name))));
  }

  function slug(name) {
    return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "invite";
  }
  const inviteUrl = (id, name, sig) => location.origin + "/invitation/" + slug(name) + "#" + id + "." + b64urlEncode(name) + "." + sig;

  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  /* ── Accès de l'équipe ── */
  const ACT = "did26-acces", TRY = "did26-essais";
  const team = {
    activated: () => !!store.get(ACT, null),
    // Accepte le lien complet, le code seul, ou le contenu du QR d'activation.
    activate(text) {
      const m = String(text || "").match(/A1\.[\w-]{200,}/);
      if (!m) return false;
      store.set(ACT, m[0]);
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
      return true;
    },
    forget() { store.del(ACT); },
    // Secondes d'attente imposées avant le prochain essai (0 = libre).
    wait() { const t = store.get(TRY, { n: 0, until: 0 }); return Math.max(0, Math.ceil((t.until - Date.now()) / 1000)); },
    async unlock(password) {
      if (team.wait()) throw new Error("attente");
      const blob = store.get(ACT, null);
      if (!blob) throw new Error("inactif");
      const raw = b64uToBytes(blob.slice(3));
      const salt = raw.slice(0, 16), iv = raw.slice(16, 28), ct = raw.slice(28);
      const base = await S.importKey("raw", enc.encode(String(password)), "PBKDF2", false, ["deriveKey"]);
      const aes = await S.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      let pk8;
      try { pk8 = await S.decrypt({ name: "AES-GCM", iv }, aes, ct); }
      catch (e) {
        const t = store.get(TRY, { n: 0, until: 0 }); t.n++;
        if (t.n >= 5) t.until = Date.now() + 30000 * Math.pow(2, Math.min(t.n - 5, 6)); // 30 s, 1 min, 2 min… jusqu'à 32 min
        store.set(TRY, t);
        throw new Error("faux");
      }
      store.del(TRY);
      const key = await S.importKey("pkcs8", pk8, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
      new Uint8Array(pk8).fill(0);
      return key;
    },
    tries: () => store.get(TRY, { n: 0 }).n,
  };

  /* Verrou automatique : après 15 min hors de l'écran, la page se referme. */
  function autoLock(onLock, minutes = 15) {
    let hiddenAt = 0;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > minutes * 60000) onLock();
    });
  }

  /* ── Invitations annulées (liste tenue par le serveur, copie gardée sur le téléphone) ── */
  const ANN = "did26-annulees", API = "/api/annulees";
  const timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
  const annulees = {
    has: (id) => !!store.get(ANN, { ids: {} }).ids[id],
    syncedAt: () => store.get(ANN, { at: 0 }).at || 0,
    count: () => Object.keys(store.get(ANN, { ids: {} }).ids).length,
    // Télécharge la liste complète (téléphone de contrôle). Renvoie false sans réseau.
    async sync() {
      try {
        const r = await fetch(API + "?t=" + Date.now(), { cache: "no-store", signal: timeout(8000) });
        if (!r.ok) return false;
        const d = await r.json();
        store.set(ANN, { ids: d.ids || {}, at: Date.now() });
        return true;
      } catch (e) { return false; }
    },
    // Une seule invitation (la carte elle-même). true / false, ou null sans réseau.
    async check(id) {
      try {
        const r = await fetch(API + "?id=" + encodeURIComponent(id) + "&t=" + Date.now(), { cache: "no-store", signal: timeout(6000) });
        if (!r.ok) return null;
        return !!(await r.json()).annulee;
      } catch (e) { return null; }
    },
    // Annulation signée par la clé de l'équipe. true si le serveur l'a enregistrée.
    async send(privKey, id) {
      const t = Date.now();
      const sig = bytesToB64u(new Uint8Array(await S.sign({ name: "ECDSA", hash: "SHA-256" }, privKey, enc.encode("KER-DID26-ANNULE|" + id + "|" + t))));
      try {
        const r = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, t, sig }), signal: timeout(10000) });
        return r.ok;
      } catch (e) { return false; }
    },
  };

  /* ── Cartes envoyées : chaque téléphone d'envoi dépose sa liste (noms seulement), le contrôle la lit ── */
  const CRT = "did26-cartes", DEV = "did26-appareil", ENV = "did26-cartes-envoi", API_C = "/api/cartes";
  const sign = async (privKey, text) => bytesToB64u(new Uint8Array(await S.sign({ name: "ECDSA", hash: "SHA-256" }, privKey, enc.encode(text))));
  const cartes = {
    all: () => store.get(CRT, { list: [] }).list,
    syncedAt: () => store.get(CRT, { at: 0 }).at || 0,
    sentAt: () => store.get(ENV, { at: 0 }).at || 0,
    // Envoi : true si le serveur a la liste à jour. Rien ne part si rien n'a changé.
    async push(privKey, list) {
      const txt = JSON.stringify(list.map((e) => ({ id: e.id, name: e.name, t: e.t })));
      if (store.get(ENV, {}).txt === txt) return true;
      let dev = store.get(DEV, null);
      if (!dev) { dev = randomId(); store.set(DEV, dev); }
      const t = Date.now();
      const hash = [...new Uint8Array(await S.digest("SHA-256", enc.encode(txt)))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const sig = await sign(privKey, "KER-DID26-CARTES|" + dev + "|" + t + "|" + hash);
      try {
        const r = await fetch(API_C, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dev, t, cartes: txt, sig }), signal: timeout(15000) });
        if (r.ok) store.set(ENV, { txt, at: Date.now() });
        return r.ok;
      } catch (e) { return false; }
    },
    // Contrôle : droit de lecture signé au déverrouillage, gardé en mémoire (la clé, elle, est oubliée).
    async pass(privKey) { const t = Date.now(); return "DID26 " + t + "." + (await sign(privKey, "KER-DID26-LISTE|" + t)); },
    async sync(pass) {
      try {
        const r = await fetch(API_C + "?t=" + Date.now(), { cache: "no-store", headers: { authorization: pass }, signal: timeout(10000) });
        if (!r.ok) return false;
        store.set(CRT, { list: (await r.json()).cartes || [], at: Date.now() });
        return true;
      } catch (e) { return false; }
    },
  };

  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  const time = (t) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    addEventListener("load", () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {}));
  }

  window.DID = { annulees, cartes, randomId, pack, unpack, verify, signInvite, slug, inviteUrl, store, team, autoLock, download, time, sleep };
})();
