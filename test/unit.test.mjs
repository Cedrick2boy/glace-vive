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

const duoPose = () => ({ q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-.7, .2, .4)), top: new THREE.Vector3(-.1, 1.05, -.2), low: new THREE.Vector3(.15, .72, -.5) });
const settle = (T, pts, M, n = 90, lift = 0) => { for (let i = 0; i < n; i++) assert.ok(T.update(pts, false, M, 1 / 72, lift)); return new THREE.Vector3().setFromMatrixPosition(M); };
test('deux manettes : la main du bas dirige, la torsion ouvre, une perte de suivi ne casse rien', () => {
  const T = new TwoHands(), M = new THREE.Matrix4(), { q, top, low } = duoPose(), up = () => new THREE.Vector3(0, 1, 0).transformDirection(M).y, P = (l = low, qt = q) => ({ left: { p: top, q: qt }, right: { p: l, q } });
  T.update(P(), true, M); assert.equal(T.top, 'left'); const x0 = settle(T, P(), M); assert.ok(Math.abs(x0.y) < .001); assert.ok(up() > .999);
  assert.ok(settle(T, P(low.clone().add(new THREE.Vector3(.15, 0, 0))), M).x > x0.x + .2);
  const d = low.clone().sub(top).normalize(); assert.ok(settle(T, P(low, new THREE.Quaternion().setFromAxisAngle(d, .5).multiply(q)), M).distanceTo(x0) < .002); assert.ok(up() < .97);
  settle(T, P(), M); for (const w of ['left', 'right']) assert.ok(settle(T, { [w]: P()[w] }, M, 5).distanceTo(x0) < .01, w);
});
test('bâton rigide : longueur et angle manche-lame constants, réglage conservé', () => {
  const T = new TwoHands(), M = new THREE.Matrix4(), { q, top, low } = duoPose(); T.update({ left: { p: top, q }, right: { p: low, q } }, true, M);
  const shape = () => T.topP.clone().applyMatrix4(M.clone().invert()), s0 = shape(); assert.ok(s0.length() > 1.2);
  for (let i = 0; i < 400; i++) { const r = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(i / 20), Math.cos(i / 31) * 2, Math.sin(i / 17))), t = top.clone().add(new THREE.Vector3(Math.sin(i / 9) * .3, Math.cos(i / 11) * .3, 0)), g = .3 + .25 * Math.sin(i / 7); T.update({ left: { p: t, q: r.clone().multiply(q) }, right: { p: low.clone().sub(top).setLength(g).applyQuaternion(r).add(t), q } }, false, M); assert.ok(shape().distanceTo(s0) < 1e-6, `image ${i}`); }
  const U = new TwoHands({ top: T.top, ref: T.ref, topY: T.topY, slope: T.slope, dirB: T.dirB.toArray(), dirL: T.dirL.toArray(), roll: T.roll.toArray() }); assert.ok(U.ready); U.update({ left: { p: top, q }, right: { p: low, q } }, false, M); assert.ok(shape().length() > 0 && Math.abs(M.elements[13]) < .001);
});
test('mains immobiles : le bout du bâton ne tremble pas ; geste vif : il suit', () => {
  const T = new TwoHands(), M = new THREE.Matrix4(), { q, top, low } = duoPose(), j = p => p.clone().add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(.002)); T.update({ left: { p: top, q }, right: { p: low, q } }, true, M); settle(T, { left: { p: top, q }, right: { p: low, q } }, M);
  const c = new THREE.Vector3().setFromMatrixPosition(M); let brut = 0, net = 0; const len = T.length(0);
  for (let i = 0; i < 300; i++) { const a = j(top), b = j(low); T.update({ left: { p: a, q }, right: { p: b, q } }, false, M); net = Math.max(net, new THREE.Vector3().setFromMatrixPosition(M).distanceTo(c)); brut = Math.max(brut, b.clone().sub(a).setLength(len).add(a).distanceTo(c)); }
  console.log(`tremblement max : ${(brut * 1000).toFixed(1)} mm brut, ${(net * 1000).toFixed(1)} mm filtré`); assert.ok(net < brut * .6);
  let lag = 0; for (let i = 0; i < 30; i++) { const r = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i / 72 * 8), b = low.clone().sub(top).applyQuaternion(r).add(top); T.update({ left: { p: top, q: r.clone().multiply(q) }, right: { p: b, q } }, false, M); lag = Math.max(lag, T.q.angleTo(r.clone().multiply(q).multiply(T.roll))); } console.log(`retard sur un tir : ${(lag / 8 * 1000).toFixed(1)} ms`); assert.ok(lag / 8 < .006);
});

test('qualité adaptative : descend quand ça rame, reste nette quand ça tourne, retient le casque lent', async () => {
  const { Quality } = await import('../js/gfx.js'); let ratio = 2, rate = 90; const mem = {}; globalThis.localStorage ??= { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } }; globalThis.devicePixelRatio = 2;
  const ses = { get frameRate() { return rate; }, supportedFrameRates: [72, 90], updateTargetFrameRate: async r => { rate = r; } }, r = { getPixelRatio: () => ratio, setPixelRatio: v => { ratio = v; }, xr: { setFoveation() {}, getSession: () => ses } }, levels = [], run = (Q, fps, s) => { for (let i = 0; i < fps * s; i++) Q.tick(1 / fps); };
  const A = new Quality(r, l => levels.push(l)); A.start(false, 'auto'); run(A, 60, 30); assert.equal(ratio, 2); assert.equal(A.level, 3); run(A, 30, 60); assert.equal(ratio, 1); assert.equal(A.level, 1);
  const B = new Quality(r, () => {}); B.start(true, 'auto'); run(B, 90, 30); assert.equal(B.level, 3); run(B, 70, 5); assert.equal(rate, 72); assert.equal(B.level, 3); run(B, 72, 20); assert.equal(B.level, 3); run(B, 40, 20); assert.equal(B.level, 1);
  const C = new Quality(r, () => {}); C.start(true, 'auto'); assert.equal(C.level, 1); C.start(true, 'beau'); run(C, 30, 20); assert.equal(C.level, 3);
});

test('un bot ne capte la rondelle que palette dessus, après un instant, et jamais celle que le joueur contrôle', async () => {
  const c = new Proxy({}, { get: () => () => c, set: () => true }); globalThis.document ??= { createElement: () => ({ getContext: () => c }) }; const { Game } = await import('../js/game.js'), g = new Game({ roster() {}, sound() {}, haptic() {}, msg() {}, place() {}, over() {} }), dt = 1 / 72;
  g.start({ role: 'att', mode: 'match', level: 'junior', size: 3, minutes: 3, shoots: 1, net: 1 }); g.state = 'play'; g.contest = 0; g.dt = dt; const k = g.puck, b = g.players.find(p => p.team === 1 && !p.goalie), put = (d, vx = 0) => { k.holder = null; k.last = null; b.cool = b.stun = b.ctl = 0; b.vel.set(0, 0, 0); b.blade.set(3, 0, 3); k.pos.set(3 + d, .0127, 3); k.vel.set(vx, 0, 0); }, tries = (n, d, vx) => { put(d, vx); for (let i = 0; i < n; i++) g.pickup(b); return k.holder === b; };
  assert.ok(!tries(200, .4), 'hors de portée'); assert.ok(!tries(5, .1), 'pas instantané'); assert.ok(tries(40, .1), 'finit par la maîtriser');
  let clean = 0; for (let i = 0; i < 400; i++) clean += tries(40, .1, 16); assert.ok(clean > 20 && clean < 240, `rondelle vive captée ${clean} fois sur 400`);
  put(.1); k.last = g.me; g.me.blade.copy(k.pos); for (let i = 0; i < 400; i++) g.pickup(b); assert.equal(k.holder, null);
});

test('rondelle jamais attachée à la palette : elle glisse entre les touches, et le joueur peut la prendre', async () => {
  const { Game } = await import('../js/game.js'), g = new Game({ roster() {}, sound() {}, haptic() {}, msg() {}, place() {}, over() {} }), dt = 1 / 72; g.start({ role: null, mode: 'match', level: 'junior', size: 3, minutes: 3, shoots: 1, net: 1 }); g.state = 'play'; g.contest = 0; const k = g.puck, b = g.players.find(p => p.team === 1 && !p.goalie);
  for (const p of g.players) if (p !== b) p.pos.set(12, 0, -20); k.pos.copy(b.blade).setY(.0127); k.vel.set(0, 0, 0); k.holder = b; b.beat = 0; let touches = 0, free = 0, far = 0, n = 0; const v = k.vel.clone();
  for (let i = 0; i < 72 * 3 && k.holder === b; i++) { v.copy(k.vel); g.dt = dt; g.time = (i + 1) * dt; g.move(b, b.pos.x, 20, dt, 5); g.dribble(b, dt); v.distanceTo(k.vel) > .2 ? touches++ : free++; g.physics(dt, null); far = Math.max(far, Math.hypot(k.pos.x - b.blade.x, k.pos.z - b.blade.z)); n++; }
  assert.ok(n > 150, `gardée ${n} images`); assert.ok(touches >= 4 && free > touches * 5, `${touches} touches, ${free} images libres`); assert.ok(far > .08 && far < .7, `écart max ${far}`);
});

test('bâton à saisir : pris, rigide, lâché il se couche sur la glace, puis ramassé', async () => {
  const T = await import('three'), { GrabStick } = await import('../js/grab.js'), g = new GrabStick(null), M = new T.Matrix4(), head = new T.Vector3(0, 1.7, 0), dt = 1 / 72, q = () => new T.Quaternion();
  const run = (n, pts) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...g.update(dt, pts, M, 0, head, 0, true)); return ev; }; g.serve(head, 0); const at = s => g.topW.clone().lerp(new T.Vector3().setFromMatrixPosition(g.blade), s / g.L); run(1, {});
  const a = { p: at(.08), q: q(), grip: 0 }, b = { p: at(.55), q: q(), grip: 0 }; run(5, { left: a, right: b }); assert.equal(g.count, 0, 'sans serrer, rien'); a.grip = b.grip = 1; run(40, { left: a, right: b }); assert.equal(g.count, 2); assert.equal(g.top, 'left'); assert.ok(Math.abs(g.blade.elements[13]) < .03, 'lame sur la glace'); assert.ok(g.blade.elements[5] > .97, 'lame droite');
  b.p.x += .2; run(40, { left: a, right: b }); assert.ok(g.blade.elements[12] > .2, 'la main du bas dirige'); assert.ok(Math.abs(at(0).distanceTo(new T.Vector3().setFromMatrixPosition(g.blade)) - g.L) < 1e-6, 'rigide');
  b.grip = 0; run(20, { left: a, right: b }); assert.equal(g.count, 1, 'une main suffit'); a.grip = 0; assert.ok(run(20, { left: a, right: b }).includes('drop')); const ev = run(72 * 4, { left: a, right: b }); assert.ok(ev.includes('land')); const h = new T.Vector3().setFromMatrixPosition(g.blade);
  assert.ok(g.topW.y < .05 && h.y < .05 && g.topW.y > 0 && h.y > 0, `couché ${g.topW.y} ${h.y}`); const still = g.topW.clone(); run(72, {}); assert.ok(still.distanceTo(g.topW) < 1e-3, 'immobile');
  const c = { p: at(.3).setY(.55), q: q(), grip: 0 }; run(3, { left: c }); c.grip = 1; run(30, { left: c }); assert.equal(g.count, 1, 'ramassé'); assert.ok(at(.3).distanceTo(c.p) < .06); c.grip = 0; run(200, { left: c }); assert.equal(g.count, 0);
  a.p.set(-.1, 1.05, -.2); b.p.set(.1, .72, -.5); a.grip = b.grip = 1; head.set(8, 1.7, 8); a.p.x += 8; b.p.x += 8; run(72, { left: a, right: b }); assert.equal(g.count, 2, 'rappelé');
  // lancé fort contre la bande : reste dans la patinoire, sans valeur invalide
  for (let i = 0; i < 20; i++) { g.held = {}; g.mode = 'free'; g.sleep = 0; g.p.set(12, 1.2, i); g.v.set(12, 3, i - 10); g.w.set(i, 8, -6); run(400, {}); assert.ok(Number.isFinite(g.p.x) && Math.abs(g.p.x) < 15.5 && g.p.y < .1 && g.p.y > -.02, `${g.p.toArray()}`); }
});

const match = async (size = 3) => { const { Game } = await import('../js/game.js'), ev = [], g = new Game({ roster() {}, sound() {}, haptic() {}, msg: a => ev.push(a), place() {}, over() {} }); g.start({ role: 'att', mode: 'match', level: 'junior', size, minutes: 3, shoots: 1, net: 1 }); g.state = 'play'; for (const p of g.players) p.pos.set(p.goalie ? 0 : 9, 0, p.goalie ? (p.team ? -26 : 26) : 15); return { g, ev, k: g.puck, foe: g.players.find(p => p.team && !p.goalie), mate: g.players.find(p => !p.team && !p.goalie && !p.human) }; };
test('dégagement : lancé avant la ligne rouge et adversaire premier, sinon pas de sifflet', async () => {
  const go = async f => { const m = await match(), { g, k } = m; g.me.pos.set(0, 0, 3); m.foe.pos.set(-5, 0, -20); k.pos.set(-6, .0127, 3); g.touched(g.me); f?.(m); k.pos.z = -27; g.rules(.01); k.pos.z = -27.3; g.rules(.01); return [g.state, m.ev.at(-1)]; };
  assert.deepEqual(await go(), ['dead', 'Dégagement refusé']);
  assert.equal((await go(({ g, k }) => { k.pos.z = -.5; g.touched(g.me); }))[0], 'play', 'corps derrière la ligne, rondelle devant : permis');
  assert.equal((await go(({ g, k, mate }) => { k.pos.z = -4; g.touched(mate); }))[0], 'play', 'déviée par un allié passé la ligne');
  assert.equal((await go(({ g, k, foe }) => { k.pos.z = -10; g.touched(foe); }))[0], 'play', "touchée par l'adversaire");
  assert.deepEqual(await go(({ mate }) => mate.pos.set(-6, 0, -25)), ['play', 'Dégagement annulé']);
});
test('passe : le joueur devant est servi avant un bot derrière ; pas de passe hors-jeu', async () => {
  const { g, k, foe, mate } = await match(5), back = g.players.find(p => !p.team && p.role === 'LD'), c = g.players.find(p => !p.team && p.role === 'LW'), mates = [g.me, back]; for (const p of g.players) if (p.team) p.pos.set(12, 0, 25);
  c.pos.set(0, 0, 8); k.pos.set(0, 0, 7); back.pos.set(3, 0, 15); g.me.pos.set(-4, 0, 0); assert.equal(g.choosePass(c, mates, 9)[0], g.me); assert.equal(g.choosePass(c, mates, 1)[0], g.me);
  g.me.pos.set(-4, 0, -12); assert.equal(g.choosePass(c, mates, 9)[0], null, 'hors-jeu : il garde la rondelle'); assert.equal(g.choosePass(c, mates, 1)[0], back, 'pressé, sans option devant');
});
