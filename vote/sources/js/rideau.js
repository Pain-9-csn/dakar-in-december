'use strict';
/* Le rideau : le photocall du gala imprimé sur un tissu à plis, calculé par la carte graphique. Trois ressorts (haut, milieu, bas) donnent le poids du tissu. */
const RIDEAU_FS = `precision highp float;
uniform vec2 R; uniform float T,P,V,D; uniform vec3 O; uniform sampler2D B;
#ifdef CUIT
uniform float A,M;
#endif
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
const vec3 L=vec3(-.46,.52,.72);
const vec3 VEL=vec3(.46,.022,.030), ORC=vec3(.90,.60,.22);
vec3 velours(vec3 n,float ao,float gr){
  float d=max(dot(n,normalize(L)),0.),nv=clamp(n.z,0.,1.),s=pow(1.-nv,2.2);
  return VEL*(.24+1.08*d*d+.16*d)*ao*(.90+.20*gr)+vec3(.62,.13,.15)*s*(.16+.62*d)*ao;
}
vec3 fil(vec3 n,float ao,float t){ // fil de soie dorée
  vec3 l=normalize(L),h=normalize(l+vec3(0,0,1)); float d=max(dot(n,l),0.),s=pow(max(dot(n,h),0.),18.);
  return (ORC*(.16+.92*d)*(.72+.42*t)+vec3(1.,.86,.55)*s*.62)*ao;
}
float bord(float y){ return y<.5?mix(O.x,O.y,smoothstep(0.,1.,y*2.)):mix(O.y,O.z,smoothstep(0.,1.,y*2.-1.)); }
float drape(float y,float m){ // rideau relevé par une embrasse
  float a=smoothstep(.10,.60,y),b=smoothstep(.62,1.05,y); return m*(mix(.63,.86,a)-.30*b);
}
void main(){
  #ifdef CUIT // écran de la salle : le tissu est peint une fois, à plat, puis seulement déplacé
  float w=A,m=w*.5,om=0.; vec2 f=M>.5?vec2(gl_FragCoord.x/R.x*w,(1.-gl_FragCoord.y/R.y)*.2):vec2((gl_FragCoord.x/R.x-.5)*(w+.12)+m,1.-gl_FragCoord.y/R.y);
  #else
  vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R.y; float w=R.x/R.y,m=w*.5;
  #endif
  vec4 c=vec4(0.);
  float x=f.x-m,y=f.y,px=1.5/R.y;
  // ── deux pans ; le gauche passe à peine devant le droit
  float cote=x<.004*(1.-step(.001,O.y))?-1.:1.,d=cote*x,plein=m+.05;
  float e=D>.5?drape(y,m):bord(y)*(plein+.09)+.0022*sin(y*9.+T*.7+cote)*(1.-D); if(O.y<.001&&D<.5) e=cote>0.?-.006:0.;
  float r=D>.5?clamp((plein-e)/plein,.16,1.):clamp((plein-e)/plein,.20,1.),u=(d-e)/r;
  #ifdef CUIT
  cote=x<0.?-1.:1.; d=abs(x); u=d; e=M>.5?99.:-1.;
  #endif
  if(d>e-px&&e<plein+.05){
    float brise=(1.-D)*.010*sin(T*.55+y*3.+cote*1.3)*y, g=u+brise+.020*n2(vec2(u*5.+cote*7.,y*1.6));
    float K=138.,ph=g*K+cote*.7+4.2*n1(g*13.+cote*31.)+.9*sin(y*2.2+cote+g*8.)*y;
    float serre=pow(1.-r,.8),am=mix(.36,1.,smoothstep(0.,.45,O.y+D))*(.50+.62*serre)*(.80+.30*smoothstep(.10,.55,y))*(.62+.55*n1(g*21.+cote*5.));
    // au nœud, le tissu est pincé : les plis convergent vers la corde
    float dn=length(vec2(d*1.05,(y-.435)*.62)),pin=(1.-smoothstep(0.,.24,dn))*V; pin*=pin; ph+=pin*(3.4*sin(atan(y-.435,d+.05)*3.)-6.*d);
    float s1=sin(ph),s2=sin(ph*2.+1.1+cote),c1=cos(ph),c2=cos(ph*2.+1.1+cote);
    float haut=.5+.5*(s1*.80+s2*.20),pente=(c1*.80+c2*.40)*am*(1.+.5*pin);
    vec3 n=normalize(vec3(-pente*cote*1.15,(.05*sin(y*7.+g*20.)+pin*.35*clamp((y-.435)*22.,-1.,1.)),1.));
    float ao=mix(1.,.16+.84*smoothstep(-.05,.80,haut),clamp(.74+serre*.5,0.,1.)),gr=n2(gl_FragCoord.xy*.9)*.6+h2(gl_FragCoord.xy)*.4;
    // l'image imprimée suit le tissu : elle se resserre avec lui quand le rideau s'ouvre
    #ifdef CUIT
    float dec=0.;
    #else
    float dec=(cote>0.?.006:0.)*(1.-step(.001,O.y+D));
    #endif
    vec3 al=pow(texture2D(B,vec2(.5+cote*clamp(u-dec+(haut-.5)*.0016,-.004,m)/w,y)).rgb,vec3(1.25)); float di=max(dot(n,normalize(L)),0.),nv=pow(1.-clamp(n.z,0.,1.),2.);
    vec3 k=al*(.26+1.16*di)*mix(1.,ao,mix(.72,1.,serre))*(.95+.10*gr)+vec3(.55,.12,.09)*nv*(.10+.45*di)*ao;
    // galon tressé au bord et en bas
    float ga=u-.0035,lg=.0125; if(ga<lg&&ga>-.02&&(u>0.)){ float z=u<.0035+lg?y:u,tr=.5+.5*sin(z*760.+(ga/lg-.5)*5.*sign(sin(z*380.))),bo=smoothstep(0.,.0016,ga)*smoothstep(lg,lg-.0016,ga); vec3 ng=normalize(n+vec3((ga/lg-.5)*1.1*cote,.35*(tr-.5),0)); float pli=max(D,smoothstep(.004,.07,O.y)); k=mix(k*mix(1.,.62,pli),mix(k*.5,fil(ng,ao,tr)*(.62+.5*tr),pli),bo); }
    if(D>.5){ float em=abs(y-.606-.10*(m-d)); k*=1.-.5*(1.-smoothstep(.006,.022,em)); if(em<.0085){ float z=em/.0085,tr=.5+.5*sin(d*900.+y*700.); k=fil(normalize(vec3(-.3*cote,(y-.606-.10*(m-d))/.0085*1.1,1.)),1.,tr)*(.55+.6*tr); } }
    k*=mix(.66,1.,smoothstep(0.,.016,cote>0.?d+step(.001,O.y+D)*.03:.03)); // ombre du pan de devant
    #ifndef CUIT
    float vi=1.-.34*smoothstep(.45,1.,length(vec2(x/m*.62,(y-.45)*1.15))); k*=vi*(1.-mix(.50*smoothstep(.72,.92,y),.22*smoothstep(.72,1.,y),max(D,smoothstep(0.,.5,O.y))));
    #endif
    float a=smoothstep(e-px,e+px*.4,d),o=.34*(1.-a)*step(.001,O.y+D); c=vec4(k*a+vec3(.10,.055,.02)*o,a+o);
  } else { float o=(e<plein+.05)?.34*exp(-(e-d)*48.):0.; o*=step(.001,O.y+D); c=vec4(vec3(.10,.055,.02)*o,o); }
  // ── lambrequin : trois festons drapés, frange de soie
  float lv=max(3.,floor(w/.17+.5)); lv=lv-mod(lv+1.,2.); float s=(f.x/w)*lv,si=fract(s)*2.-1.,id=floor(s); float av=1.-si*si, y0=y+P*.32, base=.070+.052*av, fr=.026;
  #ifdef CUIT
  if(M>.5&&y0<base+fr+.05){
  #else
  if(P<.98&&y0<base+fr+.05){
  #endif
    float omb=.62*(1.-smoothstep(base+fr-.012,base+fr+.045,y0)); c.rgb*=1.-omb; c.a=max(c.a,0.);
    #ifdef CUIT
    om=omb;
    #endif
    float t=y0/base;
    if(y0<base){
      float ph=pow(t,.85)*17.+id*1.3+1.1*n2(vec2(si*2.+id*5.,t*3.)),am=.62*smoothstep(0.,.25,1.-abs(si)*.55),sl=cos(ph)*am; float inc=si*.95*t;
      vec3 n=normalize(vec3(sl*inc*.8,sl*1.05,1.)); float ha=.5+.5*sin(ph),jo=smoothstep(1.,.80,abs(si)); float ao=(.40+.60*ha)*mix(.42,1.,jo);
      vec3 k=velours(n,ao,n2(gl_FragCoord.xy*.9)); float ga=base-y0; if(ga<.0095){ float tr=.5+.5*sin(si*(170./lv*3.)+ga*900.); k=mix(k*.6,fil(normalize(n+vec3(0,(ga/.0095-.5)*1.2,0)),ao,tr)*(.62+.5*tr),smoothstep(0.,.0014,ga)*smoothstep(.0095,.0081,ga)); }
      k*=.80+.35*smoothstep(.0,.08,y0); c=vec4(k,1.);
    } else if(y0<base+fr){
      float q=(y0-base)/fr,fx=f.x*1380.+sin(y0*60.+f.x*40.)*.5,brin=.5+.5*sin(fx*1.0),lon=.93+.07*n1(fx*.4);
      if(q<lon){ vec3 k=fil(normalize(vec3(cos(fx)*.7,.15,1.)),(.45+.55*brin)*(1.-.30*q)*mix(.5,1.,smoothstep(1.,.80,abs(si))),brin); float a=q<.72?1.:smoothstep(.12,.45,brin); c=vec4(mix(c.rgb,k*.9,a),max(c.a,a)); }
    }
  }
  #ifdef CUIT
  if(M>.5){ vec3 k=pow(max(c.rgb/max(c.a,.001),0.),vec3(.80)); gl_FragColor=vec4(k*c.a,c.a+(1.-c.a)*(1.-pow(1.-om,.80))); return; }
  #endif
  c.rgb=pow(max(c.rgb,0.),vec3(.80)); c.rgb+=(h2(gl_FragCoord.xy+.5)-.5)*.008*c.a; gl_FragColor=vec4(clamp(c.rgb,0.,1.)*1.,c.a);
}`;
function creerRideau(cv, { net = 1.5 } = {}) {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  let U; try { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, RIDEAU_FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('lien'); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0); U = (n) => gl.getUniformLocation(p, n);
  } catch (e) { console.warn('rideau', e.message); return null; }
  const u = { R: U('R'), T: U('T'), P: U('P'), V: U('V'), D: U('D'), O: U('O') };
  const E = { o: [0, 0, 0], v: [0, 0, 0], but: 0, pel: 1, pelBut: 1, noeud: 0, noeudBut: 0, drape: 0, raideur: 20 }; let q = net, marche = false, avant = 0, lent = 0, mou = 40, perdu = false;
  const taille = () => { const d = Math.min(devicePixelRatio || 1, q), l = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (l && (cv.width !== l || cv.height !== h)) { cv.width = l; cv.height = h; } };
  function dessiner(t) { if (perdu) return; taille(); gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(u.R, cv.width, cv.height); gl.uniform1f(u.T, t); gl.uniform1f(u.P, E.pel); gl.uniform1f(u.V, E.noeud); gl.uniform1f(u.D, E.drape); gl.uniform3f(u.O, ...E.o); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function pas(dt) { // le haut tire, le milieu puis le bas suivent avec du retard
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const c = k ? E.o[k - 1] : E.but, r = k ? 46 : E.raideur, a = k ? 10.5 : 8.6; E.v[k] += ((c - E.o[k]) * r - E.v[k] * a) * h; E.o[k] = Math.max(0, E.o[k] + E.v[k] * h); if (!E.but && E.o[k] < .0012) { E.o[k] = 0; E.v[k] = 0; } }
    E.pel += (E.pelBut - E.pel) * Math.min(1, dt * 3.4); E.noeud += (E.noeudBut - E.noeud) * Math.min(1, dt * 7);
  }
  function image(t) { if (!marche) return; requestAnimationFrame(image); const repos = !E.but && !E.o[2]; if (t - avant < (repos ? 40 : 12)) return; if (repos && avant) { mou = mou * .9 + Math.min(300, t - avant) * .1; if (mou > 80) E.trop = true; } const dt = Math.min(.05, (t - avant) / 1000); if (avant && !repos) { lent = lent * .9 + (t - avant) * .1; if (lent > 34 && q > .8) { q *= .8; lent = 16; } } avant = t; pas(dt); dessiner(t / 1000); }
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdu = true; });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  const motif = (c) => { if (!perdu) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c); };
  return { E, motif, dessiner, perdu: () => perdu, jouer() { if (!marche) { marche = true; avant = 0; requestAnimationFrame(image); } }, arreter() { marche = false; } };
}

/* ── Le photocall, recomposé à la taille exacte de l'écran. genre : 'debut' (avec le titre), 'fin' (place au merci), 'nu' (damas seul) ── */
const PIECES = {}; const pieces = () => (PIECES.pret ??= Promise.all(['titre', 'ker', 'aiguille', 'damas'].map((n) => new Promise((ok) => { const i = new Image(); i.onload = () => { PIECES[n] = i; ok(); }; i.onerror = ok; i.src = `/assets/${n}.webp?v=4`; }))));
function photocall(W, H, genre = 'debut', bas = .2, haut = .078) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; const cx = W / 2;
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#a81614'); g.addColorStop(.45, '#c21d1a'); g.addColorStop(1, '#98100f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (PIECES.damas) { const t = Math.round(H * .52); x.globalCompositeOperation = 'multiply'; x.globalAlpha = .46; for (let a = (cx | 0) - Math.ceil(cx / t) * t; a < W; a += t) for (let b = 0; b < H; b += t) x.drawImage(PIECES.damas, a, b, t, t); }
  // le rayon doré qui tombe du haut
  const f = document.createElement('canvas'), y = f.getContext('2d'), N = 128, d = y.createImageData(N, N); f.width = f.height = N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = (i / (N - 1) - .5) * 2, v = j / (N - 1), l = .42 + .30 * v, a = Math.exp(-((u / l) ** 2) * 2.2) * (1 - v) ** 1.4 * (.80 + .12 * Math.sin(u * 19) + .08 * Math.sin(u * 43 + 1)) * (1 - Math.abs(u) ** 6), k = (j * N + i) * 4; d.data[k] = 255; d.data[k + 1] = 120 + 90 * a; d.data[k + 2] = 14 + 50 * a; d.data[k + 3] = 235 * a; }
  y.putImageData(d, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.imageSmoothingQuality = 'high'; const lr = Math.min(W * 1.2, H * .62); x.drawImage(f, cx - lr / 2, 0, lr, H * .33);
  if (genre === 'nu') return c;
  const met = (n, a, b, l) => { const i = PIECES[n]; if (i) x.drawImage(i, cx + a - l / 2, b - l * i.height / i.width / 2, l, l * i.height / i.width); };
  if (W < H * .72) { // téléphone : colonne centrale, logos en quinconce
    const tw = Math.min(W * .82, H * .46), D = Math.min(W * .31, H * .15), us = W * .275, an = W * .145, th = tw * .618, y1 = .095 * H + D * .62, y2 = y1 + D * .62 + th / 2, fin = y2 + th / 2;
    met('aiguille', -W * .33, H * haut, us); met('aiguille', W * .33, H * haut, us); met('ker', -W * .37, y1 + D * .05, an); met('ker', W * .37, y1 + D * .05, an); met('ker', 0, y1, D); if (genre === 'debut') met('titre', 0, y2, tw);
    if (genre === 'fin') { const b = H * (1 - bas) - an * .7; met('aiguille', -W * .33, b, us); met('ker', 0, b, an); met('aiguille', W * .33, b, us); return c; }
    const libre = H * (1 - bas) - fin, n = Math.max(1, Math.min(2, Math.floor(libre / (an * 1.25)))), pas = libre / n;
    for (let i = 0; i < n; i++) { const b = fin + pas * (i + .5); if (i % 2) { met('ker', -W * .37, b, an); met('aiguille', 0, b, us); met('ker', W * .37, b, an); } else { met('aiguille', -W * .33, b, us); met('ker', 0, b, an); met('aiguille', W * .33, b, us); } }
  } else { // grand écran : la trame du photocall de 5 x 3 m
    const D = H * .155, tw = H * .50, th = tw * .618, y1 = H * .20, y2 = y1 + D * .58 + th / 2, us = H * .17, an = H * .088, m = Math.max(1, Math.round((cx - us * .7) / (H * .245))), pas = (cx - us * .72) / m;
    for (let r = 0; r < 5; r++) for (let i = -m; i <= m; i++) { const b = H * (.075 + r * .205), a = i * pas; if (Math.abs(a) < (r === 0 ? H * .1 : r < 4 ? H * .30 : H * .32)) continue; met((i + r + 40) % 2 ? 'aiguille' : 'ker', a, b, (i + r + 40) % 2 ? us : an); }
    met('ker', 0, y1, D); if (genre === 'debut') met('titre', 0, y2, tw);
  }
  return c;
}
