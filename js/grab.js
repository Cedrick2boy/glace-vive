// Bâton à saisir : on le prend en serrant une manette, on le tient à une ou deux mains, il tombe sur la glace quand on lâche.
// Repère de la lame : voir stick.js. p = haut du manche, q = orientation de la lame.
// « rack » et « held » sont exprimés dans le repère du joueur (rig) ; « free » dans celui de la patinoire.
import * as THREE from 'three';
import { frameFromShaft } from './stick.js';
import { rinkSDF } from './physics.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), HANDS = ['left', 'right'], clamp = THREE.MathUtils.clamp;
const other = w => w === 'left' ? 'right' : 'left';
const REACH = .24, BEND = .45, RECALL = .6, R = .013, TOP = .06, ICE = .07;

export class GrabStick {
  /** duo : forme du bâton (longueur, angle manche-lame) déjà réglée en mode deux manettes, sinon celle par défaut */
  constructor(duo) { this.duo = duo; this.mode = 'rack'; this.p = V(); this.q = Q(); this.v = V(); this.w = V(); this.held = {}; this.top = null; this.blade = new THREE.Matrix4(); this.topW = V(); this.L = 1.33; this.press = { left: 0, right: 0 }; this.both = 0; this.fresh = true; this.ease = 0; this.near = {}; this.dir = new THREE.Vector3(.66, -.75, 0).normalize(); this.wp = V(); this.wq = Q(); this.seen = false; }
  get count() { return HANDS.filter(w => this.held[w]).length; }
  axis(q, out = V()) { return out.copy(this.dir).applyQuaternion(q); }
  shape(lift) { const d = this.duo; if (d?.ready) { this.dir.copy(d.dirB).normalize(); this.L = d.length(lift) + TOP; } else { this.dir.set(.66, -.75, 0).normalize(); this.L = clamp((1 + lift) / .75, .6, 2.4); } }
  /** Bâton debout devant le joueur, lame sur la glace, prêt à prendre. */
  serve(head, yaw, lift = 0) {
    this.shape(lift); this.held = {}; this.top = null; this.mode = 'rack'; this.fresh = true; this.seen = false; this.both = 0; this.v.set(0, 0, 0); this.w.set(0, 0, 0);
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), z = V().crossVectors(f, UP); this.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, UP, z)); this.p.copy(head).addScaledVector(f, .42); this.p.y = -this.dir.y * this.L - lift;
  }
  /** pts : {left?, right?} de {p, q, grip}. Renvoie les événements : 'grab', 'drop', 'land' (force dans this.hit). */
  update(dt, pts, rigM, lift, head, yaw, live) {
    const ev = []; this.shape(lift); const rp = V(), rq = Q(); rigM.decompose(rp, rq, V()); const inv = rq.clone().invert(), toL = v => v.sub(rp).applyQuaternion(inv);
    for (const w of HANDS) { const h = this.held[w], g = pts[w]?.grip || 0; if (h) { if (!live) h.late = 1.5; else if (pts[w] && g > .25) { h.late = .05; h.off = 0; } else if ((h.off += dt) > (pts[w] ? h.late : 1.5)) { this.release(w); if (!this.count) { this.drop(rp, rq); ev.push('drop'); } } } this.press[w] = g > .5 ? this.press[w] + dt : 0; }
    if (this.mode === 'rack' && live && Math.hypot(this.p.x - head.x, this.p.z - head.z) > 1.1) this.serve(head, yaw, lift);
    // saisie : main près du manche ; au sol, se pencher suffit, pas besoin de toucher la glace
    if (live) for (const w of HANDS) {
      const h = pts[w]; this.near[w] = false; if (!h || this.held[w]) continue; const free = this.mode === 'free', top = free ? toL(this.p.clone()) : this.p, q = free ? inv.clone().multiply(this.q) : this.q, a = this.axis(q), d = h.p.clone().sub(top), s = clamp(d.dot(a), .05, this.L - .25); d.addScaledVector(a, -s); if (free) d.y -= clamp(d.y, 0, BEND); if (d.length() > REACH) continue;
      this.near[w] = true; if (this.press[w] > 0 && this.press[w] < .35) { if (free) { this.p.copy(top); this.q.copy(q); } this.take(w, s, h); ev.push('grab'); }
    }
    // rappel : les deux mains serrées un instant, le bâton revient où qu'il soit
    this.both = live && !this.count && this.press.left > 0 && this.press.right > 0 ? this.both + dt : 0;
    if (this.both > RECALL && pts.left.p.distanceTo(pts.right.p) > .12) { const up = pts.left.p.y > pts.right.p.y ? 'left' : 'right', a = pts[up], b = pts[other(up)], q = this.upright(a.p, V().subVectors(b.p, a.p).normalize()); this.fresh = true; this.q.copy(q); this.p.copy(a.p).addScaledVector(this.axis(q), -.06); this.take(up, .06, a); this.take(other(up), .06 + a.p.distanceTo(b.p), b); this.both = 0; ev.push('grab'); }
    if (this.mode === 'held') this.hold(dt, pts); else if (this.mode === 'free' && live) { this.hit = 0; this.fall(dt); if (this.hit > .5) ev.push('land'); }
    // pose dans la patinoire, et élan pour le moment où on lâchera
    const wp = this.p.clone(), wq = this.q.clone(); if (this.mode !== 'free') { wp.applyQuaternion(rq).add(rp); wq.premultiply(rq); if (this.seen && dt > 0 && live) { const k = 1 - Math.exp(-dt * 25), c = this.com(wp, wq), c0 = this.com(this.wp, this.wq), dq = wq.clone().multiply(this.wq.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); this.v.lerp(c.sub(c0).divideScalar(dt), k); this.w.lerp(new THREE.Vector3(dq.x, dq.y, dq.z).multiplyScalar(2 / dt), k); } }
    this.wp.copy(wp); this.wq.copy(wq); this.seen = true; this.topW.copy(wp); this.blade.compose(this.axis(wq).multiplyScalar(this.L).add(wp), wq, ONE); return ev;
  }
  com(p, q) { return this.axis(q).multiplyScalar(this.L * .58).add(p); }
  /** Lame droite dans le prolongement du manche. */
  upright(p, d) { const q = Q().setFromRotationMatrix(frameFromShaft(p, d, 1, new THREE.Matrix4())); return q.premultiply(Q().setFromUnitVectors(this.axis(q), d)); }
  take(w, s, h) {
    if (this.mode !== 'held') { this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.seen = false; } this.mode = 'held'; this.held[w] = { s, rel: h.q.clone().invert().multiply(this.q), late: .05, off: 0 }; const o = this.held[other(w)]; this.top = o && o.s < s ? other(w) : w; this.ease = .14;
  }
  release(w) { delete this.held[w]; const o = other(w); this.top = this.held[o] ? o : null; this.ease = .08; }
  hold(dt, pts) {
    const t = this.top, a = pts[t], A = this.held[t], lo = other(t), B = this.held[lo], b = B && pts[lo]; let q = null, pos = null;
    if (a) {
      q = a.q.clone().multiply(A.rel); pos = a.p;
      if (b) { const d = V().subVectors(b.p, a.p), g = d.length(); d.divideScalar(g || 1); if (this.fresh && g > .12 && d.y < -.3 && d.y > -.985) { q = this.upright(a.p, d); this.fresh = false; this.ease = .2; } const x = this.axis(q); if (g > .12 && (d.dot(x) > -.2 || A.s > B.s)) { q.premultiply(Q().setFromUnitVectors(x, d)); B.s = clamp(A.s + g, .1, this.L - .1); } A.rel = a.q.clone().invert().multiply(q); B.rel = b.q.clone().invert().multiply(q); }
    } else if (b) { q = b.q.clone().multiply(B.rel); pos = b.p; } else return; // manettes perdues de vue un instant
    const s = (a ? A : B).s, top = this.axis(q).multiplyScalar(-s).add(pos);
    // même filtre que le bâton à deux manettes : immobile au repos, sans retard sur un geste vif
    const k = (v, l, g) => Math.max(this.ease > 0 ? Math.min(1, dt / this.ease) : 0, this.ease > 0 ? 0 : 1 - Math.exp(-dt * 2 * Math.PI * (l + g * v))); this.q.slerp(q, k(this.q.angleTo(q) / dt, 1.2, 9)); this.p.lerp(top, k(this.p.distanceTo(top) / dt, 2, 60)); this.ease = Math.max(0, this.ease - dt);
  }
  /** Remet la lame droite. sized : la longueur vient d'être réglée, la main du haut tient alors le bout du manche. */
  straighten(sized = false) { this.fresh = true; if (sized && this.top) this.held[this.top].s = TOP; }
  drop(rp, rq) { this.mode = 'free'; this.p.copy(this.wp); this.q.copy(this.wq); this.v.clampLength(0, 14); this.w.clampLength(0, 14); this.fresh = true; this.sleep = 0; }
  /** Corps rigide simple : gravité, puis chocs et frottement sur quatre points (bout du manche, talon, pointe, haut de la pointe). */
  fall(dt) {
    if (this.sleep > .4) return; const N = Math.max(1, Math.ceil(dt / .004)), h = dt / N, m = .45, I = m * this.L * this.L / 10, c = this.com(this.p, this.q), n = V(); let on = 0;
    const push = (r, nn, depth, mu) => { // impulsion au point r, normale nn
      const vp = V().crossVectors(this.w, r).add(this.v), vn = vp.dot(nn), eff = u => 1 / (1 / m + V().crossVectors(V().crossVectors(r, u).divideScalar(I), r).dot(u)); const j = Math.max(0, -(1 + (vn < -.8 ? .3 : 0)) * vn) * eff(nn); this.hit = Math.max(this.hit, -vn); const J = nn.clone().multiplyScalar(j), t = vp.addScaledVector(nn, -vn), sp = t.length(); if (sp > 1e-4) { t.divideScalar(sp); J.addScaledVector(t, -Math.min(mu * j, sp * eff(t))); } this.v.addScaledVector(J, 1 / m); this.w.addScaledVector(V().crossVectors(r, J), 1 / I); if (depth > .001) c.addScaledVector(nn, (depth - .001) * .3); };
    for (let i = 0; i < N; i++) {
      this.v.y -= 9.81 * h; c.addScaledVector(this.v, h); const a = this.w.length(); if (a > 1e-5) this.q.premultiply(Q().setFromAxisAngle(this.w.clone().divideScalar(a), a * h)).normalize(); this.w.multiplyScalar(1 - .6 * h); on = 0;
      const ax = this.axis(this.q), pts = [ax.clone().multiplyScalar(-this.L * .58), ax.clone().multiplyScalar(this.L * .42)]; pts.push(new THREE.Vector3(.3, 0, 0).applyQuaternion(this.q).add(pts[1]), new THREE.Vector3(.3, .07, 0).applyQuaternion(this.q).add(pts[1]));
      for (const r of pts) { const y = c.y + r.y - R; if (y < .001) { on++; push(r, UP, -y, ICE); } const d = rinkSDF(c.x + r.x, c.z + r.z, n) + .03; if (d > 0) push(r, n.clone().negate(), d, .2); }
    }
    this.p.copy(c).addScaledVector(this.axis(this.q), -this.L * .58); this.sleep = on > 1 && this.v.length() < .06 && this.w.length() < .15 ? (this.sleep || 0) + dt : 0;
  }
  /** Le bâton couché fait obstacle à la rondelle : [A, B, rayon] du manche et de la lame. */
  bars() { if (this.mode !== 'free') return null; const h = V().setFromMatrixPosition(this.blade), t = new THREE.Vector3(.28, .03, 0).applyMatrix4(this.blade); return [[this.topW, h, .014], [h, t, .016]]; }
}
