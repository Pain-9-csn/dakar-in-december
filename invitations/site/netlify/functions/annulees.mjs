/* Invitations annulées.
   GET  /api/annulees           -> { ids: { <id>: <date> }, t }   (liste pour le téléphone de contrôle)
   GET  /api/annulees?id=XXXX   -> { annulee: true|false }        (vérifiée par la carte à l'ouverture)
   POST /api/annulees { id, t, sig }
        sig = signature ECDSA de "KER-DID26-ANNULE|<id>|<t>" par la clé de l'équipe.
        Seul un téléphone déverrouillé avec le mot de passe peut la produire : le serveur ne garde aucun secret. */
import { getStore } from "@netlify/blobs";

const PUB = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEcJh6DuZxj1ZA_xUZfRQ_toMS25eOs7XjkeP1XD9Bb5HWus3ojdff4_CbxooKJ-Q1XcPvaM46O14eLkpCTzHstg";
const ID = /^[A-Z2-9]{10}$/;
let pubKey = null;

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});

export default async (req) => {
  const store = getStore({ name: "annulees", consistency: "strong" });

  if (req.method === "GET") {
    const id = new URL(req.url).searchParams.get("id");
    if (id) return ID.test(id) ? json({ annulee: !!(await store.get(id)) }) : json({ erreur: "format" }, 400);
    const ids = {};
    const { blobs } = await store.list();
    await Promise.all(blobs.map(async (b) => { ids[b.key] = Number(await store.get(b.key)) || 1; }));
    return json({ ids, t: Date.now() });
  }

  if (req.method !== "POST") return json({ erreur: "methode" }, 405);
  let body;
  try { body = await req.json(); } catch (e) { return json({ erreur: "format" }, 400); }
  const { id, t, sig } = body || {};
  if (!ID.test(id || "") || !Number.isFinite(t) || !/^[\w-]{86}$/.test(sig || "")) return json({ erreur: "format" }, 400);
  if (Math.abs(Date.now() - t) > 14 * 864e5) return json({ erreur: "date" }, 400);
  pubKey = pubKey || await crypto.subtle.importKey("spki", Buffer.from(PUB, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, Buffer.from(sig, "base64url"),
    new TextEncoder().encode("KER-DID26-ANNULE|" + id + "|" + t));
  if (!ok) return json({ erreur: "signature" }, 403);
  if (!(await store.get(id))) await store.set(id, String(t));
  return json({ ok: true });
};

export const config = { path: "/api/annulees" };
