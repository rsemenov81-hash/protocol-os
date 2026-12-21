// The street outside, as a live shot. One still photograph, a depth map and eleven real windows,
// relit every frame: dose lights, lamp glow on the snow, weather with depth, and the sun where it
// actually is over Washington. Decorative only. It reads two numbers from the page and stores nothing.
const PLATE = [1920, 1080];
export const WINDOWS = [ // corners in the photograph, in the order they light (kept in step with HOUSE_WINDOWS)
  [888,560,962,557,961,739,888,739], [773,586,830,570,828,742,774,747], [1046,546,1105,538,1107,719,1048,723],
  [893,280,964,277,962,416,893,416], [786,306,835,298,834,433,788,438], [1038,262,1096,239,1098,384,1040,400],
  [1201,182,1273,161,1284,318,1212,337], [901,79,960,79,959,166,901,166], [796,113,833,104,832,186,798,196],
  [1543,343,1688,309,1736,606,1560,622], [1796,313,1888,309,1926,582,1834,577],
];
const LAMPS = [[1120,604,17,1], [1313,562,18,1], [605,728,11,.7], [695,707,12,.7], [348,823,9,.35]];
const N = WINDOWS.length;

export const isWinter = (d = new Date()) => d.getMonth() === 11 || d.getMonth() < 2;
// Height of the sun over Washington, DC, in degrees.
export function sunAltitude(t = Date.now()) {
  const r = Math.PI / 180, d = t / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * r;
  const L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const ha = ((18.697374558 + 24.06570982441908 * d) % 24) * 15 * r - 77.04 * r - ra, lat = 38.91 * r;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha)) / r;
}
// sun altitude → exposure, air tint, sky (top, horizon), strength of the lights, low sun, colour
const LOOKS = [
  [-12, { exp: 1.55, amb: [.50,.63,1.0], top: [.004,.008,.026], low: [.016,.026,.062], lights: 1.25, sun: 0, sat: .9, star: 1 }],
  [-5, { exp: 1.75, amb: [.84,.92,1.12], top: [.045,.085,.29], low: [.17,.20,.42], lights: 1.05, sun: 0, sat: 1, star: 0 }],
  [1.5, { exp: 2.5, amb: [1.06,.94,.98], top: [.15,.22,.44], low: [.92,.47,.30], lights: .8, sun: 1, sat: 1.05, star: 0 }],
  [13, { exp: 4.1, amb: [1.0,1.0,1.03], top: [.34,.44,.60], low: [.66,.72,.80], lights: .42, sun: .3, sat: .86, star: 0 }],
];
const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t;
export function lookFor(alt) {
  if (alt <= LOOKS[0][0]) return LOOKS[0][1];
  for (let i = 1; i < LOOKS.length; i++) if (alt < LOOKS[i][0]) {
    const [a0, A] = LOOKS[i - 1], [a1, B] = LOOKS[i], t = (alt - a0) / (a1 - a0);
    return Object.fromEntries(Object.keys(A).map(k => [k, mix(A[k], B[k], t)]));
  }
  return LOOKS.at(-1)[1];
}

const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0,1); }`;
// each window and lamp drawn into a light map laid out like the photograph
const LIGHT_V = `#version 300 es
in vec2 p; in vec2 q; in float id; uniform float on[${N}]; uniform float t; out vec2 vq; out vec2 uv; flat out float k; flat out float lamp;
void main(){ int i=int(id); lamp=step(${N}.,id); vq=q; uv=p;
  if(i<${N}) k=on[i]; else { float n=id*7.; k=fract(id)*2.*(.93+.05*sin(t*7.3+n)+.04*sin(t*13.7+n*2.)); }
  gl_Position=vec4(p*2.-1.,0,1); }`;
const LIGHT_F = `#version 300 es
precision highp float; in vec2 vq; in vec2 uv; flat in float k; flat in float lamp; uniform sampler2D map; out vec4 o;
void main(){ float open=1.-texture(map,uv).b*.9;
  if(lamp>.5){ float d=length(vq*2.-1.); o=vec4(0,k*smoothstep(1.,.15,d)*open,0,0); }
  else { vec2 e=min(vq,1.-vq); open*=smoothstep(0.,.05,e.x)*smoothstep(0.,.03,e.y); o=vec4(k*(.62+.55*vq.y)*open,0,open,0); } }`;
const BLUR_F = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D tex; uniform vec2 d; out vec4 o;
void main(){ vec4 s=texture(tex,v)*.1329; float w[6]=float[6](.1258,.1066,.0808,.0549,.0334,.0320); for(int i=0;i<6;i++){ vec2 k=d*(float(i)+1.); s+=(texture(tex,v+k)+texture(tex,v-k))*w[i]; } o=s; }`;
const NOISE = `float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return n2(p)*.55+n2(p*2.1+7.)*.3+n2(p*4.3+3.)*.15; }`;
const FILM_F = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D plate,map,light,near,wide; uniform vec2 res,cam,shift; uniform float scale,t,wind,winter,exposure,lights,sun,sat,star,swell,grain;
uniform vec3 amb,top,low;
${NOISE}
const vec3 WARM=vec3(1.,.50,.16), LAMP=vec3(1.,.60,.27);
void main(){
  vec2 px=(vec2(v.x,1.-v.y)-.5)*res/scale+cam, uv=px/vec2(1920.,1080.), s=uv;
  for(int i=0;i<4;i++){ float d=texture(map,s).r; s=uv+shift*(d-.46); }
  vec4 m=texture(map,s);
  float gust=.6+.4*sin(t*.31+s.x*3.);
  s+=m.b*wind*gust*vec2(sin(t*1.7+s.x*38.+s.y*21.),.6*sin(t*2.1+s.x*27.))*.00085;
  m=texture(map,s);
  vec3 base=pow(texture(plate,clamp(s,.001,.999)).rgb,vec3(2.2)); float lum=dot(base,vec3(.3,.59,.11));
  float sky=1.-smoothstep(.015,.07,m.r), snow=m.g*winter;
  sky=max(sky,smoothstep(.012,.05,base.b-base.r*1.55)*smoothstep(.36,.30,s.x)*smoothstep(.62,.5,s.y)*smoothstep(.02,.2,m.b)); // sky between the leaves
  vec4 L=texture(light,s); vec2 a=texture(near,s).rg, b=texture(wide,s).rg;
  vec3 spill=WARM*(a.r*1.1+b.r*2.2)+LAMP*(a.g*2.6+b.g*3.);
  vec3 col=base*amb;
  // low sun raking the upper floors
  float rake=smoothstep(.62,.05,s.y)*smoothstep(.2,.75,fbm(s*vec2(9.,6.)+3.));
  col+=base*vec3(2.6,1.15,.45)*sun*rake*(1.-sky);
  // windows: dark glass holding a little sky, or a lit room behind the curtains
  vec3 dark=base*vec3(.16,.19,.25)*mix(vec3(1.),low+.4,.5)+mix(low,top,.5)*(.006+.02*smoothstep(.35,.8,fbm(s*vec2(7.,11.)+s.yx*4.)))*(.35+lum*4.);
  vec3 lit=(base*vec3(1.75,1.02,.54)+WARM*(.004+.34*lum))*(.7+.6*lights);
  float cov=clamp(L.b,0.,1.), on=cov>.02?clamp(L.r/cov,0.,1.6):0.;
  col=mix(col,mix(dark,lit*(1.+.35*swell),min(on,1.2)),cov);
  // what the lights do to brick, iron and snow around them
  col+=(base*3.4+snow*vec3(.115,.1,.09)*(.4+lum*5.))*spill*lights*(1.-sky)*(1.-cov);
  // sky, with slow cloud; stars only on a clear night
  float cl=fbm(vec2(s.x*3.2-t*.006,s.y*5.)); vec3 air=mix(top,low,smoothstep(-.02,.24,s.y+.10*cl)); air=mix(air,air*1.25+.004,smoothstep(.45,.8,cl));
  vec2 c=floor(s*vec2(620.,350.)); float st=step(.9972,h(c))*(.6+.4*sin(t*2.+h(c+3.)*40.)); air+=st*star*vec3(.5,.55,.7)*(1.-winter*.6);
  col=mix(col,air/exposure*1.7,sky);
  // breath of mist low in the street, catching the lamps
  float fog=fbm(vec2(s.x*4.+t*.018,s.y*7.-t*.01))*smoothstep(.55,.98,s.y)*(1.-m.r*.75);
  col+=fog*(mix(low,top,.5)*.075+spill*.16*lights);
  // halation: bright light bleeding into the air and the lens
  col+=(WARM*(a.r*.05+b.r*.11)+LAMP*(a.g*.24+b.g*.26))*lights*(1.+1.4*swell);
  col*=exposure; float g=dot(col,vec3(.3,.59,.11)); col=mix(vec3(g),col,sat);
  vec2 q=v-.5; col*=1.-dot(q,q)*.5;
  col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=pow(clamp(col,0.,1.),vec3(1./2.2));
  col+=(h(gl_FragCoord.xy+fract(t*7.)*91.)-.5)*grain;
  vec2 e=step(vec2(0),uv)*step(uv,vec2(1)); o=vec4(col*e.x*e.y,1); }`;
const FALL_V = `#version 300 es
in vec4 seed; uniform vec2 res,cam,shift; uniform float scale,t,winter,amount,dpr,lights; uniform sampler2D map,near,wide; uniform vec3 sky;
out vec4 c; out float soft; out float spin; out float leaf;
void main(){ float z=seed.z*seed.z*1.35+.06, big=smoothstep(1.02,1.4,z); leaf=1.-winter;
  float sp=mix(26.,115.,z)*(.8+.4*seed.w)*mix(1.5,1.,winter);
  vec2 span=res/scale*1.12+vec2(60.), w=vec2(seed.x*7919.,seed.y*6007.);
  w+=vec2(sin(t*(.35+seed.w*.5)+seed.x*40.)*mix(8.,34.,z)*mix(2.4,1.,winter)+t*mix(5.,22.,z),t*sp);
  w-=cam*(z-.46)*.35; vec2 px=mod(w,span)-span*.5, uv=(px+cam)/vec2(1920.,1080.);
  vec2 at=clamp(uv,.002,.998); float d=textureLod(map,at,0.).r; float vis=z>1.?1.:smoothstep(d-.07,d+.02,z);
  vec2 a=textureLod(near,at,0.).rg, b=textureLod(wide,at,0.).rg;
  vec3 glow=vec3(1.,.58,.24)*(a.r*1.2+b.r*1.6+a.g*4.+b.g*3.)*lights;
  float size=mix(2.4,5.2,z)*(.7+.6*seed.w)*sqrt(scale)*1.15; size=mix(size,size*(3.5+4.*seed.w),big*winter); size=mix(size*4.2,size,winter);
  vec3 day=mix(vec3(.62,.70,.86),sky*1.6+.25,.5); c=winter>.5?vec4(min(day*.95+glow,vec3(1.)),1.):vec4(mix(vec3(.42,.12,.02),vec3(.75,.33,.05),seed.w)*(.35+glow*.6+sky*.6),1.);
  float shown=step(fract(seed.x*51.7+seed.y*13.),mix(.045,amount,winter)); c.a=vis*shown*mix(mix(.35,.95,fract(seed.y*17.)),mix(.08,.18,seed.w),big*winter); soft=mix(mix(.55,.95,fract(seed.w*7.3)),.97,big); spin=t*(.6+seed.w)+seed.x*30.;
  gl_Position=vec4((px+0.)*scale/res*vec2(2.,-2.),0,1); gl_PointSize=c.a>0.?max(size*dpr,1.6):0.; }`;
const FALL_F = `#version 300 es
precision highp float; in vec4 c; in float soft; in float spin; in float leaf; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.-1.; float a;
  if(leaf>.5){ float s=sin(spin),k=cos(spin); q=mat2(k,-s,s,k)*q; q.x/=.35+.6*abs(sin(spin*.7)); float r=length(q),th=atan(q.x,-q.y); a=smoothstep(.06,-.06,r-(.52+.26*cos(th*5.)*step(r,2.)*(.6+.4*cos(th))));}
  else a=smoothstep(1.,1.-soft,length(q));
  o=vec4(c.rgb*c.a*a,c.a*a); }`;

const ease = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10);
const cover = (w, h) => Math.max(w / PLATE[0], h / PLATE[1]) * 1.015; // a hair of overscan, so parallax never shows an edge
const blend = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, s: a.s * Math.pow(b.s / a.s, k) });
// A camera move through timed positions as one smooth curve: it never stops at a mark.
function along(keys, t, w, h) {
  const p = keys.map(([at, cam]) => { const c = cam(w, h); return [at, c.x, c.y, Math.log(c.s)]; }), last = p.length - 1;
  if (t <= p[0][0]) return { x: p[0][1], y: p[0][2], s: Math.exp(p[0][3]) };
  if (t >= p[last][0]) return { x: p[last][1], y: p[last][2], s: Math.exp(p[last][3]) };
  const i = p.findIndex(q => q[0] > t) - 1, a = p[i], b = p[i + 1], d = b[0] - a[0], u = (t - a[0]) / d;
  const slope = (j, k) => j <= 0 || j >= last ? 0 : (p[j + 1][k] - p[j - 1][k]) / (p[j + 1][0] - p[j - 1][0]);
  const at = (k) => (2*u**3 - 3*u*u + 1) * a[k] + (u**3 - 2*u*u + u) * d * slope(i, k) + (-2*u**3 + 3*u*u) * b[k] + (u**3 - u*u) * d * slope(i + 1, k);
  return { x: at(1), y: at(2), s: Math.exp(at(3)) };
}
// A framing on the photograph: a point to look at and a zoom on top of filling the screen, kept inside the picture.
export const look = (x, y, zoom = 1) => (w, h) => {
  const s = cover(w, h) * zoom, mx = w / 2 / s, my = h / 2 / s, keep = (v, m, size) => Math.min(size - m, Math.max(m, v));
  return { x: keep(x, mx, PLATE[0]), y: keep(y, my, PLATE[1]), s };
};
export const OPENING = { seconds: 3.1, curtain: true, keys: [[0, look(520, 250, 1.5)], [1.5, look(800, 470, 1.22)], [3.1, look(1010, 540, 1.02)]] };
export const FINALE = {
  seconds: 7.6, pace: .55, keys: [[1.5, look(1215, 590, 1.9)], [3.4, look(1010, 420, 1.35)], [5.4, look(1010, 540, 1)], [7.6, look(1010, 530, 1.045)]],
  lit: (t) => t < 1.5 ? 0 : Math.min(N, 1 + Math.floor((t - 1.5) / .26)), swell: (t) => Math.max(0, 1 - Math.abs(t - 4.5) / 1.1),
};
const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// Returns a stage that behaves like a muted <video> (play, pause, src), so motion.js runs it unchanged. Null: use the film.
export async function openStreet({ canvas, frame, win = window, url = (p) => new URL(p, import.meta.url).href }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const winter = isWinter() ? 1 : 0, small = win.matchMedia('(prefers-reduced-motion: reduce)');
  let plate, map;
  try { [plate, map] = await Promise.all([picture(url(winter ? './assets/street-winter.webp' : './assets/autumn-dc-blue-hour-poster.jpg')), picture(url('./assets/street-map.webp'))]); } catch { return null; }

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const tex = (w, h, data, fmt = gl.RGBA8) => {
    const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
    if (data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, data); else gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, fmt === gl.RGBA8 ? gl.UNSIGNED_BYTE : gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return x;
  };
  let P, T, B;
  const build = () => {
    const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8;
    const target = (w, h) => { const t = tex(w, h, null, half), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    P = { light: program(LIGHT_V, LIGHT_F), blur: program(VERT, BLUR_F), film: program(VERT, FILM_F), fall: program(FALL_V, FALL_F) };
    T = { plate: tex(0, 0, plate), map: tex(0, 0, map), light: target(960, 540), n1: target(240, 135), n2: target(240, 135), w1: target(96, 54), w2: target(96, 54) };
    const quads = [];
    const quad = (c, id) => { const q = [[0,0],[1,0],[1,1],[0,1]]; for (const i of [0,1,2,0,2,3]) quads.push(c[i*2]/PLATE[0], c[i*2+1]/PLATE[1], ...q[i], id); };
    WINDOWS.forEach((w, i) => quad(w, i)); LAMPS.forEach(([x, y, r, k], i) => quad([x-r,y-r*1.3,x+r,y-r*1.3,x+r,y+r*1.3,x-r,y+r*1.3], N + i + k * .49));
    const seeds = new Float32Array(900 * 4).map(() => Math.random());
    const buffer = (data, prog, parts) => {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const stride = parts.reduce((s, [, n]) => s + n, 0); let off = 0;
      for (const [name, n] of parts) { const l = gl.getAttribLocation(prog.p, name); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride * 4, off * 4); } off += n; }
      return { vao, count: data.length / stride };
    };
    B = { light: buffer(quads, P.light, [['p', 2], ['q', 2], ['id', 1]]), blur: buffer([-1,-1,3,-1,-1,3], P.blur, [['p', 2]]), film: buffer([-1,-1,3,-1,-1,3], P.film, [['p', 2]]), fall: buffer(seeds, P.fall, [['seed', 4]]) };
  };
  try { build(); } catch (e) { console.warn('Live street unavailable:', e.message); return null; }

  const on = new Float32Array(N), state = { lit: 0, sun: null, amount: .5, playing: false, shot: null, clock: 20 + Math.random() * 40, swell: 0 };
  const seedOfDay = Math.sin(Math.floor(Date.now() / 864e5) * 12.9898) * 43758.5453; state.amount = .4 + .5 * (seedOfDay - Math.floor(seedOfDay)); // some days flurries, some days real snow
  let raf = 0, last = 0, tilt = [0, 0], aim = [0, 0];
  const bind = (prog, list) => { gl.useProgram(prog.p); list.forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u[name], i); }); };
  const size = () => {
    const dpr = Math.min(win.devicePixelRatio || 1, state.shot ? 1.75 : 2), r = frame.getBoundingClientRect(), w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w: r.width, h: r.height, dpr };
  };
  function draw(dt) {
    const { w, h, dpr } = size(), look = lookFor(state.sun ?? sunAltitude()), t = state.clock;
    let c = { x: 960, y: 540, s: cover(w, h) }, sway = 1;
    if (state.shot) { c = state.shot.camera(w, h); sway = 2.2; }
    aim = [Math.sin(t * .11) * .5 + tilt[0], Math.sin(t * .083 + 1) * .3 + tilt[1] - Math.min(1, win.scrollY / 500) * .8];
    const shift = [aim[0] * .0058 * sway, aim[1] * .0062 * sway];
    for (let i = 0; i < N; i++) { // a bulb: a flicker as it catches, then it settles
      const want = i < (state.shot?.lit ?? state.lit) ? [1,1,1,1,1,1,1,1,1,.42,.7][i] : 0; // the two near bay windows are large: turned down so they do not wash the shot
      if (!dt) on[i] = want; else on[i] += (want - on[i]) * Math.min(1, dt * (want ? 2.6 : 5));
    }
    const glow = Array.from(on, (v, i) => v > .02 && v < .36 ? v * (.75 + .35 * Math.sin(t * 41 + i * 9)) : v * (1 + .025 * Math.sin(t * (.9 + i * .13) + i * 5)));
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.light.f); gl.viewport(0, 0, 960, 540); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    bind(P.light, [['map', T.map]]); gl.uniform1fv(P.light.u.on, glow); gl.uniform1f(P.light.u.t, t); gl.bindVertexArray(B.light.vao); gl.drawArrays(gl.TRIANGLES, 0, B.light.count);
    gl.bindVertexArray(B.blur.vao);
    for (const [from, to, dx, dy] of [[T.light, T.n1, 1 / 150, 0], [T.n1, T.n2, 0, 1 / 84], [T.n2, T.w1, 1 / 42, 0], [T.w1, T.w2, 0, 1 / 23]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); bind(P.blur, [['tex', from.t]]); gl.uniform2f(P.blur.u.d, dx * .55, dy * .55); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    const f = P.film.u;
    bind(P.film, [['plate', T.plate], ['map', T.map], ['light', T.light.t], ['near', T.n2.t], ['wide', T.w2.t]]);
    gl.uniform2f(f.res, w, h); gl.uniform2f(f.cam, c.x, c.y); gl.uniform2f(f.shift, ...shift);
    for (const [k, v] of Object.entries({ scale: c.s, t, wind: winter ? .55 : 1, winter, exposure: look.exp * (winter ? 1 : .8), lights: look.lights, sun: look.sun, sat: look.sat * .9, star: look.star, swell: state.swell, grain: .035 })) gl.uniform1f(f[k], v);
    gl.uniform3fv(f.amb, look.amb); gl.uniform3fv(f.top, look.top); gl.uniform3fv(f.low, look.low);
    gl.bindVertexArray(B.film.vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (small.matches) return; // a still of falling snow is only specks
    const s = P.fall.u; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    bind(P.fall, [['map', T.map], ['near', T.n2.t], ['wide', T.w2.t]]);
    gl.uniform2f(s.res, w, h); gl.uniform2f(s.cam, c.x, c.y); gl.uniform1f(s.scale, c.s); gl.uniform1f(s.t, t); gl.uniform1f(s.winter, winter); gl.uniform1f(s.dpr, dpr); gl.uniform1f(s.lights, look.lights);
    gl.uniform1f(s.amount, (state.shot ? 1 : .55) * state.amount); gl.uniform3fv(s.sky, look.low.map(v => Math.min(1, v * look.exp)));
    gl.bindVertexArray(B.fall.vao); gl.drawArrays(gl.POINTS, 0, B.fall.count);
  }
  const loop = (now) => {
    raf = win.requestAnimationFrame(loop);
    if (!state.shot && now - last < 31) return; // thirty frames is plenty for the strip, and easy on the battery
    const real = (now - last) / 1000 || .016, dt = Math.min(.1, real); last = now;
    state.clock += dt * (state.shot?.pace ?? 1); state.shot?.tick(real); draw(dt);
  };
  const run = () => { const go = !gl.isContextLost() && (state.playing || state.shot); if (go && !raf) { last = win.performance.now(); raf = win.requestAnimationFrame(loop); } if (!go && raf) { win.cancelAnimationFrame(raf); raf = 0; } };
  const still = () => { if (!raf && !gl.isContextLost()) draw(0); };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); run(); frame.classList.remove('live'); });
  canvas.addEventListener('webglcontextrestored', () => { try { build(); frame.classList.add('live'); run(); still(); } catch {} });
  win.addEventListener('resize', still); win.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') tilt = [e.clientX / win.innerWidth - .5, e.clientY / win.innerHeight - .5]; }, { passive: true });
  win.setInterval(still, 60000); // a paused street still keeps the time of day

  let src = null;
  Object.defineProperty(canvas, 'src', { get: () => src, set: (v) => { src = v; } });
  Object.assign(canvas, {
    getAttribute: (k) => k === 'src' ? src : Element.prototype.getAttribute.call(canvas, k), removeAttribute: (k) => { if (k === 'src') src = null; else Element.prototype.removeAttribute.call(canvas, k); },
    load() {}, canPlayType: () => 'maybe', async play() { state.playing = true; run(); }, pause() { state.playing = false; run(); still(); },
  });
  const street = {
    state, still, winter: !!winter, get playing() { return state.playing; },
    set lit(n) { if (n === state.lit) return; state.lit = n; still(); }, get lit() { return state.lit; },
    get allowed() { let paused = false; try { paused = win.localStorage.getItem('scott_motion_paused') === '1'; } catch {} return !paused && !small.matches && !gl.isContextLost(); },
    OPENING, FINALE,
    get filming() { return !!state.shot; },
    // A short film over the whole screen, then back into the strip it came from. Any tap calls cut().
    // keys: [seconds, camera]; onTime(seconds, closing) lets the page place its words; resolves when the page is back.
    film({ keys, seconds, lit = () => state.lit, swell = () => 0, pace = 1, curtain = false, onTime }) {
      if (state.shot) return Promise.resolve();
      return new Promise((done) => {
        const at = frame.parentElement.getBoundingClientRect(), top = Math.max(0, win.document.getElementById('shellbar')?.getBoundingClientRect().bottom || 0);
        const strip = (w, h) => { const s = cover(at.width, at.height); return { x: 960, y: 540 + (h / 2 - at.top - at.height / 2) / s, s }; };
        const path = [...(curtain ? [] : [[0, strip]]), ...keys];
        let t = 0, frames = 0, closing = null, from = null, now = null;
        const shot = {
          pace, lit: 0,
          camera(w, h) {
            const open = along(path, t, w, h);
            if (closing === null) return (now = open);
            from ??= now || open; return blend(from, strip(w, h), ease((t - closing) / .95));
          },
          tick(dt) {
            t += dt; frames++;
            if (closing === null && (t >= seconds || (t > 1.3 && frames / t < 13))) closing = t; // over, or too heavy for this phone
            const { width: w, height: h } = frame.getBoundingClientRect(), c = shot.camera(w, h), u = closing === null ? (curtain ? 1 : ease(t / 1.15)) : 1 - ease((t - closing) / .95), low = Math.max(0, h - Math.max(at.bottom, 0));
            // the opening grows with the photograph and never past its edge, so no black shows around it
            const above = Math.max(Math.max(0, Math.min(top, at.bottom)) * (1 - u), h / 2 - c.y * c.s), below = Math.max(low * (1 - u), h / 2 - (PLATE[1] - c.y) * c.s);
            frame.style.clipPath = `inset(${Math.ceil(above)}px 0 ${Math.ceil(below)}px 0)`;
            shot.lit = closing === null ? lit(t) : state.lit; state.swell = closing === null ? swell(t) : state.swell * .9;
            onTime?.(t, closing !== null);
            if (closing !== null && t - closing >= .95) {
              state.shot = null; state.swell = 0; frame.classList.remove('wide'); frame.style.clipPath = '';
              run(); still(); done();
            }
          },
          cut() { closing ??= t; },
        };
        frame.classList.add('wide'); state.shot = shot; shot.tick(0); run();
      });
    },
    cut() { state.shot?.cut(); },
  };
  frame.classList.add('live'); still();
  return { stage: canvas, street };
}
