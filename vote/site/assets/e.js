'use strict';
// Le QR code d'un écran à autoriser mène ici : seul un téléphone déjà connecté reçoit la suite, les autres vont à la page du vote
fetch('/api/e', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: location.pathname.slice(3) }) }).then((r) => (r.ok ? r.json() : { ou: '/' })).catch(() => ({ ou: '/' })).then((o) => location.replace(o.ou));
