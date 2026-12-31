'use strict';
/* Le rideau des écrans de la salle. Le tissu de rideau.js, trop lourd à recalculer à chaque image en Full HD, est peint une fois à quatre ouvertures (fermé, à peine ouvert, à moitié, ouvert) ; pendant le mouvement, la carte graphique ne fait que le déplacer et le resserrer. */
const SALLE_FS = `precision highp float;
uniform vec2 R; uniform float T,P; uniform vec3 O; uniform sampler2D A0,A1,A2,A3,L;
float bord(float y){ return y<.5?mix(O.x,O.y,smoothstep(0.,1.,y*2.)):mix(O.y,O.z,smoothstep(0.,1.,y*2.-1.)); }
void main(){
  vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R.y; float w=R.x/R.y,m=w*.5,x=f.x-m,y=f.y,px=1.5/R.y; vec4 c=vec4(0.);
  float ouv=step(.001,O.y),cote=x<0.?-1.:1.,d=cote*x,plein=m+.05,b=bord(y);
  float e=ouv>.5?b*(plein+.09)+.0022*sin(y*9.+T*.7+cote):-.02,r=clamp((plein-e)/plein,.20,1.),u=ouv>.5?max(0.,(d-e)/r):d;
  if(d>e-px&&e<plein+.05){
    float g=u+.005*sin(T*.55+y*3.+cote*1.3)*y*smoothstep(0.,.22,u),t=clamp(b,0.,1.); vec2 q=vec2(.5+cote*max(g,.0006)/(w+.12),1.-y);
    vec3 k=t<.07?mix(texture2D(A0,q).rgb,texture2D(A1,q).rgb,t/.07):t<.45?mix(texture2D(A1,q).rgb,texture2D(A2,q).rgb,(t-.07)/.38):mix(texture2D(A2,q).rgb,texture2D(A3,q).rgb,(t-.45)/.55);
    float vi=1.-.34*smoothstep(.45,1.,length(vec2(x/m*.62,(y-.45)*1.15))); k*=pow(vi*(1.-mix(.50*smoothstep(.72,.92,y),.22*smoothstep(.72,1.,y),smoothstep(0.,.5,O.y))),.80);
    float a=smoothstep(e-px,e+px*.4,d),o=.34*(1.-a)*ouv; c=vec4(k*a+vec3(.16,.10,.044)*o,a+o);
  } else { float o=(e<plein+.05)?.34*exp(-(e-d)*48.)*ouv:0.; c=vec4(vec3(.16,.10,.044)*o,o); }
  float y0=y+P*.32; if(y0<.2){ vec4 v=texture2D(L,vec2(f.x/w,1.-y0*5.)); c=v+c*(1.-v.a); }
  gl_FragColor=c;
}`;
function creerRideauSalle(cv, toile) {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const programme = (fs, noms) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('lien'); const u = {}; for (const n of noms) u[n] = gl.getUniformLocation(p, n); return { p, u };
  };
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
  let four, vif; try { four = programme('#define CUIT\n' + RIDEAU_FS, ['R', 'T', 'P', 'V', 'D', 'O', 'A', 'M', 'B']); vif = programme(SALLE_FS, ['R', 'T', 'P', 'O', 'A0', 'A1', 'A2', 'A3', 'L']); } catch (e) { console.warn('rideau', e.message); return null; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tampon = gl.createFramebuffer(), image0 = texture(), frise = texture(), PAS = [[0, 1], [.07, 1], [.45, .6], [1, .3]], tissus = { debut: PAS.map(texture), nu: PAS.map(texture) };
  const E = { o: [0, 0, 0], v: [0, 0, 0], but: 0, pel: 1, pelBut: 1, noeud: 0, noeudBut: 0, drape: 0, raideur: 20 }; let genre = 'debut', marche = false, avant = 0, perdu = false, reste = [], attente = 0;
  function peindre(cible, l, h, o, m) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cible); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, tampon); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cible, 0);
    gl.bindTexture(gl.TEXTURE_2D, image0); gl.useProgram(four.p); const u = four.u; gl.viewport(0, 0, l, h); gl.uniform1i(u.B, 0); gl.uniform2f(u.R, l, h); gl.uniform1f(u.T, 0); gl.uniform1f(u.P, 0); gl.uniform1f(u.V, 0); gl.uniform1f(u.D, 0); gl.uniform3f(u.O, o, o, o); gl.uniform1f(u.A, cv.width / cv.height); gl.uniform1f(u.M, m); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function preparer() { // une étape à la fois, pour ne jamais figer l'écran
    const l = Math.min(1920, Math.round(innerWidth * (devicePixelRatio || 1))); cv.width = l; cv.height = Math.round(l * innerHeight / innerWidth); const h = cv.height, large = l * (l / h + .12) / (l / h); reste = [() => peindre(frise, l, Math.ceil(h * .2), 0, 1)];
    for (const g of ['debut', 'nu']) { reste.push(() => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, image0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, toile(g)); }); PAS.forEach(([o, k], i) => reste.push(() => peindre(tissus[g][i], Math.round(large * k), h, o, 0))); }
    reste.push(() => { if (!marche) dessiner(0); }); // une première image à blanc : la vraie fermeture part sans attendre
  }
  const suite = () => { clearTimeout(attente); if (perdu || !reste.length) return; reste.shift()(); attente = setTimeout(suite, 40); }, finir = () => { clearTimeout(attente); while (reste.length && !perdu) reste.shift()(); };
  function dessiner(t) {
    if (perdu) return; const u = vif.u; gl.useProgram(vif.p); gl.viewport(0, 0, cv.width, cv.height); [...tissus[genre], frise].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(u[['A0', 'A1', 'A2', 'A3', 'L'][i]], i); });
    gl.uniform2f(u.R, cv.width, cv.height); gl.uniform1f(u.T, t); gl.uniform1f(u.P, E.pel); gl.uniform3f(u.O, ...E.o); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function pas(dt) { // le haut tire, le milieu puis le bas suivent avec du retard
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const c = k ? E.o[k - 1] : E.but, r = k ? 46 : E.raideur, a = k ? 10.5 : 8.6; E.v[k] += ((c - E.o[k]) * r - E.v[k] * a) * h; E.o[k] = Math.max(0, E.o[k] + E.v[k] * h); if (!E.but && E.o[k] < .0012) { E.o[k] = 0; E.v[k] = 0; } }
    E.pel += (E.pelBut - E.pel) * Math.min(1, dt * 3.4);
  }
  function image(t) { if (!marche) return; requestAnimationFrame(image); pas(avant ? Math.min(.05, (t - avant) / 1000) : 1 / 60); avant = t; dessiner(t / 1000); }
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdu = true; clearTimeout(attente); });
  preparer(); suite();
  return { E, cuit: true, motif(g) { genre = g; }, dessiner(t) { finir(); dessiner(t); }, refaire() { preparer(); if (marche || E.o[0] < .9) { finir(); dessiner(avant / 1000); } else suite(); }, perdu: () => perdu, jouer() { finir(); if (!marche) { marche = true; avant = 0; requestAnimationFrame(image); } }, arreter() { marche = false; } };
}
