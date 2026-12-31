/* Loader Kër : le sceau de cire se trace à l'or, se remplit, puis un fil d'or se tend dessous.
   DIDLoader.show("Texte", "clair" | "sombre") · DIDLoader.text("…") · await DIDLoader.hide(dureeMini) */
(function () {
  const css = `
.ohl{position:fixed;inset:0;z-index:100;display:grid;place-items:center;transition:opacity .4s cubic-bezier(.22,1,.36,1)}
.ohl.clair{background:radial-gradient(80% 50% at 50% 38%,#F7F2E8 0%,transparent 70%),#E9E1D1;--ohl-t:#4E4334;--ohl-k:#7E5E28;--ohl-track:rgba(126,94,40,.18)}
.ohl.sombre{background:radial-gradient(80% 50% at 50% 38%,#1E170D 0%,transparent 70%),#0B0A08;--ohl-t:rgba(237,228,207,.72);--ohl-k:#B8913F;--ohl-track:rgba(237,228,207,.14)}
.ohl.out{opacity:0;pointer-events:none}
.ohl .bx{display:flex;flex-direction:column;align-items:center;text-align:center;padding:24px}
.ohl svg{width:96px;height:96px;overflow:visible}
.ohl .tr{fill:none;stroke:url(#ohlg);stroke-width:1.15;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;animation:ohl-tr 1s cubic-bezier(.65,0,.35,1) forwards}
.ohl .wax{fill:url(#ohlg);opacity:0;animation:ohl-in .55s cubic-bezier(.22,1,.36,1) 1.05s forwards}
.ohl .ink{fill:none;stroke:#5A4216;stroke-width:1.3;stroke-linecap:round;opacity:0;animation:ohl-in .5s ease 1.2s forwards}
.ohl .ink .lf{fill:#5A4216;stroke:none}
.ohl .glint{opacity:0;animation:ohl-glint 2.4s ease-in-out 1.7s infinite}
.ohl .k{margin-top:26px;font:400 10px/1 "Cinzel",serif;letter-spacing:.42em;text-transform:uppercase;color:var(--ohl-k);padding-left:.42em}
.ohl .st{margin-top:10px;font:italic 400 18px/1.3 "Cormorant",Georgia,serif;color:var(--ohl-t);min-height:24px}
.ohl .th{margin-top:18px;width:132px;height:1px;background:var(--ohl-track);overflow:hidden}
.ohl .th i{display:block;height:100%;background:linear-gradient(90deg,#7E5E28,#F3DFA2,#B8913F);transform-origin:left;transform:scaleX(0);transition:transform .45s cubic-bezier(.22,1,.36,1)}
.ohl .th i.run{transition:transform 2.6s cubic-bezier(.2,.7,.3,1);transform:scaleX(.82)}
@keyframes ohl-tr{to{stroke-dashoffset:0}}
@keyframes ohl-in{to{opacity:1}}
@keyframes ohl-glint{0%,100%{opacity:0;transform:translateX(-30px)}45%{opacity:.55}60%{opacity:0;transform:translateX(30px)}}
@media (prefers-reduced-motion:reduce){.ohl .tr,.ohl .wax,.ohl .ink{animation:none;stroke-dashoffset:0;opacity:1}.ohl .glint{display:none}.ohl .th i.run{transition:none}}`;

  function sealPath() {
    const p = [];
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      const r = 45 + 2.4 * Math.sin(t * 5 + 0.6) + 1.7 * Math.sin(t * 9 + 1.9) + 1.2 * Math.sin(t * 17) + (Math.sin(t * 3 + 2) > 0.93 ? 2.5 : 0);
      p.push((50 + r * Math.cos(t)).toFixed(2) + " " + (50 + r * Math.sin(t)).toFixed(2));
    }
    return "M" + p.join("L") + "Z";
  }
  function leaves(cls, extra) {
    let s = "";
    for (let k = 0; k < 6; k++) {
      const y = 69 - k * 6.8, sc = 1 - k * 0.085, d = (0.55 + k * 0.07).toFixed(2);
      const a = (49.3 - 5 * sc).toFixed(2), b = (50.7 + 5 * sc).toFixed(2), rx = (5.4 * sc).toFixed(2), ry = (1.9 * sc).toFixed(2);
      s += `<ellipse class="${cls}" pathLength="1" ${extra ? `style="animation-delay:${d}s"` : ""} cx="${a}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(-34 ${a} ${y})"/>`;
      s += `<ellipse class="${cls}" pathLength="1" ${extra ? `style="animation-delay:${d}s"` : ""} cx="${b}" cy="${y - 3.2}" rx="${rx}" ry="${ry}" transform="rotate(34 ${b} ${y - 3.2})"/>`;
    }
    return s;
  }

  let el = null, shownAt = 0;
  function build(theme) {
    if (!document.getElementById("ohl-css")) {
      const st = document.createElement("style"); st.id = "ohl-css"; st.textContent = css; document.head.appendChild(st);
    }
    const d = sealPath();
    el = document.createElement("div");
    el.className = "ohl " + theme;
    el.setAttribute("role", "status");
    el.innerHTML = `<div class="bx">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id="ohlg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3DFA2"/><stop offset=".45" stop-color="#B8913F"/><stop offset="1" stop-color="#7E5E28"/></linearGradient>
          <linearGradient id="ohlsh" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#FFF6DC"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <clipPath id="ohlc"><path d="${d}"/></clipPath>
        </defs>
        <path class="wax" d="${d}"/>
        <path class="tr" pathLength="1" d="${d}"/>
        <circle class="tr" pathLength="1" style="animation-delay:.18s" cx="50" cy="50" r="33"/>
        <path class="tr" pathLength="1" style="animation-delay:.4s" d="M50 77 C49 64 50.6 50 50 29"/>
        ${leaves("tr", true)}
        <ellipse class="tr" pathLength="1" style="animation-delay:.95s" cx="50" cy="28" rx="1.9" ry="4"/>
        <g class="ink"><circle cx="50" cy="50" r="33"/><path d="M50 77 C49 64 50.6 50 50 29"/>${leaves("lf", false)}<ellipse class="lf" cx="50" cy="28" rx="1.9" ry="4"/></g>
        <g clip-path="url(#ohlc)"><rect class="glint" x="34" y="-10" width="32" height="120" fill="url(#ohlsh)" transform="rotate(20 50 50)"/></g>
      </svg>
      <p class="k">Kër · Gala Night</p>
      <p class="st"></p>
      <div class="th"><i></i></div>
    </div>`;
    document.body.appendChild(el);
  }

  const L = {
    show(text, theme = "clair") {
      if (el) el.remove();
      build(theme);
      shownAt = performance.now();
      L.text(text || "");
      requestAnimationFrame(() => requestAnimationFrame(() => el && el.querySelector(".th i").classList.add("run")));
    },
    text(t) { if (el) el.querySelector(".st").textContent = t; },
    async hide(minMs = 0) {
      if (!el) return;
      const node = el;
      const wait = minMs - (performance.now() - shownAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      const bar = node.querySelector(".th i"); bar.classList.remove("run"); bar.style.transform = "scaleX(1)";
      await new Promise((r) => setTimeout(r, 380));
      node.classList.add("out");
      await new Promise((r) => setTimeout(r, 420));
      node.remove(); if (el === node) el = null;
    },
  };
  window.DIDLoader = L;

  /* Sceau de cire en relief (même dessin et même lumière que sur l'enveloppe). */
  let n = 0;
  window.DIDSeal = function () {
    const id = "wx" + ++n;
    return `<svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feColorMatrix in="SourceGraphic" type="luminanceToAlpha" result="h"/>
        <feGaussianBlur in="h" stdDeviation=".8" result="hb"/>
        <feDiffuseLighting in="hb" surfaceScale="5" diffuseConstant="1.15" lighting-color="#e2bd6e" result="d"><feDistantLight azimuth="235" elevation="48"/></feDiffuseLighting>
        <feSpecularLighting in="hb" surfaceScale="5" specularConstant=".9" specularExponent="26" lighting-color="#fff6dc" result="s"><feDistantLight azimuth="235" elevation="48"/></feSpecularLighting>
        <feComposite in="d" in2="s" operator="arithmetic" k2="1" k3="1" result="lit"/>
        <feComposite in="lit" in2="SourceAlpha" operator="in" result="cut"/>
        <feDropShadow in="cut" dx=".6" dy="2.2" stdDeviation="1.6" flood-color="#000" flood-opacity=".45"/>
      </filter></defs>
      <g filter="url(#${id})">
        <path d="${sealPath()}" fill="#9a9a9a"/>
        <circle cx="50" cy="50" r="35.5" fill="#b4b4b4"/><circle cx="50" cy="50" r="31.5" fill="#6c6c6c"/>
        <circle cx="50" cy="50" r="29.2" fill="none" stroke="#909090" stroke-width=".8"/>
        <g fill="#bdbdbd"><path d="M50 77 C49 64 50.6 50 50 29" fill="none" stroke="#bdbdbd" stroke-width="1.5"/>${leaves("", false)}<ellipse cx="50" cy="28" rx="1.9" ry="4"/></g>
      </g></svg>`;
  };
})();
