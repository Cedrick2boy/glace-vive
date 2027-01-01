// Mode bizarre : des moments absurdes tirés au hasard. À chaque moment, les joueurs adverses mangent des bananes ; leurs pelures font glisser les patineurs.
// Rien ne déplace jamais la vue du joueur, et les objets contournent sa tête : important pour le confort en VR.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { rinkSDF, RINK } from './physics.js';
import { surf, curve, tint, rim } from './gfx.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const n = V(), d = V(), s1 = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = V(0, 1, 0), CRUMB = new THREE.Color(1.3, 1.15, .6);

// ---------- objets ----------
const ball = (c, r, x, y, z, sx = 1, sy = 1, sz = 1, a = 14, b = 10) => tint(new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z), c);
/** Segment de banane le long de Y, courbé vers +X. */
function fruit(c, v0, v1, k = 1) { const r = curve([[0, .006], [.06, .011], [.2, .0205], [.5, .0235], [.8, .019], [.94, .009], [1, .006]]); return tint(surf(9, 14, (u, v) => { const w = v0 + (v1 - v0) * v, a = (w - .5) * 1.5, t = u * TAU, e = (v === 0 || v === 1 ? .15 : 1) * r(w) * k; return [Math.cos(a) * .15 - .135 + Math.sin(t) * e * Math.cos(a), Math.sin(a) * .15 + Math.sin(t) * e * Math.sin(a), Math.cos(t) * e]; }), c, (x, y) => y > .093 || y < -.096 ? .28 : 1); }
/** Lanière de pelure : f(s) -> [distance au centre, hauteur]. */
function flap(a, f, w) { const g = new THREE.PlaneGeometry(1, 1, 2, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = .5 - p.getY(i), [r, y] = f(t), h = p.getX(i) * w * (1 - .75 * t ** 3); p.setXYZ(i, Math.cos(a) * r - Math.sin(a) * h, y - Math.abs(p.getX(i)) * .012, Math.sin(a) * r + Math.cos(a) * h); } g.computeVertexNormals(); return tint(g, '#f6cf2c', (x, y, z) => Math.hypot(x, z) > .125 ? .45 : 1); }
const star = (f, w, k = 4) => Array.from({ length: k }, (_, i) => flap(i / k * TAU + .4, f, w));
const GEO = {
  banane: () => fruit('#fbd52e', 0, 1),
  pelure: () => mergeGeometries([...star(t => [.012 + .15 * t, .045 * (1 - t) ** 1.5 + .006 + .012 * Math.sin(t * 5)], .055, 5), ball('#8a6a1c', .012, 0, .05, 0, 1, 1.3, 1, 7, 5)]),
  poignee: () => mergeGeometries([tint(new THREE.CylinderGeometry(.024, .012, .1, 10).translate(0, -.045, 0), '#f6cf2c'), ...star(t => [.022 + .05 * Math.sin(t * 2.4), .005 + .025 * Math.sin(t * 3) - .1 * t * t], .034)]),
  chair: () => tint(surf(10, 8, (u, v) => { const t = u * TAU, r = .0215 * Math.sqrt(Math.max(0, 1 - v ** 5)) * (1 + .06 * Math.cos(t * 3)); return [Math.sin(t) * r, v, Math.cos(t) * r]; }), '#fff0c4'),
  canard: () => mergeGeometries([ball('#ffcf1f', .8, 0, 0, .1, .85, .72, 1.1, 20, 14), ball('#ffcf1f', .3, 0, .22, .88, .8, 1, 1.2), ball('#ffd636', .5, 0, .78, -.42, 1, 1, 1, 18, 12), ball('#ff7a1c', .2, 0, .7, -.95, 1.25, .38, 1.2), ...[-1, 1].flatMap(s => [ball('#ffbe12', .42, s * .6, .06, .2, .35, .6, 1.1), ball('#ffffff', .11, s * .24, .92, -.8), ball('#101216', .062, s * .255, .93, -.885, 1, 1, 1, 8, 6)])]),
  pingouin: () => mergeGeometries([ball('#1b2230', .5, 0, 0, .1, .62, .56, 1.35, 18, 12), ball('#f5f7f8', .46, 0, -.07, .07, .58, .5, 1.3, 18, 12), ball('#1b2230', .27, 0, .14, -.68, 1, .95, 1.05), ball('#f5f7f8', .2, 0, .08, -.79, .9, .7, .9), ball('#ff9b21', .1, 0, .1, -1.0, .8, .5, 1.5, 8, 6), ...[-1, 1].flatMap(s => [ball('#1b2230', .3, s * .38, .02, .02, 1, .16, .5), ball('#ff9b21', .12, s * .16, -.06, .82, .9, .4, 1.6, 8, 6), ball('#ffffff', .055, s * .12, .24, -.89, 1, 1, 1, 8, 6), ball('#101216', .03, s * .125, .25, -.94, 1, 1, 1, 6, 5)])]),
  beigne: () => mergeGeometries([tint(new THREE.TorusGeometry(.62, .34, 10, 22).rotateX(Math.PI / 2), '#d99b52'), tint(new THREE.TorusGeometry(.62, .345, 10, 22).rotateX(Math.PI / 2).scale(1, .82, 1).translate(0, .09, 0), '#ff7fb5'), ...Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, r = .62 + .2 * Math.sin(i * 5); return tint(new THREE.BoxGeometry(.13, .035, .04).rotateY(i * 1.7).translate(Math.cos(a) * r, .365, Math.sin(a) * r), ['#ffffff', '#4fc3ff', '#ffe14a', '#7be07b'][i % 4]); })]),
  ballon: () => { const g = new THREE.SphereGeometry(1, 30, 18), p = g.attributes.position, c = new Float32Array(p.count * 3), C = ['#f5f6f7', '#e2233f', '#f5f6f7', '#1f66d0', '#f5f6f7', '#ffc928'].map(k => new THREE.Color(k)), u = g.attributes.uv; for (let i = 0; i < p.count; i++) C[Math.floor(Math.min(.999, Math.max(0, u.getX(i))) * 6)].toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
};
// max : exemplaires ; r : rayon à l'échelle 1 ; e : rebond ; big : projette une vraie ombre
const KIND = { banane: { max: 70, r: .09, e: .45 }, pelure: { max: 26, r: .01, e: 0 }, poignee: { max: 12 }, chair: { max: 12 }, canard: { max: 36, r: .58, e: .5, big: 1 }, pingouin: { max: 16, r: .3, e: .2, big: 1 }, beigne: { max: 36, r: .34, e: .4 }, ballon: { max: 7, r: 1, e: .78, big: 1 } };

// ---------- moments ----------
const MOMENTS = [
  { n: 'Pluie de bananes', on: w => w.rain = ['banane', 15, () => rnd(1.7, 2.8)] },
  { n: 'Pluie de canards', on: w => w.rain = ['canard', 8, () => rnd(.28, .6)] },
  { n: 'Ballons géants', on: w => { for (let i = 0; i < 5; i++) w.add('ballon', { p: V(rnd(-9, 9), rnd(7, 10), w.near(12)), v: V(rnd(-4, 4), 0, rnd(-4, 4)), s: rnd(.55, 1.1), life: rnd(11, 15), g: 5 }); } },
  { n: 'Canard géant', on: w => { const s = pick([-1, 1]); w.add('canard', { p: V(s * 9, 1.1, w.near(10)), v: V(-s * 2.6, 0, rnd(-1.5, 1.5)), s: 1.9, life: 12, slide: 1, quack: 1 }); } },
  { n: 'Course de pingouins', on: w => { const s = pick([-1, 1]), z = w.near(7); for (let i = 0; i < 12; i++) w.add('pingouin', { p: V(s * rnd(7.5, 11.5), .28, z + rnd(-5, 5)), v: V(-s * rnd(3.5, 6.5), 0, rnd(-1, 1)), s: rnd(.75, 1.05), life: rnd(7, 10), slide: 1 }); } },
  { n: 'Beignes volants', on: w => { for (let i = 0; i < 22; i++) w.add('beigne', { p: V(0, -5, 0), v: V(), s: rnd(.25, .6), life: rnd(8, 11), orbit: { a: rnd(0, TAU), r: rnd(3.5, 11), y: rnd(1.2, 5), k: rnd(.5, 1.4) * pick([-1, 1]), c: 'rink' } }); } },
  { n: 'La rondelle a le hoquet', on: w => w.hic = .4 },
  { n: 'Bananes en orbite', on: w => { for (let i = 0; i < 9; i++) w.add('banane', { p: V(0, -5, 0), v: V(), s: 1.7, life: 9, orbit: { a: i / 9 * TAU, r: .75, y: .55, k: 3, c: 'puck' } }); } },
  { n: 'Grosses têtes', on: w => w.head = 2.1 },
  { n: 'Équipe spaghetti', on: w => w.tall = 1.75 },
  { n: 'Équipe crêpe', on: w => w.tall = .42 },
  { n: 'Gravité lunaire', on: w => w.moon = 1 },
  { n: 'Danse générale', on: w => { w.disco = 1; const h = w.game.puck.holder; if (h) w.game.strip(h, null); for (const p of w.game.players) if (!p.human && !p.goalie) p.dance = rnd(4.5, 6) * 1; } }
];
const LINES = ['PAUSE BANANE', 'PÉNALITÉ : TROP DE CANARDS', 'BANANES 7, PATATES 12', 'ARBITRE PARTI DÎNER', 'NE PAS NOURRIR LES JOUEURS', 'BUT REFUSÉ PAR UN PINGOUIN', 'QUI A COMMANDÉ DES BEIGNES ?', 'GLACE GARANTIE SANS GLUTEN'];
const TUNE = [0, 7, 12, 7, 3, 7, 10, 7, 5, 9, 12, 9, 5, 7, 10, 14];

export class Weird {
  /** h : { snd(nom, pos, k), haptic(k, ms) } */
  constructor(scene, game, fx, shadowTex, h) { Object.assign(this, { scene, game, fx, shadowTex, h }); this.on = false; this.items = []; this.line = ''; this.last = V(); this.bv = V(); }
  build() {
    this.group = new THREE.Group(); this.scene.add(this.group); const mat = rim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, side: THREE.DoubleSide })); this.mesh = {};
    for (const [k, c] of Object.entries(KIND)) { const o = new THREE.InstancedMesh(GEO[k](), mat, c.max); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = !!c.big; o.receiveShadow = true; o.count = 0; this.mesh[k] = o; this.group.add(o); }
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.blob = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false }), 160); this.blob.frustumCulled = false; this.blob.renderOrder = 1; this.blob.count = 0; this.group.add(this.blob);
  }
  /** Prépare les objets avant la partie, pour éviter un à-coup au premier moment. */
  start(renderer, camera) { if (!this.mesh) { this.build(); renderer.compile(this.group, camera, this.scene); } this.reset(); this.on = true; this.group.visible = true; this.wait = 4; this.drip = 2; this.bag = []; this.count = 0; }
  stop() { this.on = false; this.game.props = null; if (this.group) { this.reset(); this.group.visible = false; } }
  reset() { this.items.length = 0; this.base = null; for (const o of Object.values(this.mesh || {})) o.count = 0; if (this.blob) this.blob.count = 0; this.end(); this.line = ''; this.left = 0; for (const p of this.game.players) { p.eat = p.eatIn = p.dance = 0; p.sy = p.hs = 1; p.dy = 0; } }
  end() { this.rain = null; this.hic = 0; this.head = this.tall = 1; this.moon = this.disco = 0; }
  /** Position z près de l'action : surtout devant le joueur, un peu vers la rondelle. */
  near(r) { const e = this.eye, z = e ? e.z - Math.cos(this.game.me?.yaw || 0) * 6 : 0; return THREE.MathUtils.clamp(z * .75 + this.game.puck.pos.z * .25 + rnd(-r, r) * .8, -25, 25); }
  add(k, o) { const c = KIND[k]; if (this.items.reduce((a, i) => a + (i.k === k), 0) >= c.max) return null; const i = { k, c, t: 0, s: 1, life: 8, g: 7, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))), w: V(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)), ...o }; i.r = (c.r || .1) * i.s; if (i.slide) { i.q.identity(); i.yaw = Math.atan2(-i.v.x, -i.v.z); } this.items.push(i); return i; }
  /** Tire deux moments au hasard, sans répéter avant d'avoir tout vu. */
  next() {
    this.end(); const draw = () => { if (!this.bag.length) this.bag = MOMENTS.map((_, i) => i).sort(() => Math.random() - .5); return MOMENTS[this.bag.pop()]; }, a = draw(), b = Math.random() < .75 ? draw() : null; a.on(this); if (b && b !== a) b.on(this); this.left = rnd(8, 10); this.count++; this.line = pick(LINES); this.now = [a.n, b?.n];
    this.game.h.msg(a.n + ' !', b && b !== a ? 'et aussi : ' + b.n.toLowerCase() : 'Les Bruyants prennent une pause banane', 2.4); this.h.snd('boing', null, 1);
    for (const p of this.game.players) if (p.team === 1 && !p.goalie) p.eatIn = rnd(.3, 2.5);
  }
  force(name) { this.end(); const m = MOMENTS.find(m => m.n === name); m.on(this); this.left = 9; this.now = [name]; this.line = LINES[0]; for (const p of this.game.players) if (p.team === 1 && !p.goalie) p.eatIn = .01; }

  update(dt, eye) {
    if (!this.on || !(dt > 0)) return; const g = this.game, k = g.puck; this.eye = eye; const play = g.state === 'play';
    if (this.left > 0) { if ((this.left -= dt) <= 0) { this.end(); this.line = ''; this.wait = rnd(1.5, 4); } } else if (play && (this.wait -= dt) <= 0) this.next();
    // fond : un objet égaré tombe du plafond ou arrive des gradins
    if ((this.drip -= dt) <= 0) { this.drip = rnd(.5, 1.5); const kind = pick(['banane', 'banane', 'canard', 'beigne']), s = { banane: 2, canard: .24, beigne: .4 }[kind]; if (Math.random() < .5) this.add(kind, { p: V(rnd(-10, 10), 9, this.near(12)), v: V(rnd(-1, 1), 0, rnd(-1, 1)), s }); else { const q = pick([-1, 1]); this.add(kind, { p: V(q * 13, 5, this.near(9)), v: V(-q * rnd(3, 9), rnd(1, 4), rnd(-2, 2)), s }); } }
    if (this.rain && this.left > 2) { this.acc = (this.acc || 0) + dt * this.rain[1]; while (this.acc > 1) { this.acc--; this.add(this.rain[0], { p: V(rnd(-11, 11), rnd(8, 10), this.near(12)), v: V(rnd(-1, 1), rnd(-2, 0), rnd(-1, 1)), s: this.rain[2](), life: rnd(4, 7) }); } }
    if (this.hic && play && (this.hic -= dt) <= 0) { this.hic = rnd(.7, 1.4); if (k.holder && Math.random() < .5) g.strip(k.holder, null); if (!k.holder && !k.inNet && k.pos.y < .25) { k.vel.y = rnd(1.8, 3); k.vel.x += rnd(-2, 2); k.vel.z += rnd(-2, 2); this.h.snd('hic', k.pos, 1); } }
    if (this.disco) { const b = Math.floor((this.beat = (this.beat || 0) + dt) / .21); if (b !== this.b0) { this.b0 = b; this.h.snd('note', null, 220 * 2 ** (TUNE[b % 16] / 12)); } }
    this.people(dt, play); this.move(dt); this.draw();
  }
  people(dt, play) {
    const g = this.game, ease = 1 - Math.exp(-dt * 5); let i = 0;
    for (const p of g.players) {
      i++; if (p.human) continue; const foe = p.team === 1, sk = !p.goalie; p.hs += (this.head - p.hs) * ease; if (!sk) continue;
      p.sy += ((foe ? this.tall : 1) - p.sy) * ease; p.dance = Math.max(0, p.dance - dt); const up = this.moon ? .55 + .3 * Math.sin(g.time * 1.3 + i * 2) : p.dance ? .22 * Math.abs(Math.sin(g.time * 7.5 + i)) : 0; p.dy += (up - p.dy) * (this.moon ? ease * .4 : ease * 2);
      if (p.eatIn > 0 && (p.eatIn -= dt) <= 0) { if (g.puck.holder === p || p.stun > 0) p.eatIn = .4; else { p.eat = p.eat0 = rnd(3.5, 5); p.bite = 0; } }
      if (p.eat > 0) {
        if (g.puck.holder === p) { p.eat = 0; continue; } const b = Math.floor((p.eat0 - p.eat) * 1.7); if (b !== p.bite && p.mouth) { p.bite = b; this.h.snd('munch', p.pos, 1); for (let c = 0; c < 7; c++) this.fx.emit(p.mouth.x, p.mouth.y * p.sy + p.dy, p.mouth.z, rnd(-.7, .7), rnd(0, .8), rnd(-.7, .7), rnd(.4, .8), rnd(.008, .018), CRUMB); }
        if ((p.eat -= dt) <= 0) { p.eat = 0; const q = this.add('pelure', { p: V(p.pos.x, 1.3, p.pos.z), v: V(rnd(-1.6, 1.6), 2, rnd(-1.6, 1.6)), s: 1.9, life: 22, flat: 1 }); if (q) q.owner = p; if (this.left > 4) p.eatIn = rnd(1, 2.5); }
      }
      // pelure sous le patin : grande glissade
      if (play && !p.stun) for (const q of this.items) if (q.flat && q.rest && Math.abs(q.p.x - p.pos.x) < .42 && Math.abs(q.p.z - p.pos.z) < .42 && Math.hypot(p.vel.x, p.vel.z) > 1.2) { q.life = 0; p.stun = 1.5; p.slip = 1.1; p.vel.multiplyScalar(1.25); if (g.puck.holder === p) g.strip(p, null); this.slips = (this.slips || 0) + 1; this.h.snd('slip', p.pos, 1); break; }
      if (p.slip > 0) { p.slip -= dt; p.yaw += dt * 9; }
    }
  }
  move(dt) {
    const g = this.game, me = g.me, eye = this.eye, bl = me?.blade, props = []; if (bl) { this.bv.copy(bl).sub(this.last).divideScalar(dt); if (this.bv.length() > 30) this.bv.set(0, 0, 0); this.last.copy(bl); }
    for (const i of this.items) {
      i.t += dt; const { p, v, r } = i;
      if (i.orbit) { const o = i.orbit, c = o.c === 'puck' ? g.puck.pos : n.set(0, 0, THREE.MathUtils.clamp(eye.z * .8 - Math.cos(me?.yaw || 0) * 4, -18, 18)); o.a += o.k * dt; d.set(c.x + Math.cos(o.a) * o.r, o.y + .35 * Math.sin(o.a * 3 + o.r), c.z + Math.sin(o.a) * o.r * (o.c === 'puck' ? 1 : 1.3)); if (p.y < -1) p.copy(d); else p.lerp(d, 1 - Math.exp(-dt * 12)); }
      else if (i.slide) { p.addScaledVector(v, dt); p.y = r * (i.k === 'canard' ? .98 : .92) + (i.k === 'canard' ? .05 * Math.sin(i.t * 5) : 0); i.yaw += Math.atan2(Math.sin(Math.atan2(-v.x, -v.z) - i.yaw), Math.cos(Math.atan2(-v.x, -v.z) - i.yaw)) * Math.min(1, dt * 5); if (i.quack && (i.quack -= dt) <= 0) { i.quack = rnd(1, 2.2); this.h.snd('quack', p, 1); } }
      else if (!i.rest) { v.y -= i.g * dt; p.addScaledVector(v, dt); if (p.y < r) { p.y = r; if (v.y < -1.2 && i.c.e) { v.y *= -i.c.e; if (i.k === 'ballon') this.h.snd('boing', p, .5); } else { v.y = 0; if (i.flat) i.rest = 1; } v.x *= i.k === 'ballon' ? .99 : .7; v.z *= i.k === 'ballon' ? .99 : .7; i.w.multiplyScalar(.6); } }
      if (!i.orbit && (i.k !== 'pelure')) { const o = rinkSDF(p.x, p.z, n) + r; if (o > 0 && (p.y < 3.6 || i.slide) && (i.in || i.slide)) { p.addScaledVector(n, -o); const k = v.dot(n); if (k > 0) v.addScaledVector(n, -1.8 * k); } else if (o <= 0) i.in = 1; }
      // la tête du joueur reste dégagée
      const far = r + (i.orbit ? 1 : r > .5 ? 1.6 : .6), ex = p.x - eye.x, ez = p.z - eye.z, e = Math.hypot(ex, ez) || .01; if (e < far && p.y - r < eye.y + .4 && !i.flat) { const a = (far - e) / e; p.x += ex * a; p.z += ez * a; const k = (v.x * ex + v.z * ez) / e; if (k < 0) { v.x -= 1.7 * k * ex / e; v.z -= 1.7 * k * ez / e; } }
      if (bl && !i.orbit && !i.flat && p.distanceTo(bl) < r + .24 && (i.hit = (i.hit || 0) - dt) <= 0 && this.bv.length() > 1) { i.hit = .25; v.addScaledVector(this.bv, i.r > .8 ? .35 : .8); v.y = Math.max(v.y, 1.2 + this.bv.length() * .15) * (i.slide ? 0 : 1); this.h.snd(i.k === 'canard' ? 'quack' : 'boing', p, 1); this.h.haptic(.5, 40); }
      if (i.c.big && !i.orbit && p.y < r + 1 && r > .2) {
        for (const q of g.players) { if (q.human || q.goalie) continue; const x = q.pos.x - p.x, z = q.pos.z - p.z, l = Math.hypot(x, z) || .01, R = r * .8 + .3; if (l > R) continue; q.pos.x += x / l * (R - l); q.pos.z += z / l * (R - l); const vn = (v.x - q.vel.x) * x / l + (v.z - q.vel.z) * z / l; if (vn > 0) { q.vel.x += x / l * vn; q.vel.z += z / l * vn; if (!i.slide) { v.x -= x / l * vn; v.z -= z / l * vn; } if (vn > 3.5 && !(q.stun > 0)) { q.stun = .8; if (g.puck.holder === q) g.strip(q, null); this.h.snd('hit', q.pos, 5); } } }
        props.push([p, p, r * (i.slide ? .85 : 1), v]);
      }
      if (i.slide) { Q.setFromAxisAngle(UP, i.yaw); i.q.copy(Q).multiply(Q2.setFromAxisAngle(d.set(0, 0, 1), .09 * Math.sin(i.t * 7))); } else if (i.flat && i.rest) i.q.setFromAxisAngle(UP, i.w.y); else { if (i.k === 'ballon' && p.y < r + .05) i.w.set(v.z / r, 0, -v.x / r); const w = i.w.length(); if (w > .01) i.q.premultiply(Q.setFromAxisAngle(d.copy(i.w).divideScalar(w), w * dt)); }
    }
    g.props = props; for (let j = this.items.length; j--;) if (this.items[j].t > this.items[j].life || this.items[j].p.y < -9) this.items.splice(j, 1);
  }
  draw() {
    const c = {}; for (const k in KIND) c[k] = 0; let b = 0; const put = (k, p, q, s) => { if (c[k] < KIND[k].max) this.mesh[k].setMatrixAt(c[k]++, M.compose(p, q, s)); };
    for (const i of this.items) { const f = Math.min(1, i.t * 5, Math.max(.001, (i.life - i.t) * 2.5)) * i.s; put(i.k, i.p, i.q, s1.set(f, f, f)); if (b < 160 && i.p.y < 6 && Math.abs(i.p.x) < RINK.hw) { const k = (i.r * 3.4 + .1) * f / i.s / (1 + Math.max(0, i.p.y - i.r) * .35); this.blob.setMatrixAt(b++, M.makeScale(k, 1, k).setPosition(i.p.x, .0085, i.p.z)); } }
    this.blob.count = b; this.blob.instanceMatrix.needsUpdate = true; this.c = c; this.put = put; this.base = { ...c };
  }
  /** Bananes en main : après la pose des joueurs, sinon elles traînent d'une image. */
  hands() {
    if (!this.on || !this.base) return; Object.assign(this.c, this.base); for (const p of this.game.players) if (p.eat > 0 && p.snack) { const a = s1.copy(p.snack), m = p.mouth, k = p.sy || 1, y = p.dy || 0; d.copy(m).sub(a); d.y *= k; const l = Math.max(.02, d.length() - .012); Q.setFromUnitVectors(UP, d.normalize()); a.y = a.y * k + y; const at = a.clone(); this.put('poignee', at, Q, s1.set(1.25, 1.25, 1.25)); this.put('chair', at, Q, s1.set(1.25, l, 1.25)); }
    for (const k in KIND) { const o = this.mesh[k]; o.count = this.c?.[k] || 0; o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; }
  }
}
