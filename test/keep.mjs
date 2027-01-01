// Combien de temps le joueur garde-t-il la rondelle, collée à sa lame, face aux bots ? node test/keep.mjs <niveau>
import * as THREE from 'three';
const ctx = new Proxy({}, { get: () => () => ctx, set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const { Game } = await import('../js/game.js'), dt = 1 / 72, out = {};
for (const level of ['novice', 'junior', 'pro']) { const L = []; for (let r = 0; r < 60; r++) {
  const me = { head: new THREE.Vector3(0, 1.7, 0), vel: new THREE.Vector3(), yaw: 0, blade0: null, blade1: null, fly: 0, fore: -1, gain: 1.9, scale: 1, assist: true }, g = new Game({ roster() {}, sound() {}, haptic() {}, msg() {}, place(p, y) { me.head.set(p.x, 1.7, p.z); me.yaw = y; }, over() {} }), k = g.puck;
  const caps = g.players; g.start({ role: 'att', mode: 'match', level, size: 3, minutes: 3, shoots: 1, net: 1 }); let t = 0, near = 0, T = 0, n = 0;
  for (; n < 72 * 40; n++) { T += dt; if (g.state === 'faceoff') { g.step(dt, me, T); continue; } if (!me.on) { me.on = 1; for (const p of g.players) if (!p.human && !p.goalie) p.pos.set((Math.random() - .5) * 16, 0, -4 - Math.random() * 10); k.holder = null; }
    me.vel.set(Math.sin(T * 1.3) * 2, 0, -1); me.head.addScaledVector(me.vel, dt); me.head.z = Math.max(me.head.z, -14); const b = new THREE.Matrix4().setPosition(me.head.x + .25, 0, me.head.z - 1.1); me.blade0 = null; me.blade1 = b; k.pos.set(me.head.x + .4, .0127, me.head.z - 1.1); k.vel.copy(me.vel); k.last = g.me; g.step(dt, me, T); t += dt;
    if (g.players.some(p => p.team && !p.goalie && Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z) < 2)) near += dt; if (g.state !== 'play' || k.holder || k.last !== g.me) break; }
  L.push(near); } L.sort((a, b) => a - b); out[level] = { pression_mediane_s: +L[30].toFixed(2), moyenne: +(L.reduce((a, b) => a + b) / 60).toFixed(2) }; }
console.log('rondelle gardée sous pression', JSON.stringify(out));
