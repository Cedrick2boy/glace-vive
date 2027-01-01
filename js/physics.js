// Physique de la rondelle : corps rigide complet (cylindre de caoutchouc de 170 g, 76 x 25 mm).
// Position, orientation, moment cinétique, contacts multiples avec friction de Coulomb, traînée de l'air.
// Toutes les impulsions sont par unité de masse : la masse se simplifie, sauf dans la traînée.
import * as THREE from 'three';

export const RINK = { hw: 12.95, hl: 30.48, r: 8.53, goal: 27.13, blue: 7.62, glass: 3.5 };
export const NET = { hw: 0.915, h: 1.22, d: 1.0, post: 0.03, k: 1 };
/** Taille du but : 1 = officielle (1,83 x 1,22 m). */
export function setNet(k = 1) { NET.k = k; NET.hw = 0.915 * k; NET.h = 1.22 * k; }
export const PUCK = { r: 0.0381, h: 0.0254, m: 0.17 };
export const BLADE = { len: 0.31, h: 0.075, half: 0.004, curve: 0.3, flat: 0.06, loft: 0.1 };
/** Courbe de la palette : droite au talon, puis creusée jusqu'à 19 mm à la pointe (maximum permis). */
export const bendAt = x => BLADE.curve * Math.max(0, x - BLADE.flat) ** 2;
const slopeAt = x => 2 * BLADE.curve * Math.max(0, x - BLADE.flat);
const G = 9.81, IA = PUCK.r ** 2 / 2, IT = (3 * PUCK.r ** 2 + PUCK.h ** 2) / 12;
// [restitution, friction]
const MAT = { ice: [0.35, 0.07], board: [0.5, 0.2], post: [0.6, 0.12], blade: [0.18, 0.5] };
const V = () => new THREE.Vector3(), clamp = THREE.MathUtils.clamp;

export function makePuck() { return { pos: new THREE.Vector3(0, PUCK.h / 2, 0), vel: V(), q: new THREE.Quaternion(), L: V(), side: 1, inNet: 0 }; }
/** Remet la rondelle à plat, avec une rotation propre (rad/s) autour de son axe. */
export function layFlat(p, spin = 0) { p.q.identity(); p.L.set(0, IA * spin, 0); }
const ax = V(), w = V();
const axis = (p, out) => out.set(0, 1, 0).applyQuaternion(p.q);
/** Inverse du tenseur d'inertie (corps à symétrie axiale) appliqué à v. */
const invI = (v, a, out) => { const d = v.dot(a) * (1 / IA - 1 / IT); return out.copy(v).divideScalar(IT).addScaledVector(a, d); };
export function spinOf(p, out = V()) { return invI(p.L, axis(p, ax), out); }

/** Distance signée à la bande (négative à l'intérieur) et normale sortante. */
export function rinkSDF(x, z, out) {
  const qx = Math.abs(x) - (RINK.hw - RINK.r), qz = Math.abs(z) - (RINK.hl - RINK.r);
  const sx = Math.sign(x) || 1, sz = Math.sign(z) || 1;
  if (qx > 0 && qz > 0) { const l = Math.hypot(qx, qz); out?.set(qx / l * sx, 0, qz / l * sz); return l - RINK.r; }
  if (qx > qz) { out?.set(sx, 0, 0); return qx - RINK.r; }
  out?.set(0, 0, sz); return qz - RINK.r;
}

// ---------- contacts ----------
const pool = Array.from({ length: 96 }, () => ({ r: V(), n: V(), vs: V(), jt: V(), rn: V(), pen: 0, e: 0, mu: 0, jn: 0, kn: 1, goal: 0, kind: '', ref: null })); let nc = 0;
function contact(p, point, n, pen, e, mu, kind, vs, ref = null) {
  if (nc >= pool.length) return null; const c = pool[nc++];
  c.r.subVectors(point, p.pos); c.n.copy(n); c.pen = pen; c.e = e; c.mu = mu; c.kind = kind; c.ref = ref; c.jn = 0; c.jt.set(0, 0, 0); vs ? c.vs.copy(vs) : c.vs.set(0, 0, 0); return c;
}
const area = Array.from({ length: 16 }, V), sup = Array.from({ length: 8 }, V), e1 = V(), e2 = V();
/** Huit points du pourtour : sur chaque face, le plus avancé vers d puis tous les 90 degrés. */
function rimPoints(p, d) {
  e1.copy(d).addScaledVector(ax, -d.dot(ax)); if (e1.lengthSq() < 1e-8) { e1.set(1, 0, 0).applyQuaternion(p.q); } e1.normalize(); e2.crossVectors(ax, e1);
  let k = 0; for (const s of [1, -1]) for (const [a, b] of QUAD) sup[k++].copy(p.pos).addScaledVector(ax, s * PUCK.h / 2).addScaledVector(e1, a * PUCK.r).addScaledVector(e2, b * PUCK.r);
  return sup;
}
const QUAD = [[1, 0], [0, 1], [0, -1], [-1, 0]];

const d = V(), q = V(), t = V(), u = V(), dir = V(), nn = V(), loc = V(), pa = V(), pb = V(), vb = V(), wa = V(), inv = new THREE.Matrix4();
/** Contact avec une capsule A-B de rayon r. */
function capsule(p, A, B, r, e, mu, kind, vs, ref) {
  t.subVectors(B, A); u.subVectors(p.pos, A); const l = t.dot(t), k = l < 1e-10 ? 0 : clamp(u.dot(t) / l, 0, 1);
  d.copy(A).addScaledVector(t, k).sub(p.pos); const dist = d.length(); if (dist > r + 0.05) return;
  if (dist < 1e-5) d.copy(p.vel).setY(0).normalize(); else d.divideScalar(dist);
  const c = d.dot(ax), s = Math.sqrt(Math.max(0, 1 - c * c)), pen = r + PUCK.h / 2 * Math.abs(c) + PUCK.r * s - dist; if (pen <= 0) return;
  q.copy(p.pos).addScaledVector(ax, Math.sign(c) * PUCK.h / 2 * Math.min(1, Math.abs(c) * 8)); if (s > 1e-3) q.addScaledVector(u.copy(d).addScaledVector(ax, -c).divideScalar(s), PUCK.r * Math.min(1, s * 4));
  contact(p, q, d.negate(), pen, e, mu, kind, vs, ref);
}

/** Lame rigide en mouvement de M0 à M1 pendant h : faces courbes d'abord, puis arêtes et pointe. */
function blade(p, h, { M0, M1, fore, gain, scale, mu = MAT.blade[1], grip = 0 }) {
  const L = BLADE.len * scale, H = BLADE.h * scale, th = BLADE.half; inv.copy(M1).invert(); loc.copy(p.pos).applyMatrix4(inv);
  const bend = x => fore * bendAt(x), z = loc.z - bend(loc.x), near = loc.x > -0.04 && loc.x < L + 0.04 && loc.y > -0.04 && loc.y < H + 0.04;
  if (!near || Math.abs(z) > 0.05) p.side = Math.sign(z) || 1;
  if (loc.x < -0.1 || loc.x > L + 0.1 || loc.y < -0.1 || loc.y > H + 0.1 || Math.abs(z) > 0.12) return;
  const s = p.side, velAt = (x, y, zz) => { pa.set(x, y, zz).applyMatrix4(M0); return vb.set(x, y, zz).applyMatrix4(M1).sub(pa).divideScalar(h); };
  const normal = (x, flat) => nn.set(-fore * slopeAt(x) * s, flat ? 0 : s === fore ? BLADE.loft : -BLADE.loft / 2, s).transformDirection(M1);
  const add = (pt, n, pen, x, y, zz) => { const v = velAt(x, y, zz), vn = v.dot(n); if (vn > 2 && gain > 1) v.addScaledVector(n, (vn - 2) * (gain - 1)); contact(p, pt, n, pen, MAT.blade[0], mu, 'blade', v); };
  let face = 0; normal(loc.x); const lying = Math.abs(nn.dot(ax)) > 0.8; if (lying && p.pos.y < 0.045) mu = Math.min(mu, 0.5);
  const hold = lying && grip && p.pos.y > 0.02 ? q3.copy(nn).multiplyScalar(-grip * h) : null; rimPoints(p, dir.copy(nn).negate());
  if (lying) { // appui de surface : la face de la rondelle échantillonnée sur deux couronnes
    const k = (nn.dot(ax) > 0 ? -1 : 1) * PUCK.h / 2; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 4, r = i < 8 ? PUCK.r : PUCK.r / 2; area[i].copy(p.pos).addScaledVector(ax, k).addScaledVector(e1, Math.cos(a) * r).addScaledVector(e2, Math.sin(a) * r); }
  }
  for (const pt of lying ? area : sup) { loc.copy(pt).applyMatrix4(inv); if (loc.x < 0 || loc.x > L || loc.y < 0 || loc.y > H) continue; const pen = th - s * (loc.z - bend(loc.x)); if (pen <= 0) continue; add(pt, normal(loc.x, lying), pen, loc.x, loc.y, loc.z); face++; }
  if (face) { if (hold) p.vel.add(hold); return; }
  for (let i = 0; i <= 12; i++) for (const y of [0, H / 2, H]) {
    const x = L * i / 12, zz = bend(x); wa.set(x, y, zz).applyMatrix4(M1); d.subVectors(wa, p.pos); const a = d.dot(ax), ha = PUCK.h / 2 + th - Math.abs(a); if (ha <= 0) continue;
    u.copy(d).addScaledVector(ax, -a); const rho = u.length(), hr = PUCK.r + th - rho; if (hr <= 0) continue;
    if (Math.abs(nn.dot(ax)) > 0.8 && Math.abs(a) > PUCK.h * 0.18 && rho > PUCK.r * 0.8) continue; // lame à plat : l'arête arrondie glisse dessous
    if (hr < ha || rho > PUCK.r) q.copy(u).divideScalar(-(rho || 1)); else q.copy(ax).multiplyScalar(-(Math.sign(a) || 1));
    add(wa, q, Math.min(ha, hr), x, y, zz);
  }
}

const vr = V(), jv = V(), cr = V();
const push = (p, r, j) => { p.vel.add(j); p.L.add(cr.crossVectors(r, j)); };
const velAtR = (p, r) => { invI(p.L, ax, w); return vr.crossVectors(w, r).add(p.vel); };
/** Résolution simultanée des contacts par impulsions séquentielles accumulées. */
function solve(p, on) {
  for (let i = 0; i < nc; i++) { const c = pool[i]; c.rn.crossVectors(c.r, c.n); c.kn = 1 + c.rn.dot(invI(c.rn, ax, w)); const vn = velAtR(p, c.r).sub(c.vs).dot(c.n); c.v0 = -vn; c.goal = vn < -0.45 ? -c.e * vn : 0; }
  for (let it = 0; it < 10; it++) for (let i = 0; i < nc; i++) {
    const c = pool[i]; let v = velAtR(p, c.r).sub(c.vs); const vn = v.dot(c.n), old = c.jn; c.jn = Math.max(0, old + (c.goal - vn) / c.kn); push(p, c.r, jv.copy(c.n).multiplyScalar(c.jn - old));
    v = velAtR(p, c.r).sub(c.vs); v.addScaledVector(c.n, -v.dot(c.n)); const vt = v.length(); if (vt < 1e-7) continue; t.copy(v).divideScalar(vt); u.crossVectors(c.r, t); const kt = 1 + u.dot(invI(u, ax, w));
    jv.copy(c.jt).addScaledVector(t, -vt / kt); const lim = c.mu * c.jn, l = jv.length(); if (l > lim) jv.multiplyScalar(lim / l); t.subVectors(jv, c.jt); c.jt.copy(jv); push(p, c.r, t);
  }
  // correction de position, sans créer de vitesse
  q.set(0, 0, 0); for (let i = 0; i < nc; i++) { const c = pool[i], k = c.pen - 0.0004 - q.dot(c.n); if (k > 0) q.addScaledVector(c.n, k * (c.kind === 'ice' ? 1 : 0.7)); } p.pos.add(q);
  for (let i = 0; i < nc; i++) { const c = pool[i]; if (c.jn > 0) on(c.kind, Math.max(0, c.v0), c.ref); }
}

const dq = new THREE.Quaternion(), A1 = V(), B1 = V(), N1 = V();
function integrate(p, h) {
  const v = p.vel, s = v.length(); v.y -= G * h; axis(p, ax);
  if (s > 0.5) { const c = Math.abs(v.dot(ax)) / s, area = Math.PI * PUCK.r ** 2 * c + 2 * PUCK.r * PUCK.h * Math.sqrt(Math.max(0, 1 - c * c)); v.multiplyScalar(1 - Math.min(0.2, 0.5 * 1.29 * (0.6 + 0.5 * c) * area * s / PUCK.m * h)); }
  // rotation libre exacte d'un corps axisymétrique : rotation propre, puis précession autour de L
  p.L.multiplyScalar(1 - 0.08 * h); p.q.premultiply(dq.setFromAxisAngle(ax, p.L.dot(ax) * (1 / IA - 1 / IT) * h)); const l = p.L.length();
  if (l > 1e-9) p.q.premultiply(dq.setFromAxisAngle(t.copy(p.L).divideScalar(l), l / IT * h)); p.q.normalize();
  p.pos.addScaledVector(v, h); axis(p, ax);
}
function world(p) {
  if (p.pos.y < 0.05) for (const pt of rimPoints(p, dir.set(0, -1, 0))) if (pt.y < 0.0005) contact(p, pt, N1.set(0, 1, 0), -pt.y, ...MAT.ice, 'ice');
  const sd = rinkSDF(p.pos.x, p.pos.z, N1);
  if (sd > -0.05) { dir.copy(N1); q2.copy(N1).negate(); for (const pt of rimPoints(p, dir)) { const pen = sd + (pt.x - p.pos.x) * N1.x + (pt.z - p.pos.z) * N1.z; if (pen > 0) contact(p, pt, q2, pen, ...MAT.board, p.pos.y > 1.07 ? 'glass' : 'board'); } }
  const sg = Math.sign(p.pos.z) || 1, g = sg * RINK.goal;
  if (!p.inNet && Math.abs(p.pos.z - g) < 0.1 && Math.abs(p.pos.x) < NET.hw + 0.2 && p.pos.y < NET.h + 0.2) {
    const x = NET.hw + NET.post, y = NET.h + NET.post; for (const s of [-1, 1]) capsule(p, A1.set(s * x, 0, g), B1.set(s * x, y, g), NET.post, ...MAT.post, 'post'); capsule(p, A1.set(-x, y, g), B1.set(x, y, g), NET.post, ...MAT.post, 'post');
  }
}
const q2 = V(), q3 = V();
function cage(p, prev, h, on) {
  const v = p.vel, sg = Math.sign(p.pos.z) || 1, g = RINK.goal;
  if (p.inNet) { // les mailles absorbent
    const k = p.inNet, z = p.pos.z * k, dz = clamp(z, g + 0.06, g + 0.86); p.pos.y = Math.min(p.pos.y, NET.h - 0.07);
    if (dz !== z) { v.z *= -0.12; v.x *= 0.5; p.pos.z = dz * k; p.L.multiplyScalar(0.6); }
    if (Math.abs(p.pos.x) > NET.hw - 0.055) { p.pos.x = Math.sign(p.pos.x) * (NET.hw - 0.055); v.x *= -0.12; p.L.multiplyScalar(0.6); }
    v.multiplyScalar(1 - 1.5 * h); return;
  }
  const dz = p.pos.z * sg - g, dz0 = prev.z * sg - g;
  if (dz > PUCK.r && dz0 <= PUCK.r) { const f = (PUCK.r - dz0) / (dz - dz0), x = prev.x + (p.pos.x - prev.x) * f, y = prev.y + (p.pos.y - prev.y) * f; if (Math.abs(x) < NET.hw && y < NET.h) { p.inNet = sg; on('goal', sg); return; } }
  const X = NET.hw + 0.07, Y = NET.h + 0.07;
  if (dz > PUCK.r && dz < NET.d && Math.abs(p.pos.x) < X && p.pos.y < Y) {
    const px = X - Math.abs(p.pos.x), pz = NET.d - dz, py = Y - p.pos.y;
    if (py < px && py < pz) { p.pos.y += py; v.y = Math.abs(v.y) * 0.2; } else if (px < pz) { const s = Math.sign(p.pos.x) || 1; p.pos.x = s * X; if (v.x * s < 0) v.x *= -0.2; } else { p.pos.z = sg * (g + NET.d); if (v.z * sg < 0) v.z *= -0.2; }
    on('net', 1);
  }
}

const prev = V();
/**
 * Un sous-pas. o.blade : {M0,M1,fore,gain,scale,mu,grip} (grip : adhérence d'aide, m/s², 0 = physique pure) ; o.bodies(add) déclare des capsules
 * add(A,B,rayon,restitution,friction,vitesse,ref). on(type, force, ref) signale chaque contact.
 */
export function stepPuck(p, h, on = () => {}, o = {}) {
  prev.copy(p.pos); integrate(p, h); nc = 0; world(p);
  if (o.blade) blade(p, h, o.blade);
  if (!p.inNet) o.bodies?.((A, B, r, e, mu, vs, ref) => capsule(p, A, B, r, e, mu, 'body', vs, ref));
  if (nc) solve(p, on);
  if (p.pos.y < 0.05 && Math.abs(ax.y) < 0.97) p.L.multiplyScalar(1 - 0.35 * h); // résistance au roulement sur la tranche
  const s = p.vel.length(); if (s > 50) p.vel.multiplyScalar(50 / s); const l = p.L.length(), lm = IA * 400; if (l > lm) p.L.multiplyScalar(lm / l);
  cage(p, prev, h, on); if (p.pos.y > RINK.glass && rinkSDF(p.pos.x, p.pos.z) > -0.06) on('out', 1);
}
/** Nombre de sous-pas pour qu'aucun objet n'avance de plus de 1,2 cm (3 cm loin de la lame). */
export function substeps(dt, puckSpeed, bladeSpeed = 0) { return clamp(Math.ceil(dt * Math.max(360, puckSpeed / 0.03, bladeSpeed ? (bladeSpeed + puckSpeed) / 0.012 : 0)), 1, 90); }
