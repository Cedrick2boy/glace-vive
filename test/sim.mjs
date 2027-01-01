// Matchs simulés en accéléré, sans rendu. node test/sim.mjs <att|def|gar|demo> <match|drill> <niveau> <3|5>
import * as THREE from 'three';
const ctx = new Proxy({}, { get: (o, k) => k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray((h || w) * w * 4) }) : () => ctx, set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => ctx, style: {} }) };
const { Squad } = await import('../js/players.js'), { Game } = await import('../js/game.js');
const [role = 'demo', mode = 'match', level = 'junior', size = '5'] = process.argv.slice(2), ev = {}; let T = 0;
const squad = new Squad(new THREE.Scene(), null), me = { head: new THREE.Vector3(0, 1.7, 0), vel: new THREE.Vector3(), yaw: 0, blade0: null, blade1: null, fly: 0, fore: -1, gain: 1.9, scale: 1, assist: true, glove: null, grip: null };
const g = new Game({ roster: p => squad.roster(p), sound: () => {}, haptic: () => {}, msg: a => { ev[a] = (ev[a] || 0) + 1; }, place: (p, y) => { me.head.set(p.x, 1.7, p.z); me.yaw = y; }, over: () => {} });
g.start({ role: role === 'demo' ? null : role, mode, level, size: +size, minutes: 3, shoots: 1, net: +(process.argv[6] || 1) }); const dt = 1 / 72, k = g.puck; const gaps = []; let free = 0, play = 0, grabs = 0, was = null, own = [0, 0], cool = 0, far = 0, stuck = 0, mx = 0;
const passes = { joueur: 0, avant: 0, arriere: 0 }, pass0 = g.pass.bind(g); g.pass = (p, o) => { const f = p.team ? 1 : -1; o.human ? passes.joueur++ : (o.pos.z - p.pos.z) * f < -1.5 ? passes.arriere++ : passes.avant++; pass0(p, o); };
const N = mode === 'match' ? 72 * 720 : 72 * 400;
for (let i = 0; i < N && !g.over; i++) {
  T += dt; cool -= dt; const m = g.me; let inp = null;
  if (m) { // robot simple à la place du joueur
    inp = me; const d = new THREE.Vector3().subVectors(k.pos, me.head).setY(0);
    if (m.goalie) { const a = Math.atan2(k.pos.x, Math.max(.3, 27.13 - k.pos.z)), tx = Math.sin(a) * .7; me.head.x += Math.max(-2.2 * dt, Math.min(2.2 * dt, tx - me.head.x)); me.head.z = 26.3; me.fly = !k.holder && k.vel.z > 8 ? Math.min(1, me.fly + dt * 5) : Math.max(0, me.fly - dt * 3); me.glove = new THREE.Vector3(me.head.x - .4, .7, me.head.z - .35); me.grip = new THREE.Vector3(me.head.x + .4, .7, me.head.z - .35); }
    else { const sp = Math.min(mode === 'drill' && role === 'att' ? 0 : 5.5, Math.max(0, d.length() - 1) * 3); d.normalize().multiplyScalar(sp); me.vel.lerp(d, dt * 4); if (g.state === 'play') me.head.addScaledVector(me.vel, dt);
      if (cool < 0 && k.pos.distanceTo(new THREE.Vector3(me.head.x, 0, me.head.z)) < 1.5 && (!k.holder || (k.holder.team === 1 && Math.random() < dt))) { const a = new THREE.Vector3((Math.random() - .5) * 1.8, Math.random(), -27.13); if (me.head.z < -8) g.screenShot(a, 24); else k.vel.set((Math.random() - .5) * 4, 0, -9), k.last = m; cool = 1; } }
  }
  g.step(dt, inp, T); squad.update(g.players, k.pos, false);
  if (g.state === 'play') { play++; if (!k.holder) free++; } if (k.holder && k.holder !== was) grabs++; was = k.holder; if (k.holder && g.state === 'play') gaps.push(Math.hypot(k.pos.x - k.holder.blade.x, k.pos.z - k.holder.blade.z)); if (k.holder) own[k.holder.team]++; if (![k.pos.x, k.pos.z, k.vel.x].every(Number.isFinite)) throw Error('NaN à ' + T); mx = Math.max(mx, k.vel.length());
  if (g.state === 'play' && !k.holder && k.vel.length() < .3) { stuck += dt; far = Math.max(far, stuck); } else stuck = 0;
}
console.log([role, mode, level, size].join(' '), JSON.stringify({ T: Math.round(T), score: g.score, tirsIA: g.aiShots, own: own.map(v => Math.round(v * dt)), libre: Math.round(free / play * 100) + ' %', prises: grabs, passes, ecart_cm: [.5, .9, .99].map(q => Math.round(100 * (gaps.sort((a, b) => a - b)[Math.floor(gaps.length * q)] || 0))), immobile: +far.toFixed(1), vmax: +mx.toFixed(0), stats: g.stats, ev }));
