/* Garde l'invitation, l'envoi et le contrôle sur le téléphone : ils s'ouvrent sans réseau. */
const CACHE = "did26-v7";
const FILES = [
  "/invitation.html", "/envoi.html", "/controle.html",
  "/assets/did.js", "/assets/loader.js", "/assets/scan.js", "/assets/jsqr.js", "/assets/qr.js",
  "/assets/fonts/Cinzel.ttf", "/assets/fonts/CormorantGaramond.ttf",
  "/assets/fonts/CormorantGaramond-Italic.ttf", "/assets/fonts/PinyonScript.ttf",
  "/assets/icons/envoi-192.png", "/assets/icons/controle-192.png",
];
// Les adresses lisibles pointent vers la même page.
function pageFor(url) {
  const p = new URL(url).pathname;
  if (p.startsWith("/invitation")) return "/invitation.html";
  if (p === "/envoi" || p === "/envoi/") return "/envoi.html";
  if (p === "/controle" || p === "/controle/") return "/controle.html";
  return null;
}
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.startsWith("/api/")) return;   // annulations et cartes viennent toujours du serveur
  // Réseau d'abord (toujours la dernière version) ; si le réseau ne répond pas en 3 s, la copie gardée sur le téléphone.
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const page = e.request.mode === "navigate" ? pageFor(e.request.url) : null;
    const key = page || e.request;
    const net = fetch(page || e.request).then((r) => { if (r.ok) c.put(key, r.clone()); return r; });
    const slow = new Promise((res) => setTimeout(res, 3000));
    try {
      const r = await Promise.race([net, slow]);
      if (r) return r;
    } catch (err) {}
    const hit = await c.match(key, { ignoreSearch: true });
    return hit || net;
  }));
});
