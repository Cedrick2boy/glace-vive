import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solvePivot, stanceFrame, Calibrator, TwoHands } from '../js/stick.js';
import { stepPuck, substeps, makePuck, layFlat, spinOf, rinkSDF, PUCK } from '../js/physics.js';

const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5; })();
const heelTrue = new THREE.Vector3(0.04, -0.07, -1.12);
function pivotPose(i, noise = 0) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9 + 0.35 * Math.sin(i / 9), 0.2 * Math.cos(i / 13), 0.35 * Math.cos(i / 9)));
  const c = new THREE.Vector3(0.3, 0.02, -0.6);
  return { q, p: c.sub(heelTrue.clone().applyQuaternion(q)).add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(noise)) };
}
test('pivot : retrouve le talon à moins de 5 mm malgré le bruit', () => {
  const r = solvePivot(Array.from({ length: 400 }, (_, i) => pivotPose(i, 0.004)));
  assert.ok(r.ok, r.why); assert.ok(r.heel.distanceTo(heelTrue) < 0.005, `${r.heel.distanceTo(heelTrue)}`);
  assert.ok(Math.abs(r.floorY - 0.02) < 0.005);
});
test('pivot : refuse un bâton immobile ou un talon qui glisse', () => {
  assert.equal(solvePivot(Array.from({ length: 200 }, () => pivotPose(0, 0.002))).ok, false);
  assert.equal(solvePivot(Array.from({ length: 200 }, (_, i) => { const s = pivotPose(i); s.p.x += i * 0.003 * Math.sin(i); return s; })).ok, false);
});
test('pose : la lame est à plat, talon au sol', () => {
  const pose = pivotPose(0), m = stanceFrame(pose, heelTrue);
  const w = new THREE.Matrix4().compose(pose.p, pose.q, new THREE.Vector3(1, 1, 1)).multiply(m);
  const y = new THREE.Vector3(0, 1, 0).transformDirection(w); assert.ok(y.y > 0.999);
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixPosition(w).y - 0.02) < 1e-6);
});
test('assistant complet, mains libres, choisit la bonne manette', () => {
  const c = new Calibrator(true), still = { p: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion() };
  for (let i = 0; i < 90 * 20 && c.phase !== 'done'; i++) c.update(1 / 90, { right: still, left: pivotPose(c.phase === 'pivot' ? i : 0, 0.002) });
  assert.equal(c.phase, 'done'); assert.equal(c.result.hand, 'left');
});

const at = (x, y, z, rx = 0) => new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z);
const BL = (M0, M1, o) => ({ M0, M1, fore: -1, gain: 1, scale: 1, ...o });
function shot(speed, tilt, gain = 1) {
  const p = makePuck(); p.pos.set(0.15, PUCK.h / 2, 0); let z = 0.4, hits = 0, vy = 0; const T = 0.4 / speed + 0.02, h = Math.min(1 / 360, 0.012 / (2 * speed));
  for (let i = 0; i < T / h; i++) { const nz = z - speed * h; stepPuck(p, h, e => { if (e === 'blade') hits++; }, { blade: BL(at(0, 0, z, tilt), at(0, 0, nz, tilt), { gain }) }); z = nz; vy = Math.max(vy, p.vel.y); }
  return { p, hits, vy };
}
test('lame : aucune traversée de 1 à 35 m/s', () => { for (const s of [1, 5, 12, 20, 35]) { const r = shot(s, 0); assert.ok(r.hits > 0, `${s} m/s`); assert.ok(r.p.vel.z < -s * 0.75, `${s}: ${r.p.vel.z}`); } });
test('lame ouverte : la rondelle lève ; fermée : elle reste basse', () => { const o = shot(12, 0.45).vy, f = shot(12, -0.3).vy; assert.ok(o > f + 1.5, `${o} ${f}`); });
test('glace : freinage de Coulomb, µ = 0,07', () => { const p = makePuck(); p.vel.set(5, 0, 0); for (let i = 0; i < 360; i++) stepPuck(p, 1 / 360); assert.ok(Math.abs(p.vel.x - (5 - 0.07 * 9.81)) < 0.12, `${p.vel.x}`); assert.ok(Math.abs(p.pos.y - PUCK.h / 2) < 0.002); });
test('gyroscope : la rotation stabilise la rondelle en vol', () => {
  const fly = spin => { const p = makePuck(); p.pos.set(0, 1.5, 0); layFlat(p, spin); p.vel.set(0, 3, -15); p.L.x += 0.0008; let m = 0; for (let i = 0; i < 180; i++) { stepPuck(p, 1 / 360); m = Math.max(m, new THREE.Vector3(0, 1, 0).angleTo(new THREE.Vector3(0, 1, 0).applyQuaternion(p.q))); } return m; };
  assert.ok(fly(100) < 0.1, `${fly(100)}`); assert.ok(fly(0) > 0.7, `${fly(0)}`);
});
test('sur la tranche : elle roule loin en ralentissant', () => {
  const p = makePuck(); p.q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2 - 0.02); p.pos.set(0, PUCK.r, 0); p.vel.set(0, 0, -2); let far = 0; p.L.set(-0.5 * PUCK.r ** 2 * 2 / PUCK.r, 0, 0);
  for (let i = 0; i < 360 * 8; i++) { stepPuck(p, 1 / 360); assert.ok(p.vel.length() < 2.1); far = Math.max(far, -p.pos.z); }
  assert.ok(far > 1.5, `${far}`); assert.ok(p.vel.length() < 1);
});
test('trop penchée, elle bascule et se couche à plat', () => { const p = makePuck(); p.q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2 - 0.5); p.pos.set(0, 0.05, 0); for (let i = 0; i < 1080; i++) stepPuck(p, 1 / 360); assert.ok(Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(p.q).y) > 0.999); assert.ok(p.vel.length() < 0.02); });
// lame à plat, face vers le haut (rotation -90° : Z local vers le haut), déplacée dans l'espace
const flat = (x, y, z) => new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, z);
function carry(path, mu, T, p, grip = 0) { const h = 1 / 720; let M = flat(...path(0)); for (let i = 1; i <= T / h; i++) { const N = flat(...path(i * h)); stepPuck(p, h, () => {}, { blade: BL(M, N, { mu, grip }) }); M = N; } return M; }
test('ramasser et porter la rondelle sur la lame, comme un Michigan', () => {
  const p = makePuck(); p.pos.set(0.15, PUCK.h / 2, 0); // glisse la lame dessous, puis lève et déplace en douceur
  const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, path = side => t => [0, 0.005 + 0.8 * ease(t - 0.4), 0.13 - 0.1 * ease(t / 0.1) - side * ease(t - 1.5)];
  carry(path(0), 0.5, 1.5, p); assert.ok(p.pos.y > 0.75, `réaliste ${p.pos.y}`);
  const a = makePuck(); a.pos.copy(new THREE.Vector3(0.15, PUCK.h / 2, 0)); carry(path(0.9), 0.75, 2.6, a, 14); assert.ok(a.pos.y > 0.75, `assisté ${a.pos.y}`); assert.ok(a.pos.z < -0.7);
});
test('jonglage : la rondelle rebondit sur la lame', () => { const p = makePuck(); p.pos.set(0.15, 1.2, -0.0375); let up = 0, z = 1; const h = 1 / 720; for (let i = 0; i < 720 * .5; i++) { const y = i * h < .25 ? 1 : 1 + .08 * Math.sin(Math.min(Math.PI / 2, (i * h - .25) * 20)); stepPuck(p, h, () => {}, { blade: BL(flat(0, z, 0), flat(0, y, 0)) }); z = y; up = Math.max(up, p.vel.y); } assert.ok(up > 1, `${up}`); });
test('entre les jambes : passe au centre, bloquée sur un patin', () => { const go = x => { const p = makePuck(); p.pos.set(x, PUCK.h / 2, 1); p.vel.set(0, 0, -6); const L = [-1, 1].map(s => [new THREE.Vector3(s * .17, .06, 0), new THREE.Vector3(s * .11, .84, 0)]); for (let i = 0; i < 180; i++) stepPuck(p, 1 / 360, () => {}, { bodies: a => L.forEach(l => a(...l, .07, .2, .3, null, 0)) }); return p.pos.z; }; assert.ok(go(0) < -1); assert.ok(go(.17) > 0); });
test('but valide, tir à côté refusé, bandes étanches, aucune valeur invalide', () => {
  const fire = (x, y) => { const p = makePuck(); p.pos.set(x, y, -20); p.vel.set(0, 1, -30); let g = 0; for (let i = 0; i < 1200; i++) stepPuck(p, 1 / 1200, e => { if (e === 'goal') g++; }); return g; };
  assert.equal(fire(0.3, 0.5), 1); assert.equal(fire(1.4, 0.5), 0); assert.equal(fire(0, 1.6), 0);
  const p = makePuck(); p.vel.set(31, 4, 27); layFlat(p, 80); for (let i = 0; i < 12000; i++) { stepPuck(p, 1 / 1200); assert.ok(rinkSDF(p.pos.x, p.pos.z) <= 0.01); assert.ok(Number.isFinite(spinOf(p).length())); }
});

test('deux manettes : la main du bas dirige la lame, la torsion l’ouvre, une perte de suivi ne casse rien', () => {
  const T = new TwoHands(), M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.7, .2, .4)), top = new THREE.Vector3(-.1, 1.05, -.2), low = new THREE.Vector3(.15, .72, -.5), pos = () => new THREE.Vector3().setFromMatrixPosition(M), up = () => new THREE.Vector3(0, 1, 0).transformDirection(M);
  assert.ok(T.update({ left: { p: top, q }, right: { p: low, q } }, true, M)); assert.equal(T.top, 'left'); assert.ok(Math.abs(pos().y) < .001); assert.ok(up().y > .999); const x0 = pos();
  T.update({ left: { p: top, q }, right: { p: low, q } }, false, M); assert.ok(pos().distanceTo(x0) < 1e-6); assert.ok(up().y > .999);
  T.update({ left: { p: top, q }, right: { p: low.clone().add(new THREE.Vector3(.15, 0, 0)), q } }, false, M); assert.ok(pos().x > x0.x + .2, 'la main du bas déplace la lame');
  const d = low.clone().sub(top).normalize(), tw = new THREE.Quaternion().setFromAxisAngle(d, .5).multiply(q); T.update({ left: { p: top, q: tw }, right: { p: low, q } }, false, M); assert.ok(pos().distanceTo(x0) < 1e-6); assert.ok(up().y < .97, 'lame ouverte');
  T.update({ left: { p: top, q }, right: { p: low, q } }, false, M); assert.ok(T.update({ left: { p: top, q } }, false, M)); assert.ok(pos().distanceTo(x0) < 1e-6);
  const H = new TwoHands(); assert.ok(H.update({ left: { p: top, q }, right: { p: low } }, true, M)); assert.ok(pos().distanceTo(x0) < 1e-6);
});
