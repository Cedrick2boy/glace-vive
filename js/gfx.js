// Boîte à outils graphique : textures procédurales, géométries lissées, ombres douces et qualité adaptative.
import * as THREE from 'three';

const V4 = THREE.Vector4;
/** Valeurs partagées par tous les matériaux modifiés. */
export const U = { uEye: { value: new THREE.Vector3(0, 1.7, 0) }, uC: { value: new THREE.Vector2() }, uSpot: { value: [new V4(), new V4()] }, uLamp: { value: new V4() }, uRef: { value: 1 }, uDim: { value: 1 }, uUltra: { value: 0 }, uTr: { value: 1 }, uTrail: { value: null } };

// ---------- textures ----------
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const tex = (c, aniso = 8, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
export const paint = (w, h, f, o = {}) => { const [c, g] = canvas(w, h); f(g, w, h); const t = tex(c, o.aniso ?? 8, o.srgb ?? true); if (o.wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
export const font = (s, w = 800) => `${w} ${s}px "Barlow Condensed", Impact, sans-serif`;
export const grad = (g, x0, y0, x1, y1, ...stops) => { const r = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, c]) => r.addColorStop(p, c)); return r; };
/** Grain discret, pour casser les aplats. */
export function grain(g, x, y, w, h, n, a = .05) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * a})`; g.fillRect(x + Math.random() * w, y + Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
/** Texture de relief qui se répète, calculée depuis une hauteur h(x, y) ou les pixels d'un canevas (bleu = hauteur brute). */
export function relief(N, h, k) {
  const H = new Float32Array(N * N), [c, g] = canvas(N, N), im = g.createImageData(N, N), d = im.data; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = h(x, y);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * k, b = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * k, l = 1 / Math.hypot(a, b, 1), i = (y * N + x) * 4; d[i] = 127.5 * (1 - a * l); d[i + 1] = 127.5 * (1 + b * l); d[i + 2] = h.raw ? 255 * Math.min(1, H[y * N + x]) : 127.5 * (1 + l); d[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = tex(c, 4, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ---------- géométries ----------
/** Surface fermée en u (0 = arrière, 0,25 = +X, 0,5 = avant) : f(u, v) -> [x, y, z]. */
export function surf(nu, nv, f) {
  const p = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; p.push(...f(i === nu ? 0 : u, v)); uv.push(u, v); if (i && j) { const k = j * (nu + 1) + i, q = k - nu - 1; idx.push(q - 1, q, k - 1, q, k, k - 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(); for (let j = 0; j <= nv; j++) { const k = j * (nu + 1), e = k + nu; a.fromBufferAttribute(n, k).add(b.fromBufferAttribute(n, e)).normalize(); n.setXYZ(k, a.x, a.y, a.z); n.setXYZ(e, a.x, a.y, a.z); } return g;
}
/** Courbe lisse passant par pts = [[t, valeur], ...]. */
export const curve = pts => t => { let i = 1; while (i < pts.length - 1 && t > pts[i][0]) i++; const [a, x] = pts[i - 1], [b, y] = pts[i], k = Math.min(1, Math.max(0, (t - a) / (b - a))); return x + (y - x) * k * k * (3 - 2 * k); };
/** Boîte à arêtes arrondies, normales lisses. Les toutes petites n'ont que l'ombrage arrondi. */
export function rbox(w, h, d, r, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d, ...(r < .011 ? [1, 1, 1] : r < .015 ? [1, 3, 3] : [3, 3, 3])), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, D = new THREE.Vector3(), I = new THREE.Vector3(), H = [w / 2, h / 2, d / 2];
  for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)].map((c, k) => Math.abs(c) > H[k] * .9 ? c : Math.sign(c) * (H[k] - Math.min(r, H[k]))); I.set(...q.map((c, k) => Math.sign(c) * Math.min(Math.abs(c), H[k] - Math.min(r, H[k])))); D.set(...q).sub(I).normalize(); p.setXYZ(i, I.x + D.x * r + x, I.y + D.y * r + y, I.z + D.z * r + z); n.setXYZ(i, D.x, D.y, D.z); } return g;
}
/** Teinte une géométrie par sommet ; c : couleur, k(x, y, z) : facteur d'occlusion. */
export function tint(g, c = '#ffffff', k = null) { const C = new THREE.Color(c), p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const f = k ? k(p.getX(i), p.getY(i), p.getZ(i)) : 1; a.set([C.r * f, C.g * f, C.b * f], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }

// ---------- matériaux ----------
/** Ajoute du code à un matériau de three.js. vs / fs : { '#include <x>': 'code ajouté après' }. */
export function patch(m, key, { vp = '', fp = '', vs = {}, fs = {} }) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, m.userData.u || {}); const go = (src, pars, r) => Object.entries(r).reduce((a, [k, c]) => a.replace(k, k + '\n' + c), pars + '\n' + src); s.vertexShader = go(s.vertexShader, vp, vs); s.fragmentShader = go(s.fragmentShader, fp, fs); };
  m.customProgramCacheKey = () => key; return m;
}
const CELL = { vp: 'attribute vec2 aCell;', vs: { '#include <uv_vertex>': '#ifdef USE_MAP\nvMapUv += aCell;\n#endif' } };
/** Une image par exemplaire : l'attribut aCell choisit la case de l'atlas. */
export const celled = m => patch(m, 'case', CELL);
/** Copie vue dans la glace : sans éclairage, qui s'efface avec la hauteur. */
export function mirrorMat(map = null, color = '#ffffff', o = {}, cell = false) {
  return patch(new THREE.MeshBasicMaterial({ map, color, fog: false, ...o }), 'miroir' + cell, {
    vp: 'varying float vDeep;' + (cell ? CELL.vp : ''), vs: { ...(cell ? CELL.vs : {}), '#include <project_vertex>': 'vec4 wq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvDeep = -(modelMatrix * wq).y;' },
    fp: 'varying float vDeep;', fs: { '#include <color_fragment>': 'diffuseColor.rgb = mix(diffuseColor.rgb * .8, vec3(.03, .045, .065), smoothstep(0., 1.9, vDeep));' }
  });
}

/** Liseré de lumière des projecteurs sur les contours ; actif en « Ultra belle » seulement. */
export function rim(m) {
  const f = m.onBeforeCompile, k = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { f.call(m, s, r); Object.assign(s.uniforms, { uUltra: U.uUltra, uDim: U.uDim }); s.fragmentShader = 'uniform float uUltra, uDim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (uUltra > 0.) { float rm = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.2), hi = smoothstep(-.35, .9, dot(normal, viewMatrix[1].xyz)); totalEmissiveRadiance += (diffuseColor.rgb * .9 + .1) * vec3(.85, .95, 1.1) * rm * hi * .75 * uDim; }'); }; m.customProgramCacheKey = () => k + 'lisere'; return m;
}

// ---------- ombres douces ----------
// Quatre coins et le centre suffisent hors de la pénombre ; le filtre complet ne tourne que sur les bords.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(', `float getShadow( sampler2D m, vec2 sz, float k, float bias, float r, vec4 c ) {
    if ( k <= 0. ) return 1.;
    vec3 p = c.xyz / c.w; p.z += bias; vec2 e = min( p.xy, 1. - p.xy ); float fade = smoothstep( 0., .1, min( e.x, e.y ) ); if ( fade <= 0. || p.z > 1. ) return 1.;
    vec2 t = 1. / sz, q = t * r; float s = texture2DCompare( m, p.xy, p.z ) + texture2DCompare( m, p.xy + q, p.z ) + texture2DCompare( m, p.xy - q, p.z ) + texture2DCompare( m, p.xy + vec2( q.x, -q.y ), p.z ) + texture2DCompare( m, p.xy + vec2( -q.x, q.y ), p.z );
    if ( s > 4.5 ) return 1.; if ( s < .5 ) return 1. - k * fade;
    vec2 f = fract( p.xy * sz + .5 ), b = p.xy - ( f - .5 ) * t - 1.5 * t; s = 0.;
    for ( int i = 0; i < 4; i++ ) { float wx = i == 0 ? 1. - f.x : i == 3 ? f.x : 1.; for ( int j = 0; j < 4; j++ ) { float wy = j == 0 ? 1. - f.y : j == 3 ? f.y : 1.; s += wx * wy * texture2DCompare( m, b + vec2( float( i ), float( j ) ) * t, p.z ); } }
    return mix( 1., s / 9., k * fade );
  }
  float getShadowOrig(`);

/** Lumière principale : sa carte d'ombre suit le joueur, calée sur la grille pour ne pas scintiller. */
export class Sun {
  constructor(scene) {
    const l = this.light = new THREE.DirectionalLight('#fff4e2', 2.5); scene.add(l, l.target); this.off = new THREE.Vector3(10, 18, 8); l.castShadow = true; l.shadow.bias = -.0006; l.shadow.normalBias = .012; l.shadow.radius = 2; l.shadow.intensity = .72;
    this.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(this.off, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))); this.qi = this.q.clone().invert(); this.p = new THREE.Vector3(); this.size(1024, 7.5);
  }
  size(px, half) { const s = this.light.shadow, c = s.camera; this.step = 2 * half / px; c.left = c.bottom = -half; c.right = c.top = half; c.near = 8; c.far = 32; c.updateProjectionMatrix(); if (s.mapSize.x !== px) { s.mapSize.set(px, px); s.map?.dispose(); s.map = null; } }
  follow(x, z) { const p = this.p.set(x, 0, z).applyQuaternion(this.qi), k = this.step; p.x = Math.round(p.x / k) * k; p.y = Math.round(p.y / k) * k; p.applyQuaternion(this.q); this.light.target.position.copy(p); this.light.position.copy(p).add(this.off); }
}

// ---------- qualité ----------
const KEY = 'glace-vive-rendu-v1';
/**
 * Niveau : 4 = ultra (jamais choisi seul), 3 = tout, 2 = reflets des bandes seulement, 1 = sans reflets ni ombres portées (les ombres de contact restent).
 * Dans le casque, essaie d'abord 72 images par seconde.
 * Descend quand la cadence chute, sans recompiler de shader (donc sans à-coup). Remonte prudemment à l'écran seulement.
 */
export class Quality {
  constructor(renderer, apply) { this.r = renderer; this.apply = apply; this.xr = false; this.level = 3; this.avg = 0; this.bad = this.good = this.wait = 0; this.ratio = this.max = Math.min(globalThis.devicePixelRatio || 1, 2); try { this.cap = +localStorage.getItem(KEY) || 3; } catch { this.cap = 3; } }
  start(xr, mode) { this.xr = xr; this.mode = mode; this.level = mode === 'fluide' ? 1 : mode === 'ultra' ? 4 : xr && mode === 'auto' ? this.cap : 3; this.ratio = this.max; this.target = 1 / 60; this.wait = 4; this.bad = this.good = 0; this.set(); }
  set() { if (this.xr) this.r.xr.setFoveation([0, 1, .7, .4, .15][this.level]); else if (this.r.getPixelRatio() !== this.ratio) { this.r.setPixelRatio(this.ratio); } this.apply(this.level, this.xr); }
  /** dt : durée réelle de l'image (s). */
  tick(dt) {
    if (this.mode !== 'auto' || dt > .25) return; if ((this.wait -= dt) > 0) { this.avg = dt; return; } this.avg += (dt - this.avg) * .04;
    const t = this.xr ? 1 / (this.r.xr.getSession()?.frameRate || 72) : 1 / 60; if (this.avg > t * 1.18) { this.bad += dt; this.good = 0; } else { this.bad = Math.max(0, this.bad - dt); this.good += dt; }
    if (this.bad > 1.2) { this.bad = 0; this.wait = 1.5; const ses = this.xr && this.r.xr.getSession(); if (ses?.frameRate > 73 && ses.supportedFrameRates?.includes(72)) ses.updateTargetFrameRate(72).catch(() => {}); else if (!this.xr && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - .25); this.set(); } else if (this.level > 1) { this.level--; if (this.xr) try { localStorage.setItem(KEY, this.level); } catch { /* stockage absent */ } this.set(); } }
    else if (!this.xr && this.good > 20 && this.ratio < this.max && this.level === 3) { this.good = -40; this.ratio = Math.min(this.max, this.ratio + .25); this.wait = 2; this.set(); }
  }
}
