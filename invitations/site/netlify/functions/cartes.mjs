/* Cartes envoyées, partagées avec le téléphone de contrôle.
   POST /api/cartes { dev, t, cartes: "<JSON [{id,name,t}]>", sig }
        Chaque téléphone d'envoi dépose SA liste complète (un enregistrement par téléphone).
        sig = signature ECDSA de "KER-DID26-CARTES|<dev>|<t>|<sha256 hex de cartes>" par la clé de l'équipe.
   GET  /api/cartes   Authorization: DID26 <t>.<sig>   -> { cartes: [{id,name,t}], t }
        sig = signature de "KER-DID26-LISTE|<t>", valable 36 h. Sans elle, aucun nom ne sort.
   Les numéros WhatsApp ne quittent jamais le téléphone d'envoi. */
import { getStore } from "@netlify/blobs";

const PUB = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEcJh6DuZxj1ZA_xUZfRQ_toMS25eOs7XjkeP1XD9Bb5HWus3ojdff4_CbxooKJ-Q1XcPvaM46O14eLkpCTzHstg";
const ID = /^[A-Z2-9]{10}$/, SIG = /^[\w-]{86}$/;
const enc = new TextEncoder();
let pubKey = null;

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
async function signed(sig, text) {
  pubKey = pubKey || await crypto.subtle.importKey("spki", Buffer.from(PUB, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, Buffer.from(sig, "base64url"), enc.encode(text));
}
const card = (c) => c && ID.test(c.id || "") && typeof c.name === "string" && c.name.length > 0 && c.name.length <= 60 && Number.isFinite(c.t);

export default async (req) => {
  const store = getStore({ name: "cartes", consistency: "strong" });

  if (req.method === "GET") {
    const m = /^DID26 (\d{13})\.([\w-]{86})$/.exec(req.headers.get("authorization") || "");
    if (!m || Math.abs(Date.now() - Number(m[1])) > 36 * 36e5 || !(await signed(m[2], "KER-DID26-LISTE|" + m[1]))) return json({ erreur: "acces" }, 403);
    const all = new Map();
    const { blobs } = await store.list();
    const lists = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
    lists.forEach((l) => (l?.cartes || []).forEach((c) => all.set(c.id, c)));
    return json({ cartes: [...all.values()], t: Date.now() });
  }

  if (req.method !== "POST") return json({ erreur: "methode" }, 405);
  let body;
  try { body = await req.json(); } catch (e) { return json({ erreur: "format" }, 400); }
  const { dev, t, cartes, sig } = body || {};
  if (!ID.test(dev || "") || !Number.isFinite(t) || typeof cartes !== "string" || cartes.length > 500000 || !SIG.test(sig || "")) return json({ erreur: "format" }, 400);
  if (Math.abs(Date.now() - t) > 36 * 36e5) return json({ erreur: "date" }, 400);
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", enc.encode(cartes))).toString("hex");
  if (!(await signed(sig, "KER-DID26-CARTES|" + dev + "|" + t + "|" + hash))) return json({ erreur: "signature" }, 403);
  let list;
  try { list = JSON.parse(cartes); } catch (e) { return json({ erreur: "format" }, 400); }
  if (!Array.isArray(list) || !list.every(card)) return json({ erreur: "format" }, 400);
  const old = await store.get(dev, { type: "json" });
  if (old && old.t > t) return json({ ok: true, ancien: true });          // une version plus récente est déjà là
  await store.setJSON(dev, { t, cartes: list.map(({ id, name, t }) => ({ id, name, t })) });
  return json({ ok: true });
};

export const config = { path: "/api/cartes" };
