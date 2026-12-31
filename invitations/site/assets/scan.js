/* Lecture de QR code par la caméra, sur iPhone comme sur Android.
   - Android / Chrome : le lecteur intégré du téléphone (BarcodeDetector).
   - iPhone / Safari et les autres : jsQR, chargé seulement au besoin.
   Usage : const cam = await DIDScan.start(videoEl, (texte) => {...}); cam.stop(); cam.torch(true) */
(function () {
  let jsqrReady = null;
  function loadJsQR() {
    if (window.jsQR) return Promise.resolve();
    return jsqrReady || (jsqrReady = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = "/assets/jsqr.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    }));
  }

  async function start(video, onCode) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
    });
    video.setAttribute("playsinline", ""); video.muted = true;
    video.srcObject = stream;
    await video.play();

    let detector = null;
    if ("BarcodeDetector" in window) {
      try { if ((await BarcodeDetector.getSupportedFormats()).includes("qr_code")) detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch (e) {}
    }
    if (!detector) await loadJsQR();

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let alive = true, paused = false;

    async function read() {
      if (detector) { const c = await detector.detect(video); return c.length ? c[0].rawValue : null; }
      const w = video.videoWidth, h = video.videoHeight;
      if (!w || !h) return null;
      // On lit le carré central (là où vise le cadre), réduit à 640 px : rapide même sur un vieil iPhone.
      const side = Math.min(w, h) * 0.8, sx = (w - side) / 2, sy = (h - side) / 2, out = Math.min(640, side);
      canvas.width = canvas.height = out;
      ctx.drawImage(video, sx, sy, side, side, 0, 0, out, out);
      const r = window.jsQR(ctx.getImageData(0, 0, out, out).data, out, out, { inversionAttempts: "dontInvert" });
      return r ? r.data : null;
    }
    async function loop() {
      if (!alive) return;
      if (!paused && video.readyState >= 2) {
        try { const t = await read(); if (t) await onCode(t); } catch (e) {}
      }
      setTimeout(loop, detector ? 150 : 90);
    }
    loop();

    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    return {
      engine: detector ? "natif" : "jsqr",
      hasTorch: !!caps.torch,
      torch: (on) => track.applyConstraints({ advanced: [{ torch: on }] }),
      pause: (p) => (paused = p),
      stop() { alive = false; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; },
    };
  }

  window.DIDScan = { start, available: () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) };
})();
