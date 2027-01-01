// Joueurs procéduraux : squelette par cinématique inverse, rendu par instances (un appel par type de pièce).
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { drawLogo } from './logo.js';
import { bendAt, BLADE } from './physics.js';
const K = 1.07; // patineurs : 1,88 m debout, plus les patins

export const MAX = 12;
const pool = Array.from({ length: 96 }, () => new THREE.Vector3()); let pi = 0;
const v = (x = 0, y = 0, z = 0) => pool[pi++ % 96].set(x, y, z);
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const lathe = (pts, seg = 14, sx = 1, sz = 1) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); g.scale(sx, 1, sz); return g; };
const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / w, b = p.getY(i) / h, c = p.getZ(i) / d, e = [a, b, c].filter(q => Math.abs(q) > .4).length; const k = e === 3 ? .8 : e === 2 ? .92 : 1; p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * (e > 1 ? .97 : 1) + y, p.getZ(i) * k + z); } g.computeVertexNormals(); return g; };

/** Pièces : [géométrie unitaire le long de Y (0→1) ou objet rigide, nombre par joueur, matériau] */
function parts() {
  const std = (o = {}) => new THREE.MeshStandardMaterial({ roughness: .75, ...o });
  const cloth = () => std({ roughness: .9 }), hard = () => std({ roughness: .25 }), dark = c => std({ color: c, roughness: .7 });
  const limb = (a, b, c) => lathe([[0, -.24], [a * .62, -.19], [a * .95, -.06], [a, .08], [b, .5], [c, .95], [c * .7, 1.02], [0, 1.04]], 14);
  const cage = []; for (let i = -3; i <= 3; i++) { const g = new THREE.TorusGeometry(.125, .004, 4, 12, Math.PI); g.rotateX(-Math.PI / 2); g.translate(0, -.075 + i * .024, -.03); cage.push(g); } for (let i = -2; i <= 2; i++) { const g = new THREE.CylinderGeometry(.004, .004, .16, 4), a = i * .42; g.translate(Math.sin(a) * .125, -.075, -.03 - Math.cos(a) * .125); cage.push(g); }
  const helmet = new THREE.SphereGeometry(.145, 20, 12, 0, 7, 0, 1.75); helmet.scale(.92, 1.0, 1.12);
  const mask = new THREE.SphereGeometry(.155, 20, 14); mask.scale(.92, 1.12, 1.08);
  const skate = mergeGeometries([box(.095, .13, .27, 0, .115, .0), box(.085, .15, .12, 0, .2, .07), box(.03, .04, .25, 0, .035, 0)]);
  const pad = mergeGeometries([box(.28, .84, .12, 0, .42, -.09), box(.3, .22, .16, 0, .36, -.1), box(.06, .84, .15, -.13, .42, -.02), box(.06, .84, .15, .13, .42, -.02), box(.24, .1, .22, 0, .05, -.1)]);
  const palm = new THREE.SphereGeometry(.15, 18, 10, 0, 7, 0, 1.6); palm.rotateX(Math.PI / 2); palm.scale(1, 1.1, .5); const rim = new THREE.TorusGeometry(.148, .02, 8, 24); rim.scale(1, 1.1, 1.3); const lace = [-1, 0, 1].map(i => { const g = new THREE.CylinderGeometry(.005, .005, .13, 5); g.rotateZ(i * .5); g.translate(.075 + i * .02, .1 - Math.abs(i) * .02, -.01); return g; });
  const cuff = new THREE.CylinderGeometry(.075, .092, .17, 12); cuff.scale(1.15, 1, .75); cuff.translate(-.03, -.2, .03); const trapper = mergeGeometries([palm, rim, cuff, ...lace]);
  return {
    torso: [lathe([[0, 0], [.2, 0], [.215, .12], [.225, .45], [.26, .78], [.2, .94], [.09, 1.02], [0, 1.02]], 18, 1, .68), 1, cloth()],
    hem: [lathe([[.206, .05], [.222, .06], [.229, .17], [.215, .18]], 18, 1.01, .7), 1, cloth()],
    yoke: [lathe([[.262, .74], [.268, .79], [.206, .955], [.1, 1.03]], 18, 1, .7), 1, cloth()],
    stripe2: [lathe([[.2, .385], [.229, .39], [.258, .71], [.22, .715]], 18, 1.01, .69), 1, cloth()], stripe: [lathe([[.2, .435], [.236, .44], [.257, .66], [.22, .665]], 18, 1.015, .7), 1, cloth()],
    crest: [(() => { const g = new THREE.PlaneGeometry(.31, .31, 8, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -1.6 * p.getX(i) ** 2); return g; })(), 1, (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.scale(112, 112); drawLogo(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshLambertMaterial({ map: t, alphaTest: .4 }); })()],
    pants: [lathe([[0, 0], [.13, 0], [.19, .2], [.215, .55], [.2, 1], [0, 1]], 16, 1, .78), 1, dark('#10151d')],
    upper: [limb(.095, .088, .075), 2, cloth()], fore: [limb(.075, .075, .062), 2, cloth()], band: [lathe([[.079, .42], [.081, .44], [.079, .66], [.076, .68]], 12), 2, cloth()],
    glove: [mergeGeometries([box(.11, .1, .13), box(.12, .1, .06, 0, 0, .085)]), 2, dark('#14181f')],
    thigh: [limb(.13, .115, .09), 2, dark('#10151d')], shin: [limb(.088, .085, .06), 2, cloth()], sock: [lathe([[.09, .4], [.091, .42], [.086, .64], [.082, .66]], 12), 2, cloth()],
    skate: [skate, 2, std({ color: '#0c0d10', roughness: .4 })], steel: [box(.006, .03, .29, 0, .012, 0), 2, std({ color: '#dfe7ec', metalness: .9, roughness: .2 })],
    head: [(() => { const g = new THREE.SphereGeometry(.115, 16, 12); g.scale(.86, 1.15, .98); g.translate(0, -.045, 0); return g; })(), 1, std({ roughness: .6 })],
    face: [mergeGeometries([-1, 1].flatMap(i => { const e = new THREE.SphereGeometry(.013, 8, 6); e.scale(1.3, .8, .5); e.translate(i * .038, -.042, -.108); const br = box(.036, .008, .012, i * .038, -.018, -.106); return [e, br]; }).concat([box(.044, .007, .01, 0, -.118, -.092)])), 1, dark('#2a1a14')], nose: [(() => { const g = new THREE.SphereGeometry(.017, 8, 6); g.scale(.8, 1.4, 1.1); g.translate(0, -.072, -.113); return g; })(), 1, std({ roughness: .6 })],
    helmet: [helmet, 1, hard()], visor: [(() => { const g = new THREE.SphereGeometry(.142, 14, 6, Math.PI * 1.1, Math.PI * .8, 1.45, .55); g.scale(.95, 1, 1.12); return g; })(), 1, std({ color: '#b9d4e0', transparent: true, opacity: .38, roughness: .05, side: THREE.DoubleSide })],
    mask: [mask, 1, hard()], cage: [mergeGeometries(cage), 1, std({ color: '#cfd6da', metalness: .8, roughness: .3 })],
    pad: [pad, 2, std({ roughness: .45 })], trapper: [trapper, 1, std({ roughness: .5 })], blocker: [mergeGeometries([box(.2, .36, .06, 0, -.04, -.08), box(.12, .12, .14)]), 1, std({ roughness: .5 })],
    shaft: [box(.024, 1, .03, 0, .5, 0), 1, std({ color: '#15171b', roughness: .35 })], tape: [box(.03, .14, .036, 0, .07, 0), 1, dark('#f1f1ee')],
    blade: [bladeGeo(1), 1, dark('#1a1c20')], gblade: [mergeGeometries([bladeGeo(1.25), box(.03, .6, .09, -.2, .33, 0).rotateZ(.62)]), 1, dark('#f1f1ee')]
  };
}
/** Palette : talon étroit, pointe arrondie, léger berceau, courbe réelle de la physique et face qui s'ouvre vers la pointe. */
export function bladeGeo(s, fore = -1, len = BLADE.len) {
  const g = new THREE.BoxGeometry(len * s, 1, 1, 36, 8, 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (len * s) + .5, v = p.getY(i) + .5, x = u * len * s, e = Math.max(0, (u - .8) / .2), round = Math.sqrt(Math.max(.02, 1 - e * e));
    const lo = (.005 * (2 * u - 1) ** 4 + .014 * e ** 3) * s, h = (.06 + .018 * Math.sin(Math.min(1, u * 1.35) * Math.PI / 2)) * s, heel = Math.sqrt(Math.max(0, 1 - Math.max(0, (.1 - u) / .1) ** 2)), hi = lo + (h - lo) * (.15 + .85 * round) * (.3 + .7 * heel), edge = Math.min(1, 4 * v * (1 - v) + .55), y = lo + (hi - lo) * v;
    p.setXYZ(i, x, y, p.getZ(i) * (.0105 - .0045 * u) * edge + fore * (bendAt(x) - .12 * u * (y - .035 * s))); uv.setXY(i, u, v);
  }
  g.computeVertexNormals(); return g;
}
/** Corps balayé : rings = [{c, n, z, a, b}] (centre, axes de section, demi-largeurs). Section rectangulaire à coins arrondis. */
export function sweep(rings, seg = 20) {
  const p = [], uv = [], idx = []; rings.forEach((r, i) => { for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), f = x => Math.sign(x) * Math.abs(x) ** .42, q = r.c.clone().addScaledVector(r.n, f(c) * r.a).addScaledVector(r.z, f(s) * r.b); p.push(q.x, q.y, q.z); uv.push(j / seg, i / (rings.length - 1)); if (i && j) { const k = i * (seg + 1) + j; idx.push(k - seg - 2, k - 1, k - seg - 1, k - 1, k, k - seg - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const KIT = [
  { torso: '#b80f2a', stripe: '#17336b', stripe2: '#f4f4f2', hem: '#17336b', yoke: '#b80f2a', upper: '#b80f2a', fore: '#b80f2a', band: '#17336b', shin: '#b80f2a', sock: '#17336b', helmet: '#17336b', mask: '#f4f4f2', pad: '#f3f1ec', trapper: '#b80f2a', blocker: '#f3f1ec', num: '#f4f4f2' },
  { torso: '#16315c', stripe: '#16315c', stripe2: '#16315c', hem: '#8fd0ee', yoke: '#16315c', upper: '#16315c', fore: '#16315c', band: '#8fd0ee', shin: '#16315c', sock: '#8fd0ee', helmet: '#10223f', mask: '#8fd0ee', pad: '#dfeef6', trapper: '#16315c', blocker: '#dfeef6', num: '#ffffff' }
];
const NUMS = [9, 19, 14, 4, 27, 31, 10, 17, 88, 5, 44, 35], SKIN = ['#e7b796', '#c68c66', '#8b583b', '#f0c8aa'];

export class Squad {
  constructor(scene, shadowTex) {
    this.parts = {}; this.group = new THREE.Group(); scene.add(this.group);
    for (const [k, [g, n, m]] of Object.entries(parts())) { const o = new THREE.InstancedMesh(g, m, n * MAX); o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n * MAX; i++) o.setMatrixAt(i, ZERO); this.parts[k] = { o, n }; this.group.add(o); }
    const sg = new THREE.PlaneGeometry(1.5, 1.5); sg.rotateX(-Math.PI / 2);
    this.shadow = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MAX + 1); this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; this.group.add(this.shadow);
    this.nums = NUMS.map((n, i) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.font = '800 116px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(n, 64, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const pg = new THREE.PlaneGeometry(.3, .3, 6, 1), p = pg.attributes.position; for (let q = 0; q < p.count; q++) p.setZ(q, -.9 * p.getX(q) ** 2); const m = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: .3 })); m.visible = false; m.matrixAutoUpdate = false; this.group.add(m); return m; });
  }
  roster(players) {
    for (const { o, n } of Object.values(this.parts)) for (let i = 0; i < n * MAX; i++) o.setMatrixAt(i, ZERO);
    for (let i = 0; i <= MAX; i++) this.shadow.setMatrixAt(i, ZERO); this.nums.forEach(m => m.visible = false);
    const C = new THREE.Color();
    players.forEach((p, i) => { const kit = KIT[p.team]; for (const [k, { o, n }] of Object.entries(this.parts)) for (let j = 0; j < n; j++) { const c = k === 'head' || k === 'nose' ? SKIN[(i * 5 + 1) % 4] : kit[k]; o.setColorAt(i * n + j, C.set(c || '#ffffff')); } this.nums[i].material.color.set(kit.num); });
    for (const { o } of Object.values(this.parts)) if (o.instanceColor) o.instanceColor.needsUpdate = true;
  }
  put(k, i, j, m) { const p = this.parts[k]; p.o.setMatrixAt(i * p.n + j, m); }
  /** Segment A→B ; pour les pièces unitaires la longueur est mise à l'échelle sur Y. */
  seg(k, i, j, A, B, hint, scale = true) {
    Y.subVectors(B, A); const l = Y.length() || 1e-4; Y.divideScalar(l); Z.copy(hint).addScaledVector(Y, -hint.dot(Y)); if (Z.lengthSq() < 1e-5) Z.set(0, 0, 1).addScaledVector(Y, -Y.z); Z.normalize(); X.crossVectors(Y, Z);
    M.makeBasis(X, Y, Z); if (scale) M.scale(v(1, l, 1)); M.setPosition(A); this.put(k, i, j, M);
  }
  joint(A, B, l1, l2, pole) {
    const d = v().subVectors(B, A); let l = d.length(); const mx = (l1 + l2) * .999; if (l > mx) { d.multiplyScalar(mx / l); B.copy(A).add(d); l = mx; } d.divideScalar(l || 1);
    const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l || 1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), q = v().copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return v().copy(A).addScaledVector(d, x).addScaledVector(q, h);
  }
  update(players, puck, humanView) {
    players.forEach((p, i) => { pi = 0; p.goalie ? this.goalie(p, i, humanView) : p.human ? this.ghost(p, i) : this.skater(p, i); const s = p.goalie ? 1.25 : 1; M.makeScale(s, 1, s).setPosition(p.pos.x, .006, p.pos.z); this.shadow.setMatrixAt(i, M); });
    const s = Math.max(.08, .1 + puck.y * .12); M.makeScale(s, 1, s).setPosition(puck.x, .008, puck.z); this.shadow.setMatrixAt(MAX, M);
    for (const { o } of Object.values(this.parts)) o.instanceMatrix.needsUpdate = true; this.shadow.instanceMatrix.needsUpdate = true;
  }
  ghost(p) { const { L } = this.basis(p); for (let j = 0; j < 2; j++) { const s = j ? 1 : -1; p.caps[j].A.copy(L(s * .22, .06, .05)); p.caps[j].B.copy(L(s * .12, .8, .1)); } }
  basis(p, k = 1) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); const L = (x, y, z) => v(p.pos.x + k * (c * x + s * z), y * k, p.pos.z + k * (-s * x + c * z)); const D = (x, y, z) => v(c * x + s * z, y, -s * x + c * z); return { L, D }; }
  skater(p, i) {
    const { L, D } = this.basis(p, K), f = D(0, 0, -1), sp = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 7), side = p.shoots, st = p.stun > 0 ? Math.min(1, p.stun * 2) : 0;
    const low = .04 * sp + .32 * st, bob = .02 * Math.sin(p.phase * 2) * sp, lean = p.lean * .35;
    const hip = L(lean * .5, .88 - low + bob, .1), chest = L(lean * 1.25, 1.3 - low * 1.5 + bob, -.2 - .1 * sp - .15 * st);
    const head = L(lean * 1.5, 1.6 - low * 1.7 + bob, -.34 - .13 * sp - .15 * st);
    // foulée : poussée diagonale puis retour
    const up = v().subVectors(chest, hip).normalize();
    for (let j = 0; j < 2; j++) {
      const s = j ? 1 : -1, ph = p.phase + j * Math.PI, push = Math.max(0, Math.sin(ph)), rec = Math.max(0, Math.sin(ph + 1.9)) * (1 - push);
      const foot = L(s * (.17 + .3 * sp * push) + lean * -.2, .11 + .1 * sp * rec, -.08 + .5 * sp * push - .1 * sp * rec), h = L(s * .11 + lean * .5, .84 - low + bob, .08);
      p.caps[j].A.copy(foot).setY(foot.y - .05); p.caps[j].B.copy(h); const knee = this.joint(h, foot, .43 * K, .41 * K, D(s * .25, 0, -1)), toe = D(s * (.25 + .7 * push * sp), 0, -1).normalize();
      this.seg('thigh', i, j, h, knee, f); this.seg('shin', i, j, knee, foot, f); this.seg('sock', i, j, knee, foot, f);
      X.crossVectors(v(0, 1, 0), toe.negate()).normalize(); Z.copy(toe); M.makeBasis(X, Y.set(0, 1, 0), Z).setPosition(foot.x, foot.y - .11, foot.z); this.put('skate', i, j, M); this.put('steel', i, j, M);
    }
    this.body(p, i, hip, chest, head, up, f, false);
    // bâton
    const top = L(-side * .16 + lean, 1.06 - low * 1.5, -.42), bl = v().copy(p.blade), sh = v().subVectors(bl, top); const reach = sh.length(); if (reach > 1.45) { top.addScaledVector(sh, (reach - 1.45) / reach); sh.subVectors(bl, top); } sh.normalize();
    const butt = v().copy(top).addScaledVector(sh, -.08), heel = v().copy(bl).addScaledVector(sh, -.02), low2 = v().copy(top).addScaledVector(sh, .48);
    this.seg('shaft', i, 0, butt, heel, D(side, 0, 0)); this.seg('tape', i, 0, butt, heel, D(side, 0, 0), false);
    X.copy(sh).setY(0).normalize(); X.addScaledVector(D(side, 0, -.2), .35).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)).normalize(); M.makeBasis(X, Y, Z).setPosition(bl); this.put('blade', i, 0, M);
    [[-side, top], [side, low2]].forEach(([s, hand], j) => { const sho = v().copy(chest).add(D(s * .25, .07, .03)), el = this.joint(sho, hand, .3 * K, .3 * K, D(s * 1, -.7, .35)); this.seg('upper', i, j, sho, el, f); this.seg('fore', i, j, el, hand, f); this.seg('band', i, j, el, hand, f); Z.subVectors(el, hand).normalize(); X.crossVectors(sh, Z).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(hand); this.put('glove', i, j, M); });
    p.caps[2].A.copy(hip); p.caps[2].B.copy(chest);
  }
  body(p, i, hip, chest, head, up, f, goalie) {
    const top = v().copy(chest).addScaledVector(up, .14), pb = v().copy(hip).addScaledVector(up, -.22), pt = v().copy(hip).addScaledVector(up, .1), base = v().copy(hip).addScaledVector(up, -.02), back = v().copy(f).negate();
    for (const k of ['torso', 'hem', 'yoke', 'stripe2', 'stripe']) this.seg(k, i, 0, base, top, back); this.seg('pants', i, 0, pb, pt, back);
    // la tête regarde la rondelle
    const look = v().copy(p.look).sub(head); look.y *= .6; look.normalize(); Z.copy(look).negate(); X.crossVectors(Y.set(0, 1, 0), Z).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(head);
    if (goalie) { this.put('mask', i, 0, M); this.put('cage', i, 0, M); } else { for (const k of ['head', 'face', 'nose']) this.put(k, i, 0, M); this.put('helmet', i, 0, M); this.put('visor', i, 0, M); }
    const n = this.nums[i], l = top.distanceTo(base); Y.copy(up); Z.copy(back).addScaledVector(Y, -back.dot(Y)).normalize(); X.crossVectors(Y, Z); n.matrix.makeBasis(X, Y, Z).setPosition(v().copy(base).addScaledVector(up, l * .6).addScaledVector(Z, .19)); n.matrixWorldNeedsUpdate = true; n.visible = true;
    if (p.team === 0) { Z.negate(); X.negate(); M.makeBasis(X, Y, Z).setPosition(v().copy(base).addScaledVector(up, l * .64).addScaledVector(Z, .192)); this.put('crest', i, 0, M); }
  }
  goalie(p, i) {
    const { L, D } = this.basis(p), f = D(0, 0, -1), b = p.fly, side = p.shoots;
    const hip = L(0, .74 - .34 * b, .12), chest = L(0, 1.16 - .34 * b, -.12), head = L(0, 1.47 - .36 * b, -.24), up = v().subVectors(chest, hip).normalize();
    const cap = p.caps;
    for (let j = 0; j < 2; j++) {
      const s = j ? 1 : -1, foot = L(s * (.3 + .62 * b), .06 + .06 * b, .0 + .06 * b), knee = L(s * (.17 - .07 * b), .56 - .42 * b, -.12 + .06 * b);
      const d = v().subVectors(knee, foot).normalize(), t2 = v().copy(foot).addScaledVector(d, .84); const back = D(0, .25 * b, 1);
      Y.copy(d); Z.copy(back).addScaledVector(Y, -back.dot(Y)).normalize(); X.crossVectors(Y, Z); M.makeBasis(X, Y, Z).setPosition(foot); this.put('pad', i, j, M);
      cap[j].A.copy(foot).addScaledVector(f, .06); cap[j].B.copy(t2).addScaledVector(f, .06);
      if (!p.human) { const h = v().copy(hip).add(D(s * .1, 0, 0)); this.seg('thigh', i, j, h, knee, f); X.crossVectors(v(0, 1, 0), Z.copy(D(-s * .3, 0, 1)).normalize()); M.makeBasis(X, Y.set(0, 1, 0), Z).setPosition(foot.x, 0, foot.z); this.put('skate', i, j, M); this.put('steel', i, j, M); }
    }
    cap[2].A.copy(hip); cap[2].B.copy(chest); cap[5].A.copy(head); cap[5].B.copy(head);
    const gl = p.gloveW, bk = p.blockW;
    if (!p.human) {
      this.body(p, i, hip, chest, head, up, f, true);
      gl.copy(L(p.glove.x, p.glove.y, p.glove.z)); bk.copy(L(p.block.x, p.block.y, p.block.z));
      [[-side, gl], [side, bk]].forEach(([s, hand], j) => { const sho = v().copy(chest).add(D(s * .26, .06, .03)), h2 = v().copy(hand), el = this.joint(sho, h2, .33, .33, D(s, -.8, .4)); hand.copy(h2); this.seg('upper', i, j, sho, el, f); this.seg('fore', i, j, el, h2, f); this.seg('band', i, j, el, h2, f); });
      M.makeBasis(X.copy(D(1, 0, 0)), Y.set(0, 1, 0), Z.copy(D(0, 0, 1))).setPosition(bk); this.put('blocker', i, 0, M);
      const heel = L(side * .16, .0, -.42); this.seg('shaft', i, 0, v().copy(bk).add(D(side * .02, .22, 0)), heel, D(1, 0, 0)); X.copy(D(-side, 0, -.05)).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)); M.makeBasis(X, Y, Z).setPosition(heel); this.put('gblade', i, 0, M); cap[6].A.copy(heel).setY(.05); cap[6].B.copy(L(-side * .22, .05, -.42));
    } else { cap[6].A.set(0, -9, 0); cap[6].B.set(0, -9, 0); }
    if (!p.human || p.hasGlove) { M.makeBasis(X.copy(D(-side, 0, 0)), Y.set(0, 1, 0), Z.copy(D(0, 0, side < 0 ? -1 : 1))); if (M.determinant() < 0) M.makeBasis(X.copy(D(1, 0, 0)), Y, Z.copy(D(0, 0, 1))); M.setPosition(gl); this.put('trapper', i, 0, M); }
    cap[3].A.copy(gl); cap[3].B.copy(gl); cap[4].A.copy(bk).add(D(0, -.14, 0)); cap[4].B.copy(bk).add(D(0, .12, 0));
  }
}
