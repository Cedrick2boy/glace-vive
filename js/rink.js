// Aréna : glace, bandes, baies vitrées, buts, gradins, éclairage et tableau de pointage.
import * as THREE from 'three';
import { RINK, NET, PUCK } from './physics.js';
import { drawLogo } from './logo.js';
import { mergeGeometries } from './merge.js';
import { U, tex, canvas, paint, font, grad, grain, relief, rbox, tint, patch, mirrorMat, Sun } from './gfx.js';

export const RED = '#c4122f', BLUE = '#0a4da2';

function outline(inset = 0, seg = 14) {
  const { hw, hl, r } = RINK, pts = [], R = r - inset;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]])
    for (let i = 0; i <= seg; i++) {
      const a = (a0 + 90 * i / seg) * Math.PI / 180;
      pts.push(new THREE.Vector2(sx * (hw - r) + Math.cos(a) * R, sz * (hl - r) + Math.sin(a) * R));
    }
  return pts;
}

function iceTexture() {
  const S = 66, W = Math.round(RINK.hw * 2 * S), H = Math.round(RINK.hl * 2 * S), [c, g] = canvas(W, H);
  g.fillStyle = '#dceaf2'; g.fillRect(0, 0, W, H);
  g.translate(W / 2, H / 2); g.scale(S, S);
  // nuances de glace et traces de patins
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '170,200,220'},.05)`; g.beginPath(); g.ellipse((Math.random() - .5) * 26, (Math.random() - .5) * 61, 1 + Math.random() * 3, .5 + Math.random() * 2, Math.random() * 3, 0, 7); g.fill(); }
  const hline = (z, w, col) => { g.fillStyle = col; g.fillRect(-RINK.hw, z - w / 2, RINK.hw * 2, w); };
  hline(0, .3, RED); for (let x = -12.6; x < 13; x += .8) { g.fillStyle = '#f4f8fb'; g.fillRect(x, -.05, .3, .1); }
  hline(RINK.blue + .15, .3, BLUE); hline(-RINK.blue - .15, .3, BLUE);
  hline(RINK.goal, .06, RED); hline(-RINK.goal, .06, RED);
  g.lineWidth = .055;
  const circle = (x, z, r, col) => { g.strokeStyle = col; g.beginPath(); g.arc(x, z, r, 0, 7); g.stroke(); };
  const dot = (x, z, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); };
  circle(0, 0, 4.57, BLUE); dot(0, 0, .16, BLUE);
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const x = sx * 6.7, z = sz * 21; dot(x, sz * 6.1, .3, RED); dot(x, z, .3, RED); circle(x, z, 4.57, RED);
      g.fillStyle = RED;
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) { g.fillRect(x + dx * .35 - (dx < 0 ? .9 : 0), z + dz * .3 - .025, .9, .05); g.fillRect(x + dx * .35 - .025, z + dz * .3 - (dz < 0 ? 1.1 : 0), .05, 1.1); }
      for (const dz of [-.85, .85]) for (const dx of [-1, 1]) g.fillRect(x + dx * 4.85 - .3, z + dz - .025, .6, .05);
    }
    // territoire du gardien
    g.fillStyle = 'rgba(96,170,220,.55)'; g.strokeStyle = RED; g.beginPath();
    const a = Math.acos(1.22 / 1.83); g.moveTo(-1.22, sz * RINK.goal);
    g.arc(0, sz * RINK.goal, 1.83, sz > 0 ? Math.PI + a : Math.PI - a, sz > 0 ? -a : a, sz < 0); g.lineTo(1.22, sz * RINK.goal); g.fill(); g.stroke();
  }
  // logo central
  g.save(); g.scale(3, 3); drawLogo(g); g.restore();
  g.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const x = (Math.random() - .5) * 26, z = (Math.random() - .5) * 61, a = Math.random() * 7, l = .4 + Math.random() * 2.4;
    g.strokeStyle = `rgba(${Math.random() < .55 ? '255,255,255' : '120,150,175'},${.12 + Math.random() * .2})`; g.lineWidth = .008 + Math.random() * .016;
    g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + Math.random() * .4, z + Math.sin(a) * l / 2, x + Math.cos(a) * l, z + Math.sin(a) * l); g.stroke();
  }
  // occlusion et neige accumulée au pied des bandes
  const path = new Path2D(); outline().forEach((p, i) => i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)); path.closePath(); g.lineJoin = 'round';
  for (const w of [2.6, 1.9, 1.3, .8, .4]) { g.strokeStyle = 'rgba(38,62,88,.085)'; g.lineWidth = w; g.stroke(path); } g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = .09; g.stroke(path);
  for (const s of [-1, 1]) { const q = g.createRadialGradient(0, s * (RINK.goal + .5), .2, 0, s * (RINK.goal + .5), 1.7); q.addColorStop(0, 'rgba(30,55,80,.34)'); q.addColorStop(1, 'rgba(30,55,80,0)'); g.fillStyle = q; g.fillRect(-2, s * RINK.goal - 1.6, 4, 3.8); }
  return tex(c, 8);
}

/** Détail fin de la glace, répété : rayures de lames en relief, givre. rg = pente, b = quantité de neige. */
function iceDetail() {
  const N = 1024, [c, g] = canvas(N, N); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  for (let i = 0; i < 190; i++) { const x = Math.random() * N, y = Math.random() * N, a = Math.random() * 7, l = 80 + Math.random() * 420, b = (Math.random() - .5) * 160, v = 50 + Math.random() * 190 | 0; g.strokeStyle = `rgba(${v},${v},${v},.8)`; g.lineWidth = .7 + Math.random() * 1.8; const ex = Math.cos(a) * l, ey = Math.sin(a) * l; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + ex / 2 - ey / l * b, y + oy + ey / 2 + ex / l * b, x + ox + ex, y + oy + ey); g.stroke(); } }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .13})`; g.fillRect(Math.random() * N, Math.random() * N, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  const d = g.getImageData(0, 0, N, N).data, h = (x, y) => d[(y * N + x) * 4] / 255; h.raw = true; return relief(N, h, .9);
}
function iceMaterial() {
  const m = new THREE.MeshLambertMaterial({ map: iceTexture(), color: new THREE.Color(1.42, 1.42, 1.42), transparent: true }); m.userData.u = { uDet: { value: iceDetail() } };
  return patch(m, 'glace', {
    vp: 'varying vec2 vIce;', vs: { '#include <begin_vertex>': 'vIce = position.xz;' },
    fp: 'varying vec2 vIce; uniform sampler2D uDet; uniform vec4 uSpot[2]; uniform vec4 uLamp; uniform float uRef, uDim, uTr; uniform sampler2D uTrail; vec3 dA;',
    fs: {
      '#include <map_fragment>': `float near0 = 1. / (1. + .035 * dot(vViewPosition, vViewPosition)); vec3 d1 = texture2D(uDet, vIce * .36).rgb, d2 = uRef > 0. ? texture2D(uDet, vIce.yx * .113 + .37).rgb : vec3(.5, .5, .1); dA = vec3((d1.xy - .5) * near0 + (d2.xy - .5) * .35, d1.b * (.35 + .65 * near0) + d2.b * .5);
        float tr = uTr > 0. ? texture2D(uTrail, vIce / vec2(25.9, 60.96) + .5).r * (.12 + .88 * near0) : 0.; dA.z += tr;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.25, 1.32, 1.4), clamp(dA.z * .3, 0., .45)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.3, 1.36, 1.42), min(1., tr * 1.15) * .8);`,
      // reflet des projecteurs : rayon réfléchi jusqu'au plan du plafond, puis distance à la lampe la plus proche
      '#include <emissivemap_fragment>': `vec3 wn = normalize(vec3(dA.x * .3, 1., dA.y * .3)), toP = vec3(vIce.x, 0., vIce.y) - cameraPosition, rd = reflect(normalize(toP), wn); float cz = clamp(-normalize(toP).y, 0., 1.), fz = pow(1. - cz, 3.);
        vec2 hit = vIce + rd.xz / max(rd.y, .03) * 11.5; float gx = min(abs(abs(hit.x) - 4.6), abs(abs(hit.x) - 11.)), gz = abs(fract(hit.y / 7. + .5) - .5) * 7., sp = 1. + 2.5 * fz;
        float li = uRef <= 0. ? .05 : exp(-(gx * gx * .55 + gz * gz * 1.1) / sp) / sp * step(abs(hit.y), 39.) + .05; totalEmissiveRadiance += vec3(1., .97, .9) * li * uDim * (.1 + 1.7 * fz) * (1. - .5 * clamp(dA.z, 0., 1.));
        diffuseColor.a = 1. - uRef * (.07 + .48 * fz) * (1. - .5 * clamp(dA.z, 0., 1.));
        for (int i = 0; i < 2; i++) { float q = distance(vIce, uSpot[i].xy) / 3.4; totalEmissiveRadiance += (i == 0 ? vec3(1., .16, .2) : vec3(.25, .5, 1.)) * uSpot[i].w * smoothstep(1., .55, q) * .5; }
        totalEmissiveRadiance += diffuseColor.rgb * vec3(.15, .165, .18) * uDim; vec2 l = vIce - uLamp.xy; totalEmissiveRadiance += vec3(1., .04, .07) * uLamp.w / (1. + dot(l, l) * .05);`
    }
  });
}

function wall(pts, y0, y1, uRep) {
  const p = [], uv = [], idx = []; let L = 0; const n = pts.length;
  for (let i = 0; i <= n; i++) {
    const a = pts[i % n]; if (i) L += a.distanceTo(pts[i - 1]);
    p.push(a.x, y0, a.y, a.x, y1, a.y); uv.push(L / uRep, 0, L / uRep, 1);
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function boardsTexture() {
  const W = 4096, H = 512, [c, g] = canvas(W, H); g.fillStyle = grad(g, 0, 0, 0, H, [0, '#ffffff'], [.08, '#f5f8fa'], [.7, '#e4eaee'], [1, '#c8d2d9']); g.fillRect(0, 0, W, H);
  const ads = [['CARCAJOUS', '#d21634', '#8f0a20', '#fff'], ['Poutine du Rang 4', '#ffffff', '#e9dfd2', '#3a2414'], ['GLACE VIVE', '#1b3358', '#0a1628', '#fff'], ['Aiguisage Tremblay', '#ffdc45', '#eeb70c', '#111'], ['Boréal Radio', '#1560c4', '#07377c', '#fff'], ['Garage du Nord', '#ffffff', '#e3e7ea', RED], ['Café La Mise au jeu', '#26735f', '#124034', '#fff'], ['BRUYANTS', '#2b2c30', '#0c0d0f', '#f5b51b']];
  ads.forEach(([s, a, b, fg], i) => {
    const x = i * 512; g.fillStyle = grad(g, x, 50, x + 120, 390, [0, a], [1, b]); g.beginPath(); g.roundRect(x + 16, 50, 480, 340, 10); g.fill(); g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 3; g.stroke();
    g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(x + 330, 50); g.lineTo(x + 430, 50); g.lineTo(x + 300, 390); g.lineTo(x + 200, 390); g.fill(); g.restore();
    g.fillStyle = fg; g.font = font(s.length > 12 ? 104 : 128); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x + 256, 228, 440);
  });
  g.fillStyle = grad(g, 0, 412, 0, H, [0, '#ffd83d'], [.2, '#f4c512'], [1, '#a87f05']); g.fillRect(0, 412, W, 100); g.fillStyle = 'rgba(90,60,0,.35)'; g.fillRect(0, 410, W, 3);
  // joints de panneaux et vis
  for (let x = 0; x < W; x += 512) { g.fillStyle = 'rgba(20,30,40,.5)'; g.fillRect(x, 0, 3, H); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x + 3, 0, 2, H); for (const y of [20, 400, 440]) for (const o of [-22, 24]) { const X = (x + o + W) % W; g.fillStyle = '#8d979e'; g.beginPath(); g.arc(X, y, 5, 0, 7); g.fill(); g.strokeStyle = '#4b555c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X - 3, y - 2); g.lineTo(X + 3, y + 2); g.stroke(); } }
  // marques de rondelles et éraflures
  for (let i = 0; i < 420; i++) { const x = Math.random() * W, y = 60 + Math.random() ** .6 * 400, l = 8 + Math.random() * 60; g.strokeStyle = `rgba(18,20,26,${.05 + Math.random() * .2})`; g.lineWidth = 1 + Math.random() * 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (Math.random() - .5) * 18); g.stroke(); }
  // occlusion sous la tablette et au ras de la glace
  g.fillStyle = grad(g, 0, 0, 0, H, [0, 'rgba(10,20,32,.42)'], [.07, 'rgba(10,20,32,0)'], [.78, 'rgba(10,20,32,0)'], [1, 'rgba(10,20,32,.5)']); g.fillRect(0, 0, W, H);
  const t = tex(c, 16); t.wrapS = THREE.RepeatWrapping; return t;
}
/** Baie vitrée : reflets obliques, traces et joint. */
const glassTexture = () => paint(512, 512, (g, w, h) => {
  g.fillStyle = 'rgba(190,222,236,.055)'; g.fillRect(0, 0, w, h);
  for (const [x, l, a] of [[60, 90, .1], [190, 26, .13], [400, 60, .06]]) for (const o of [-w, 0, w]) { g.fillStyle = grad(g, 0, 0, 0, h, [0, `rgba(235,247,255,${a * 1.5})`], [1, `rgba(235,247,255,${a * .25})`]); g.beginPath(); g.moveTo(x + o + 150, 0); g.lineTo(x + o + 150 + l, 0); g.lineTo(x + o + l - 30, h); g.lineTo(x + o - 30, h); g.fill(); }
  for (let i = 0; i < 46; i++) { const x = Math.random() * w, y = h * (.45 + Math.random() * .5); g.strokeStyle = `rgba(240,248,255,${Math.random() * .14})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 20, x + (Math.random() - .5) * 90, y + (Math.random() - .5) * 60); g.stroke(); }
  g.fillStyle = grad(g, 0, h * .84, 0, h, [0, 'rgba(235,245,252,0)'], [1, 'rgba(235,245,252,.17)']); g.fillRect(0, h * .84, w, h); g.fillStyle = 'rgba(225,245,250,.6)'; g.fillRect(0, 0, w, 5);
}, { wrap: true });
/** Maille du filet, en losanges torsadés. */
const netTexture = () => paint(256, 256, (g, w) => { g.clearRect(0, 0, w, w); for (const [c, l, o] of [['rgba(60,80,100,.75)', 9, 2], ['#f6f9fb', 6.5, 0]]) { g.strokeStyle = c; g.lineWidth = l; for (let i = -4; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64 + o, o); g.lineTo(i * 64 + w + o, w + o); g.moveTo(i * 64 + o, o); g.lineTo(i * 64 - w + o, w + o); g.stroke(); } } }, { wrap: true, aniso: 16 });
function netGeo() {
  const p = [], uv = [], idx = [], col = [], { hw, h, d } = NET, q = (a, b, c2, d2, nu, nv, sag) => {
    const base = p.length / 3, L = new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b)), T = new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...d2));
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, s = Math.sin(u * Math.PI) * Math.sin(v * Math.PI), e = .55 + .45 * Math.min(1, 5 * Math.min(u, 1 - u, 1 - v)); for (let k = 0; k < 3; k++) p.push((a[k] * (1 - u) + b[k] * u) * (1 - v) + (d2[k] * (1 - u) + c2[k] * u) * v + sag[k] * s * (1 + .25 * Math.sin(u * 19))); uv.push(u * L / .2, v * T / .2); col.push(e, e, e); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const o = base + i * (nv + 1) + j; idx.push(o, o + nv + 1, o + 1, o + 1, o + nv + 1, o + nv + 2); }
  };
  q([-hw, h, .5], [hw, h, .5], [hw, 0, d], [-hw, 0, d], 18, 8, [0, 0, .07]); q([-hw, h, 0], [hw, h, 0], [hw, h, .5], [-hw, h, .5], 14, 3, [0, -.05, 0]);
  for (const s of [-1, 1]) q([s * hw, h, 0], [s * hw, h, .5], [s * hw, 0, d], [s * hw, 0, 0], 6, 6, [s * .02, 0, 0]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function envMap(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color('#20262e');
  const m = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  for (let i = -3; i <= 3; i++) for (const x of [-7, 0, 7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, .2, 1.4), m('#fff6e8', 14)); b.position.set(x, 9, i * 4); s.add(b); }
  const f = new THREE.Mesh(new THREE.BoxGeometry(60, .1, 60), m('#cfe0ea', .75)); f.position.y = -5; s.add(f);
  for (const [y, h, c, k] of [[-3.6, 1.6, '#eef3f6', .8], [-1.2, 3, '#4a3038', .5], [1.2, .35, '#5aa8ff', 2.2]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(19, 19, h, 32, 1, true), m(c, k)); w.material.side = THREE.BackSide; w.position.y = y; s.add(w); }
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, .04); pm.dispose(); return rt.texture;
}

/** Filet qui se gonfle à l'impact puis oscille. uHit : point (repère du but) et force ; uHt : temps écoulé. */
function netMat(map) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }); m.userData.u = { uHit: { value: new THREE.Vector4() }, uHt: { value: 9 } };
  return patch(m, 'filet', { vp: 'uniform vec4 uHit; uniform float uHt;', vs: { '#include <begin_vertex>': 'if (uHt < 3.) { vec3 hd = position - uHit.xyz; float hq = dot(hd, hd), ring = exp(-hq * 5.) + .25 * exp(-hq * .7) * sin(6. * sqrt(hq) - uHt * 16.); transformed += normalize(position - vec3(0., .45, .1)) * uHit.w * ring * exp(-uHt * 2.6) * cos(uHt * 13.) * smoothstep(0., .05, uHt) * color.r; }' } });
}
export class Rink {
  constructor(renderer, scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.scene = scene; scene.environment = envMap(renderer); scene.environmentIntensity = .55;
    const add = (g, m, parent = this.group) => { const o = new THREE.Mesh(g, m); parent.add(o); return o; };
    const std = o => new THREE.MeshStandardMaterial(o);
    this.hemi = new THREE.HemisphereLight('#eef6ff', '#a9bfce', 1.15); scene.add(this.hemi); this.sun = new Sun(scene);
    scene.fog = new THREE.Fog('#1a2735', 16, 105); // voile de froid : sépare le premier plan du fond
    this.mirror = new THREE.Group(); this.mirror.scale.y = -1; this.group.add(this.mirror); this.mirrorLive = new THREE.Group(); this.mirror.add(this.mirrorLive);

    // glace
    const shape = new THREE.Shape(outline().map(p => new THREE.Vector2(p.x, -p.y)));
    const ig = new THREE.ShapeGeometry(shape); ig.rotateX(-Math.PI / 2);
    const uv = ig.attributes.uv, ps = ig.attributes.position;
    for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i) / (RINK.hw * 2) + .5, .5 - ps.getZ(i) / (RINK.hl * 2));
    this.ice = add(ig, iceMaterial()); this.ice.renderOrder = -1; this.ice.receiveShadow = true;
    // bandes
    const pts = outline(), out = outline(-.12);
    const bt = boardsTexture(), bg = wall(pts, 0, 1.07, 22); add(bg, std({ map: bt, roughness: .32, envMapIntensity: .9, side: THREE.DoubleSide })).receiveShadow = true; add(bg, mirrorMat(bt, '#ffffff', { side: THREE.DoubleSide }), this.mirror);
    add(wall(out, 0, 1.07, 22), std({ color: '#26303c', side: THREE.DoubleSide }));
    const cap = []; const ci = []; pts.forEach((p, i) => { cap.push(p.x, 1.07, p.y, out[i].x, 1.07, out[i].y); const a = i * 2, b = ((i + 1) % pts.length) * 2; ci.push(a, a + 1, b, b, a + 1, b + 1); });
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)); cg.setIndex(ci); cg.computeVertexNormals(); add(cg, std({ color: RED, roughness: .5, side: THREE.DoubleSide }));
    const glass = add(wall(outline(-.05), 1.07, RINK.glass, 2.4), new THREE.MeshBasicMaterial({ map: glassTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false })); glass.renderOrder = 5;
    const posts = [], gp = outline(-.05); let acc = 0;
    gp.forEach((p, i) => { const q = gp[(i + 1) % gp.length], l = p.distanceTo(q), n = Math.max(1, Math.round(l / 2.4)); acc += l; if (l < 1.4 && i % 3) return; for (let k = 0; k < n; k++) posts.push(p.clone().lerp(q, k / n)); });
    const pi = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, RINK.glass - 1.07, .035), std({ color: '#9fb0ba', metalness: .7, roughness: .35 }), posts.length), M = new THREE.Matrix4();
    posts.forEach((p, i) => pi.setMatrixAt(i, M.makeTranslation(p.x, (RINK.glass + 1.07) / 2, p.y))); this.group.add(pi);

    // buts
    const tubes = [], tube = (a, b, r, c, k) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 16, 4); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); A.add(B).multiplyScalar(.5); g.translate(A.x, A.y, A.z); tubes.push(tint(g, c, k)); };
    const w = NET.hw + NET.post, h = NET.h + NET.post, R0 = '#d5122d', WH = '#e9eef1', ao = (x, y) => .45 + .55 * Math.min(1, y / .22);
    tube([-w, 0, 0], [-w, h, 0], NET.post, R0, ao); tube([w, 0, 0], [w, h, 0], NET.post, R0, ao); tube([-w, h, 0], [w, h, 0], NET.post, R0);
    for (const x of [-w, w]) { const e = new THREE.SphereGeometry(NET.post * 1.02, 16, 10); e.translate(x, h, 0); tubes.push(tint(e, R0)); tube([x, .03, 0], [x, .03, .95], .022, WH); tube([x, h, 0], [x, h, .5], .02, WH); tube([x, h, .5], [x, .03, .95], .02, WH); }
    tube([-w, .03, .95], [w, .03, .95], .025, WH); tube([-w, h, .5], [w, h, .5], .02, WH);
    for (const x of [-.5, .5]) { const b = rbox(.72, .16, .05, .02, x * w, .09, .9); tubes.push(tint(b, '#f4f6f7', (x, y) => .6 + .4 * Math.min(1, y / .1))); }
    const cg2 = mergeGeometries(tubes), cm = std({ vertexColors: true, roughness: .22, metalness: .15, envMapIntensity: 1.3 }), ng = netGeo(), nt = netTexture(), mm = mirrorMat(null, '#ffffff', { vertexColors: true });
    this.goals = [1, -1].map(s => {
      const at = (o, parent) => { o.position.z = s * RINK.goal; if (s < 0) o.rotation.y = Math.PI; parent.add(o); return o; }, cage = at(new THREE.Mesh(cg2, cm), this.group), net = new THREE.Mesh(ng, netMat(nt)); cage.castShadow = cage.receiveShadow = true; cage.add(net); net.renderOrder = 1; const twin = at(new THREE.Mesh(cg2, mm), this.mirror);
      const lp = mergeGeometries([new THREE.SphereGeometry(.16, 20, 12), new THREE.CylinderGeometry(.18, .2, .1, 20).translate(0, -.15, 0)]), lamp = add(lp, new THREE.MeshBasicMaterial({ color: '#4a0b12' })); lamp.position.set(0, RINK.glass + .22, s * (RINK.hl + .1));
      return { lamp: lamp.material, cage, twin, hit: net.material.userData.u };
    });
    this.stands(std);
    this.board(std);
    // rondelle : tranche moletée, logo imprimé sur les deux faces
    const pg = new THREE.CylinderGeometry(PUCK.r, PUCK.r, PUCK.h, 44, 1), pu = pg.attributes.uv, side = 45 * 2; for (let i = 0; i < pu.count; i++) i < side ? pu.setXY(i, pu.getX(i), pu.getY(i) * .2) : pu.setXY(i, .5 + (pu.getX(i) - .5) * .78, .6 + (pu.getY(i) - .5) * .78); pg.clearGroups();
    const pt = paint(512, 512, (g, w, h) => { g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h); grain(g, 0, 0, w, h, 9000, .09); g.save(); g.translate(w / 2, h * .4); g.strokeStyle = '#2c2e33'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 186, 0, 7); g.stroke(); g.strokeStyle = '#050506'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 180, 0, 7); g.stroke(); g.globalAlpha = .85; g.scale(128, 128); drawLogo(g); g.restore(); g.fillStyle = '#121316'; g.fillRect(0, h * .8, w, h * .2); for (let i = -16; i < 80; i++) { g.lineWidth = 3; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(i * 8, h * .83); g.lineTo(i * 8 + 46, h * .97); g.moveTo(i * 8 + 46, h * .83); g.lineTo(i * 8, h * .97); g.stroke(); } g.fillStyle = '#34363b'; g.fillRect(0, h * .8, w, 5); g.fillRect(0, h - 6, w, 6); });
    this.puck = new THREE.Mesh(pg, std({ map: pt, roughness: .48 })); this.puck.castShadow = true; scene.add(this.puck); this.puck2 = new THREE.Mesh(pg, mirrorMat(pt)); this.mirrorLive.add(this.puck2);
    const [sc, sg] = canvas(64, 64), gr = sg.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(8,20,38,.5)'); gr.addColorStop(.35, 'rgba(8,20,38,.2)'); gr.addColorStop(.7, 'rgba(8,20,38,.05)'); gr.addColorStop(1, 'rgba(10,25,45,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
    this.shadowTex = tex(sc, 1);
  }

  /** Gradins : béton à arêtes occluses, deux étages, anneau lumineux, foule peinte qui fait face au joueur. */
  stands(std) {
    const g = this.group, p = [], uv = [], col = [], idx = [], people = [];
    const strip = (o0, y0, o1, y1, k0, k1, vt) => { const A = outline(-o0), B = outline(-o1), b = p.length / 3; let L = 0; for (let i = 0; i <= A.length; i++) { const a = A[i % A.length], c = B[i % A.length]; if (i) L += c.distanceTo(B[i - 1]); p.push(a.x, y0, a.y, c.x, y1, c.y); uv.push(L / 3, 0, L / 3, vt); col.push(k0, k0, k0 * 1.04, k1, k1, k1 * 1.04); if (i) { const k = b + i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } } };
    const tier = (n, o0, y0, dim) => { for (let s = 0; s < n; s++) { const y = y0 + s * .52, o = o0 + s * .95, k = dim * (1 - .045 * s); strip(o, s ? y - .52 : y - .9, o, y, .3 * k, .95 * k, .5); strip(o, y, o + .95, y, k, .3 * k, .9);
      const mid = outline(-(o + .5)); for (let i = 0; i < mid.length; i++) { const A = mid[i], B = mid[(i + 1) % mid.length], m = Math.max(1, Math.round(A.distanceTo(B) / .62)); for (let q = 0; q < m; q++) { const c = A.clone().lerp(B, (q + .5) / m), al = Math.abs(c.x) > Math.abs(c.y) * .42 ? c.y : c.x; if (((al + 400) % 11) < 1.1) continue; people.push([c.x, y, c.y, k]); } } } };
    tier(9, 1.6, .9, 1); tier(4, 11.4, 7.7, .62);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const concrete = paint(512, 256, (g, w, h) => { g.fillStyle = '#566473'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '10,16,24'},.05)`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 8 + Math.random() * 30, 0, 0, 7); g.fill(); } grain(g, 0, 0, w, h, 9000, .1); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 0, 3, h); g.fillStyle = '#e6c12e'; g.fillRect(0, h * .5 - 5, w, 5); }, { wrap: true });
    const cm = this.concrete = new THREE.MeshBasicMaterial({ map: concrete, color: '#9fb0c0', vertexColors: true, side: THREE.DoubleSide }); g.add(new THREE.Mesh(geo, cm)); cm.userData.c = cm.color.clone(); this.stand2 = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#1c232b', vertexColors: true, side: THREE.DoubleSide })); this.stand2.visible = false; this.mirror.add(this.stand2);
    // mur du fond, puis anneau DEL qui défile
    const back = paint(1024, 256, (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [0, '#0b1119'], [.6, '#1b2733'], [1, '#0a0f16']); g.fillRect(0, 0, w, h); for (const x of [170, 682]) { g.fillStyle = grad(g, 0, 80, 0, h, [0, '#ffdf9e'], [1, '#8f6a34']); g.fillRect(x, 110, 84, 146); g.fillStyle = '#1b2733'; g.fillRect(x + 40, 110, 4, 146); g.fillStyle = '#c4122f'; g.fillRect(x - 6, 78, 96, 26); g.fillStyle = '#fff'; g.font = font(22); g.textAlign = 'center'; g.fillText('SECTION ' + (x > 500 ? 12 : 11), x + 42, 98); } }, { wrap: true });
    g.add(new THREE.Mesh(wall(outline(-10.15), 5.06, 6.9, 14), new THREE.MeshBasicMaterial({ map: back, side: THREE.DoubleSide })));
    this.led = paint(4096, 64, (g, w, h) => { g.fillStyle = grad(g, 0, 0, w, 0, [0, '#a50d25'], [.25, '#12336b'], [.5, '#a50d25'], [.75, '#12336b'], [1, '#a50d25']); g.fillRect(0, 0, w, h); g.font = font(50); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#fff'; ['ALLEZ LES CARCAJOUS', 'GLACE VIVE', 'FAITES DU BRUIT !', 'GLACE VIVE'].forEach((s, i) => g.fillText(s, 512 + i * 1024, 34)); g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); }, { wrap: true });
    g.add(new THREE.Mesh(wall(outline(-10.1), 6.85, 7.6, 52), new THREE.MeshBasicMaterial({ map: this.led, color: new THREE.Color(1.5, 1.5, 1.5), side: THREE.DoubleSide, fog: false })));
    this.crowdOf(people); this.roof(std);
  }
  /** Atlas : 16 spectateurs (le dernier est un siège vide), assis en haut, debout bras levés en bas. */
  crowdOf(people) {
    const W = 128, H = 192, N = 16, skin = ['#edc3a4', '#d09a74', '#8f5d3f', '#f3d2ba', '#6d452e'], coat = [RED, RED, '#17336b', '#e9ecef', '#2c323c', '#7b1524', '#4c5a69', '#b9975f', '#21463c', '#d8dde2'], hair = ['#2a1c14', '#6b4526', '#c69a55', '#17181b', '#8d8f93'];
    const map = paint(W * N, H * 2, g => {
      for (let i = 0; i < N; i++) for (const up of [0, 1]) {
        g.save(); g.translate(i * W + W / 2, up * H + H); const pk = (a, k) => a[(i * k + (i >> 1)) % a.length], sk = pk(skin, 3), co = coat[i % coat.length], hr = pk(hair, 2), el = (x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
        g.fillStyle = grad(g, -40, 0, 40, 0, [0, '#1c2f52'], [.5, '#35548a'], [1, '#172745']); g.beginPath(); g.roundRect(-44, -108, 88, 100, 12); g.fill(); g.fillStyle = '#101b30'; g.fillRect(-44, -34, 88, 8);
        if (i < N - 1) {
          const dy = up ? -44 : 0, sh = (a, b) => grad(g, -38, 0, 38, 0, [0, b], [.4, a], [1, b]), dark = new THREE.Color(co).multiplyScalar(.45).getStyle();
          g.lineCap = 'round'; g.strokeStyle = '#1f2733'; g.lineWidth = 22; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 15, -38 + dy * .4); g.lineTo(s * (up ? 14 : 19), -6); g.stroke(); }
          g.fillStyle = sh(co, dark); g.beginPath(); g.moveTo(-20, -112 + dy); g.quadraticCurveTo(-38, -108 + dy, -37, -84 + dy); g.lineTo(-30, -32 + dy * .6); g.lineTo(30, -32 + dy * .6); g.lineTo(37, -84 + dy); g.quadraticCurveTo(38, -108 + dy, 20, -112 + dy); g.fill();
          g.strokeStyle = sh(co, dark); g.lineWidth = 17; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 30, -98 + dy); if (up) { g.quadraticCurveTo(s * 50, -112 + dy, s * (36 + i % 3 * 6), -138 + dy); } else g.quadraticCurveTo(s * 44, -66, s * 14, -50); g.stroke(); el(up ? s * (36 + i % 3 * 6) : s * 11, up ? -143 + dy * .98 : -48, 8, 8, sk); }
          if (co === RED) { g.fillStyle = '#fff'; g.fillRect(-32, -66 + dy, 64, 4); g.fillStyle = '#17336b'; g.fillRect(-32, -62 + dy, 64, 10); g.fillStyle = '#fff'; g.fillRect(-32, -52 + dy, 64, 4); } else if (i % 3 === 1) { g.fillStyle = '#c4122f'; g.fillRect(-14, -112 + dy, 28, 9); g.fillRect(4, -106 + dy, 9, 34); } else { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-1, -108 + dy, 2, 74); }
          el(0, -113 + dy, 9, 8, new THREE.Color(sk).multiplyScalar(.6).getStyle()); g.fillStyle = (() => { const r = g.createRadialGradient(-4, -134 + dy, 3, 0, -130 + dy, 21); r.addColorStop(0, sk); r.addColorStop(1, new THREE.Color(sk).multiplyScalar(.55).getStyle()); return r; })(); g.beginPath(); g.ellipse(0, -129 + dy, 14, 18, 0, 0, 7); g.fill();
          for (const s of [-1, 1]) el(s * 5, -130 + dy, 1.9, 1.9, '#1a1310'); el(0, -119 + dy, up ? 4.5 : 4, up ? 4 : 1.2, '#5c2320');
          if (i % 3 === 0) { el(0, -142 + dy, 15.5, 10, i % 2 ? '#17336b' : RED); g.fillStyle = '#f2f4f5'; g.fillRect(-15, -141 + dy, 30, 5); el(0, -153 + dy, 5, 5, '#f2f4f5'); } else { g.fillStyle = hr; g.beginPath(); g.ellipse(0, -138 + dy, 15.5, 12, 0, Math.PI, 0); g.fill(); if (i % 4 === 1) for (const s of [-1, 1]) el(s * 14, -127 + dy, 4, 15, hr); }
          g.fillStyle = grad(g, 0, -60, 0, 0, [0, 'rgba(4,8,16,0)'], [1, 'rgba(4,8,16,.6)']); g.globalCompositeOperation = 'source-atop'; g.fillRect(-64, -60, 128, 60);
        }
        g.restore();
      }
    }, { aniso: 4 });
    const ge = new THREE.PlaneGeometry(.78, 1.17); ge.translate(0, .55, 0); const cell = new Float32Array(people.length * 2), m = this.crowd = new THREE.InstancedMesh(ge, new THREE.MeshBasicMaterial({ map, alphaTest: .35, alphaToCoverage: true, side: THREE.DoubleSide }), people.length), M = new THREE.Matrix4(), C = new THREE.Color();
    people.forEach((q, i) => { cell[i * 2] = Math.random() < .14 ? N - 1 : Math.floor(Math.random() * (N - 1)); cell[i * 2 + 1] = Math.random(); m.setMatrixAt(i, M.makeTranslation(q[0], q[1], q[2])); m.setColorAt(i, C.setScalar(q[3] * (.62 + .2 * Math.random()))); }); ge.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2)); m.frustumCulled = false; this.group.add(m);
    patch(m.material, 'foule', { vp: 'attribute vec2 aCell; uniform vec3 uEye; uniform vec2 uC; float cheer; varying vec3 vFl;', vs: {
      '#include <uv_vertex>': 'cheer = aCell.x < 14.5 ? step(aCell.y * .75 + .22, uC.y) : 0.; vMapUv = vec2((aCell.x + uv.x) / 16., (1. - cheer + uv.y) * .5); vFl = vec3(uv, smoothstep(.45, .9, uC.y) * step(.9972, fract(sin(floor(uC.x * 8.) * 1.7 + aCell.y * 911.) * 43758.5)));',
      '#include <begin_vertex>': 'vec2 fd = normalize(uEye.xz - instanceMatrix[3].xz); transformed = vec3(position.x * fd.y, position.y + (aCell.x < 14.5 ? .012 + .16 * uC.y * cheer : 0.) * abs(sin(uC.x * (1.6 + 5. * uC.y) + aCell.y * 40.)), -position.x * fd.x);' }, fp: 'varying vec3 vFl;', fs: { '#include <color_fragment>': 'diffuseColor.rgb += vFl.z * 5. * smoothstep(.22, .0, distance(vFl.xy, vec2(.5, .6)));' } }); // appareils photo
    const mc = m.material.clone(); mc.onBeforeCompile = m.material.onBeforeCompile; mc.customProgramCacheKey = m.material.customProgramCacheKey; mc.color.setScalar(.2); this.crowd2 = new THREE.InstancedMesh(ge, mc, people.length); this.crowd2.instanceMatrix = m.instanceMatrix; this.crowd2.instanceColor = m.instanceColor; this.crowd2.frustumCulled = false; this.crowd2.visible = false; this.mirror.add(this.crowd2); // reflet dans la glace (ultra)
  }
  roof(std) {
    const g = this.group, M = new THREE.Matrix4(); let k = 0;
    const shell = new THREE.BoxGeometry(60, 54, 96, 1, 6, 1), sp = shell.attributes.position; tint(shell, '#223040', (x, y) => .35 + .65 * Math.max(0, 1 - Math.abs(y + 27 - 36) / 18)); const roof = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })); roof.position.y = 13.6 - 27; g.add(roof);
    // fermes métalliques ajourées
    const lat = paint(512, 128, (g, w, h) => { g.lineCap = 'round'; for (const [c, o] of [['#1e2a36', 3], ['#7f93a5', 0]]) { g.strokeStyle = c; g.lineWidth = 12; g.beginPath(); g.moveTo(-9, 12 + o); g.lineTo(w + 9, 12 + o); g.moveTo(-9, h - 12 + o); g.lineTo(w + 9, h - 12 + o); g.stroke(); g.lineWidth = 7; for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x - 64, h - 12 + o); g.lineTo(x, 12 + o); g.lineTo(x + 64, h - 12 + o); g.stroke(); } } }, { wrap: true });
    const bg = new THREE.PlaneGeometry(58, 1.25), bu = bg.attributes.uv; for (let i = 0; i < bu.count; i++) bu.setX(i, bu.getX(i) * 11); const beam = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ map: lat, color: '#a9b8c6', alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide }), 14); for (let i = 0; i < 11; i++) beam.setMatrixAt(k++, M.makeTranslation(0, 12.5, -35 + i * 7)); for (const x of [-11, 0, 11]) beam.setMatrixAt(k++, new THREE.Matrix4().makeRotationY(Math.PI / 2).scale(new THREE.Vector3(1.4, 1, 1)).setPosition(x, 12.7, 0)); g.add(beam);
    // projecteurs : boîtier, lentille, halo
    const spots = []; for (let i = 0; i < 11; i++) for (const x of [-11, -4.6, 4.6, 11]) spots.push([x, 11.5, -35 + i * 7]); const house = new THREE.InstancedMesh(rbox(1.75, .26, .75, .05, 0, .16, 0), std({ color: '#2a333d', roughness: .5, metalness: .5 }), 44), lens = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, .06, .6), this.lens = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.9, 2.7), fog: false }), 44);
    const hal = paint(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,248,232,.55)'); r.addColorStop(.25, 'rgba(255,244,220,.16)'); r.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.6, 2.6), patch(new THREE.MeshBasicMaterial({ map: hal, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 'halo', { vs: { '#include <project_vertex>': 'mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.); mvPosition.xy += position.xy; mvPosition.z += .6; gl_Position = projectionMatrix * mvPosition;' } }), 44);
    spots.forEach((s, i) => { M.makeTranslation(...s); house.setMatrixAt(i, M); lens.setMatrixAt(i, M); halo.setMatrixAt(i, M); }); this.halo = halo; halo.renderOrder = 4; halo.frustumCulled = false; g.add(house, lens, halo);
    // bannières en tissu : un seul maillage, atlas de trois
    const bt = [['#c4122f', '#8a0c20', '#fff', 'CHAMPIONS 1998'], ['#1a3460', '#0c1a32', '#fff', 'COUPE DU NORD'], ['#ffffff', '#d3d9de', RED, 'CARCAJOUS 9']], bm = paint(768, 512, (x, w, h) => bt.forEach((d, i) => { x.save(); x.translate(i * 256, 0); x.fillStyle = grad(x, 0, 0, 0, h, [0, d[0]], [1, d[1]]); x.fillRect(0, 0, 256, h); x.strokeStyle = '#e0b84a'; x.lineWidth = 9; x.strokeRect(12, 12, 232, h - 24); x.save(); x.translate(128, 130); x.scale(78, 78); drawLogo(x); x.restore(); x.fillStyle = d[2]; x.textAlign = 'center'; x.font = font(60); d[3].split(' ').forEach((q, j) => x.fillText(q, 128, 290 + j * 68, 216)); for (let f = 0; f < 6; f++) { const a = 20 + f * 42; x.fillStyle = grad(x, a, 0, a + 36, 0, [0, 'rgba(0,0,0,0)'], [.5, `rgba(0,0,0,${.1 + f % 2 * .07})`], [.7, 'rgba(255,255,255,.09)'], [1, 'rgba(0,0,0,0)']); x.fillRect(a, 0, 36, h); } x.restore(); }));
    const flags = []; for (let i = 0; i < 6; i++) { const b = new THREE.PlaneGeometry(1.7, 3.4, 10, 1), q = b.attributes.position, u = b.attributes.uv; for (let j = 0; j < q.count; j++) { q.setZ(j, .05 * Math.sin(q.getX(j) * 9 + i)); u.setX(j, (u.getX(j) + i % 3) / 3); } b.translate((i % 2 ? 1 : -1) * 8, 9.9, -18 + Math.floor(i / 2) * 18); flags.push(b); } g.add(new THREE.Mesh(mergeGeometries(flags), new THREE.MeshBasicMaterial({ map: bm, color: '#c9d2da', side: THREE.DoubleSide })));
  }

  board(std) {
    const [c, g] = canvas(1024, 512); this.bc = c; this.bg = g; this.bt = tex(c, 4); this.jumbo = new THREE.Group(); this.jumbo.position.set(0, 8.3, 0); this.group.add(this.jumbo);
    const fr = []; for (const y of [-1.42, 1.42]) fr.push(tint(rbox(5.75, .34, 5.75, .08, 0, y, 0), '#39444f')); for (const x of [-1, 1]) for (const z of [-1, 1]) fr.push(tint(rbox(.36, 3, .36, .08, x * 2.68, 0, z * 2.68), '#39444f')); fr.push(tint(rbox(5.2, 2.7, 5.2, .05), '#0c1016'), tint(rbox(4.2, .5, 4.2, .1, 0, -1.8, 0), '#1c242d'), tint(new THREE.CylinderGeometry(.06, .06, 4, 8).translate(-1.8, 3.4, 0), '#77838e'), tint(new THREE.CylinderGeometry(.06, .06, 4, 8).translate(1.8, 3.4, 0), '#77838e')); this.jumbo.add(new THREE.Mesh(mergeGeometries(fr), std({ vertexColors: true, roughness: .4, metalness: .55 })));
    const m = new THREE.MeshBasicMaterial({ map: this.bt, color: new THREE.Color(1.25, 1.25, 1.25), fog: false });
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), m); p.rotation.y = i * Math.PI / 2; p.position.set(Math.sin(i * Math.PI / 2) * 2.72, 0, Math.cos(i * Math.PI / 2) * 2.72); this.jumbo.add(p); }
    // deux écrans de bout de patinoire, face au joueur
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), m); p.position.set(0, 7.6, s * 38); if (s > 0) p.rotation.y = Math.PI; this.group.add(p); }
  }
  score(home, away, clock, period, line) {
    const key = [home, away, clock, period, line].join('|'); if (key === this.key) return; this.key = key;
    const g = this.bg; g.fillStyle = '#080c12'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = grad(g, 0, 0, 0, 380, [0, '#e0203e'], [1, '#7d0a1c']); g.fillRect(0, 0, 340, 380); g.fillStyle = grad(g, 0, 0, 0, 380, [0, '#3a3c42'], [1, '#0b0c0e']); g.fillRect(684, 0, 340, 380);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; const f = (s, w = 800) => g.font = `${w} ${s}px "Barlow Condensed", Impact, sans-serif`;
    f(54); g.fillText('CARCAJOUS', 170, 52, 320); g.fillStyle = '#f5b51b'; g.fillText('BRUYANTS', 854, 52, 320); g.fillStyle = '#fff'; f(260); g.fillText(home, 170, 228); g.fillText(away, 854, 228);
    f(128); g.fillText(clock, 512, 150, 330); f(58, 600); g.fillStyle = '#ffd21f'; g.fillText(period, 512, 268, 320);
    g.fillStyle = '#fff'; f(62, 600); g.fillText(line || '', 512, 448, 980); g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < 512; y += 4) g.fillRect(0, y, 1024, 1); this.bt.needsUpdate = true;
  }
  /** eye : position des yeux ; focus : centre de la zone ombrée ; celebrate : but de l'équipe du joueur. */
  /** Rondelle dans le filet : point d'impact gardé dans le repère du but. */
  netHit(p, k) { const i = p.z > 0 ? 0 : 1, g = this.goals[i], a = Math.min(.34, .05 + k * .03), h = g.hit; if (h.uHt.value < .5 && h.uHit.value.w >= a) return; const s = i ? -1 : 1, w = g.cage.scale; h.uHit.value.set(p.x * s / w.x, p.y / w.y, (p.z - s * RINK.goal) * s / w.z, a); h.uHt.value = 0; }
  /** show : présentation ou but, l'aréna s'assombrit pour les projecteurs. */
  update(t, excite, lamp, eye, focus, intro = false) {
    const dt = Math.min(.1, Math.max(0, t - (this.pt ?? t))); this.pt = t; for (const g of this.goals) g.hit.uHt.value += dt; const want = this.level > 1 && (intro || (lamp === -1 && excite > .55 && !this.calm)) ? .4 : 1, dm = U.uDim.value += (want - U.uDim.value) * (1 - Math.exp(-dt * (want < 1 ? 6 : 2)));
    if (this.dm !== dm) { this.dm = dm; this.hemi.intensity = 1.15 * dm; this.sun.light.intensity = 2.5 * dm; this.scene.environmentIntensity = .55 * (.3 + .7 * dm); this.crowd.material.color.setScalar(.25 + .75 * dm); this.concrete.color.copy(this.concrete.userData.c).multiplyScalar(.2 + .8 * dm); this.lens.color.setRGB(3, 2.9, 2.7).multiplyScalar(dm * dm); this.halo.material.color.setScalar(dm * dm); }
    U.uC.value.set(t, excite); U.uEye.value.copy(eye); this.led.offset.x = t * .012; this.sun.follow(focus.x, focus.z); this.puck2.position.copy(this.puck.position); this.puck2.quaternion.copy(this.puck.quaternion);
    const on = lamp && Math.sin(t * 14) > -.3, show = Math.max(THREE.MathUtils.smoothstep(excite, .6, .95), intro ? 1 : 0), [a, b] = U.uSpot.value; U.uLamp.value.set(0, lamp * RINK.goal || 0, 0, on ? .5 : 0); a.set(Math.sin(t * 1.3) * 8, Math.cos(t * .9) * 18, 0, show); b.set(Math.sin(t * 1.1 + 2) * 8, Math.cos(t * 1.2 + 1) * 18, 0, show);
    this.hemi.color.setRGB(.855 + (on ? .25 : 0), .92 - (on ? .2 : 0), 1 - (on ? .22 : 0));
    for (const g of this.goals) for (const o of [g.cage, g.twin]) o.scale.set(NET.k, NET.k, 1);
    this.goals.forEach((g, i) => g.lamp.color.set((lamp === (i ? -1 : 1)) && on ? '#ff1c36' : '#4a0b12'));
  }
  quality(level, xr) { this.level = level; this.crowd2.visible = this.stand2.visible = level > 3; const s = this.sun.light.shadow; s.intensity = level > 1 ? .72 : 0; s.autoUpdate = level > 1; this.sun.size((xr ? 1024 : 2048) * (level > 3 ? 2 : 1), xr ? (level > 3 ? 11 : 7.5) : 12); this.mirrorLive.visible = level > 2; this.mirror.visible = level > 1; U.uRef.value = level > 1 ? 1 : 0; this.halo.visible = level > 1; }
}
