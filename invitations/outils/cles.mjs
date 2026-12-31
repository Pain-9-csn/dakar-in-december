// Génère la paire de clés de signature des invitations (ECDSA P-256).
// La clé privée n'est jamais écrite en clair : elle sort chiffrée (AES-GCM, clé tirée du mot de passe par PBKDF2 600 000 tours).
// Usage : MDP=... node cles.mjs <dossier-sortie>
import { webcrypto as C } from "node:crypto";
import { writeFileSync } from "node:fs";
const s = C.subtle, enc = new TextEncoder();
const b64u = (b) => Buffer.from(b).toString("base64url");
const mdp = process.env.MDP; if (!mdp) throw new Error("MDP manquant");
const pair = await s.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const pub = new Uint8Array(await s.exportKey("spki", pair.publicKey));
const pk8 = new Uint8Array(await s.exportKey("pkcs8", pair.privateKey));
const salt = C.getRandomValues(new Uint8Array(16)), iv = C.getRandomValues(new Uint8Array(12));
const base = await s.importKey("raw", enc.encode(mdp), "PBKDF2", false, ["deriveKey"]);
const aes = await s.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const ct = new Uint8Array(await s.encrypt({ name: "AES-GCM", iv }, aes, pk8));
pk8.fill(0);
const blob = "A1." + b64u(Buffer.concat([salt, iv, ct]));
writeFileSync(process.argv[2] + "/cle-publique.txt", b64u(pub) + "\n");
writeFileSync(process.argv[2] + "/activation.txt", blob + "\n");
console.log("pub", b64u(pub).length, "blob", blob.length);
