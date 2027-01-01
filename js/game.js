// Match : règles, IA des patineurs et des gardiens, entraînements par poste.
// Repère d'équipe : u = vers le but adverse, w = vers la droite du joueur. L'équipe 0 (joueur) attaque vers -z.
import * as THREE from 'three';
import { RINK, NET, PUCK, stepPuck, substeps, makePuck, layFlat, rinkSDF, setNet } from './physics.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const fwd = t => t ? 1 : -1, U = (t, z) => z * fwd(t), W = (t, x) => -x * fwd(t), Xw = (t, w) => -w * fwd(t), Zu = (t, u) => u * fwd(t);
// grab : portée de la palette (m) ; settle : temps pour maîtriser (s) ; soft : vitesse facile à capter (m/s) ; hands : adresse sur une rondelle vive ;
// fumble : pertes de contrôle par seconde sous pression ; poke : rondelles harponnées au joueur par seconde, palette à portée ; beat : temps entre deux touches de rondelle (s)
export const LEVELS = {
  novice: { name: 'Novice', speed: 5.0, steal: .35, react: .44, glove: 2.6, slide: 1.3, shot: 19, err: .34, noise: .36, grab: .2, settle: .3, soft: 5, hands: .45, fumble: .2, poke: .16, beat: .42 },
  junior: { name: 'Junior', speed: 6.3, steal: .7, react: .33, glove: 3.6, slide: 1.8, shot: 25, err: .24, noise: .23, grab: .24, settle: .2, soft: 7, hands: .62, fumble: .1, poke: .32, beat: .36 },
  pro: { name: 'Pro', speed: 7.6, steal: 1.2, react: .22, glove: 5.5, slide: 2.6, shot: 31, err: .16, noise: .17, grab: .28, settle: .11, soft: 9, hands: .8, fumble: .05, poke: .6, beat: .3 }
};
const MARK = { C: 'C', LW: 'RD', RW: 'LD', LD: 'RW', RD: 'LW' };
const n = new THREE.Vector3(), q = new THREE.Vector3(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();
const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), PP = new THREE.Vector3(), QQ = new THREE.Quaternion();

export class Game {
  constructor(hooks) { this.h = hooks; this.players = []; this.puck = Object.assign(makePuck(), { holder: null, last: null }); this.excite = 0; this.lamp = 0; this.score = [0, 0]; }

  mk(team, role, human = false) {
    const p = { team, role, human, goalie: role === 'G', pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: team ? Math.PI : 0, blade: new THREE.Vector3(), bladeL: new THREE.Vector3(.45, 0, -1.05), look: new THREE.Vector3(), phase: rand(6), lean: 0, stun: 0, cool: 0, hold: 0, think: rand(.2), wind: 0, shoots: Math.random() < .4 ? 1 : -1, goal: new THREE.Vector3(), fly: 0, glove: new THREE.Vector3(), block: new THREE.Vector3(), gloveW: new THREE.Vector3(0, -9, 0), blockW: new THREE.Vector3(0, -9, 0), caps: Array.from({ length: 7 }, () => ({ A: new THREE.Vector3(0, -9, 0), B: new THREE.Vector3(0, -9, 0) })), sk: rand(.92, 1.06), wob: rand(6), seen: 0 };
    this.players.push(p); return p;
  }

  /** o : {role:'att'|'def'|'gar'|null, mode:'match'|'drill', size:3|5, level, minutes, shoots} */
  start(o) {
    setNet(o.net || 1); this.o = o; this.lv = LEVELS[o.level]; this.players.length = 0; this.score = [0, 0]; this.aiShots = [0, 0]; this.period = 1; this.clock = (o.minutes || 3) * 60; this.stats = { shots: 0, goals: 0, saves: 0, against: 0, steals: 0, best: 0, tries: 0, wins: 0, passes: 0 }; this.over = false; this.full = this.clock; this.start0 = (this.start0 || 0) + 1; this.lamp = 0; this.call = 0; this.line = '';
    const hr = { att: 'C', def: 'LD', gar: 'G' }[o.role];
    if (o.mode === 'match') { const R = o.size === 5 ? ['C', 'LW', 'RW', 'LD', 'RD', 'G'] : ['C', 'LW', 'LD', 'G']; for (const t of [0, 1]) for (const r of R) this.mk(t, r, t === 0 && r === hr); }
    else if (o.mode === 'solo') this.mk(0, 'C', true);
    else if (o.role === 'att') { this.mk(0, 'C', true); this.mk(0, 'LW'); this.mk(1, 'G'); }
    else if (o.role === 'def') { this.mk(0, 'LD', true); this.mk(0, 'G'); this.mk(1, 'C'); this.mk(1, 'LW'); }
    else { this.mk(0, 'G', true); for (const r of ['C', 'LW', 'RW']) this.mk(1, r); }
    this.me = this.players.find(p => p.human) || null; if (this.me) this.me.shoots = o.shoots;
    this.h.roster(this.players);
    if (o.mode === 'match') this.faceoff(0, 0, '1re période', o.size + ' contre ' + o.size); else if (o.mode === 'solo') this.solo(); else this.nextDrill(true);
  }

  // ---------- mises au jeu ----------
  spot(p, x, z, yaw = p.team ? Math.PI : 0) { p.pos.set(x, 0, z); p.vel.set(0, 0, 0); p.yaw = yaw; p.stun = 0; p.cool = 0; p.hold = 0; p.wind = 0; p.fly = 0; p.bladeL.set(p.shoots * .4, 0, -1); this.toWorld(p, p.bladeL, p.blade); if (p.human) this.h.place(p.pos, yaw); }
  toWorld(p, l, out) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); return out.set(p.pos.x + c * l.x + s * l.z, l.y, p.pos.z - s * l.x + c * l.z); }
  resetPuck(x, y, z) { const k = this.puck; k.pos.set(x, y, z); k.vel.set(0, 0, 0); layFlat(k); k.holder = null; k.inNet = 0; k.last = null; k.dump = null; this.poss = -1; k.frozen = 0; }
  faceoff(x, z, title, sub) {
    this.state = 'faceoff'; this.t = 0; this.lamp = 0; this.resetPuck(x, 1.25, z); this.dot = [x, z];
    for (const p of this.players) {
      const u = U(p.team, z), w = W(p.team, x), at = (du, dw) => this.spot(p, clamp(Xw(p.team, w + dw), -11.6, 11.6), Zu(p.team, clamp(u + du, -25.5, 26)));
      if (p.goalie) this.spot(p, 0, Zu(p.team, -26.2)); else if (p.role === 'C') at(-1.25, 0); else if (p.role === 'LW') at(-1.6, -5); else if (p.role === 'RW') at(-1.6, 5); else if (p.role === 'LD') at(-6.5, this.o.size === 5 ? -2.6 : 1.2); else at(-6.5, 2.6);
    }
    this.h.msg(title || 'Mise au jeu', sub || '', 2.2);
  }
  whistle(title, sub, x, z) { if (this.state !== 'play') return; this.state = 'dead'; this.t = 0; this.next = () => this.faceoff(x, z); this.h.sound('whistle', this.puck.pos, 1); this.h.msg(title, sub, 2.2); if (this.o.mode !== 'match') this.endDrill(false, title); }
  nearDot() { const p = this.puck.pos, z = Math.abs(p.z) > 14 ? Math.sign(p.z) * 21 : Math.abs(p.z) > 3 ? Math.sign(p.z) * 6.1 : 0; return z ? [Math.sign(p.x || 1) * 6.7, z] : [0, 0]; }

  // ---------- solo : seul sur la glace, sans chrono ni sifflet ----------
  solo() { this.clock = 0; this.back = 0; this.line = 'Buts 0'; this.state = 'play'; this.t = 0; this.spot(this.me, 0, -13); this.bring(); this.h.msg('Solo', 'Gâchette droite : ramener la rondelle', 3); }
  /** Dépose une rondelle immobile devant le joueur. */
  bring() {
    const p = this.me; if (this.o.mode !== 'solo' || !p) return; this.back = 0; this.lamp = 0; const x = p.pos.x - Math.sin(p.yaw) * 1.5, z = p.pos.z - Math.cos(p.yaw) * 1.5;
    n.set(x, 0, z); const d = rinkSDF(x, z, q) + .4; if (d > 0) n.addScaledVector(q, -d); this.cage(n, .3); this.resetPuck(n.x, PUCK.h / 2, n.z); this.counted = 0;
  }
  soloEvt(e, f) { const s = this.stats, k = this.puck; if (this.back > 0) return; if (e === 'goal') { s.goals++; this.score[0]++; this.line = `Buts ${s.goals}`; this.lamp = f; this.excite = 1; this.h.sound('net', k.pos, 5); this.h.sound('horn'); this.h.msg('But !', k.speed > 7 ? `${Math.round(k.speed * 3.6)} km/h` : '', 1.6); this.back = 2; } else { this.h.msg('Par-dessus la baie vitrée', '', 1.2); this.back = 1; } }

  // ---------- entraînements ----------
  nextDrill(first) {
    const r = this.o.role, me = this.me; this.t = 0; this.state = 'play'; this.lamp = 0; this.clock = 0; this.dead = 0; this.fired = false; this.shotAt = 0; this.idle = 0; this.poss = -1;
    const s = this.stats;
    if (r === 'att') {
      if (first) this.spot(me, 0, -17.5); const mate = this.players[1], g = this.players[2]; this.spot(g, 0, -26.2); const sd = Math.random() < .5 ? -1 : 1;
      this.spot(mate, sd * 7, me.pos.z - rand(3)); this.resetPuck(mate.blade.x, .02, mate.blade.z); this.puck.holder = mate; mate.hold = 0; mate.pass = rand(1.1, 1.8);
      if (first) this.h.msg('Tirs au but', 'Reçois la passe, puis tire', 3); this.line = `Buts ${s.goals} sur ${s.tries}`;
    } else if (r === 'def') {
      this.spot(me, 0, 10); this.spot(this.players[1], 0, 26.2); const [a, b] = [this.players[2], this.players[3]], sd = Math.random() < .5 ? -1 : 1; this.spot(a, sd * 3, -6); this.spot(b, sd * -4.5, -5); this.resetPuck(a.pos.x, .02, a.pos.z + 1); this.puck.holder = a;
      this.h.msg(first ? 'Deux contre un' : 'Prochaine montée', 'Coupe la passe, bloque le tir', 2.2); this.line = `Arrêts ${s.wins} sur ${s.tries}`;
    } else {
      if (first) this.spot(me, 0, 26); const c = this.players.slice(1), P = [[rand(-1.5, 1.5), 16], [-6, rand(17, 20)], [6, rand(17, 20)]]; c.forEach((p, i) => { this.spot(p, P[i][0], P[i][1]); p.goal.copy(p.pos); });
      const k = c[Math.floor(rand(3))]; this.resetPuck(k.pos.x, .02, k.pos.z + 1); this.puck.holder = k; k.wind = 0; this.drillPass = Math.random() < .45 ? 1 : 0; k.pass = rand(1.4, 2.4);
      if (first) this.h.msg('Barrage de tirs', 'Plie les genoux pour fermer le bas', 3); this.line = `Arrêts ${s.saves} sur ${s.tries}`;
    }
  }
  endDrill(goal, why) {
    if (this.dead) return; this.dead = 1; this.t = 0; this.state = 'dead'; const s = this.stats, r = this.o.role; s.tries++;
    if (r === 'att') { this.h.msg(goal ? 'But !' : why || 'Arrêt', `${s.goals} sur ${s.tries}`, 1.6); }
    else if (r === 'def') { if (!goal) s.wins++; this.h.msg(goal ? 'Ils ont marqué' : 'Bien défendu', `${s.wins} sur ${s.tries}`, 1.6); }
    else { if (!goal) s.saves++; this.h.msg(goal ? 'But accordé' : why || 'Arrêt !', `${s.saves} sur ${s.tries}`, 1.4); }
    this.next = () => this.nextDrill(false);
  }
  drillTick(dt) {
    if (this.o.mode === 'solo') { if (this.back > 0 && (this.back -= dt) <= 0) this.bring(); return; }
    if (this.state !== 'play') return; const r = this.o.role, k = this.puck, sp = k.vel.length();
    if (r === 'att') { const shot = this.fired; if (this.t > 14) this.endDrill(false, 'Trop tard'); else if (shot && !k.holder && this.fired && (k.pos.z < -27.5 || this.time - this.shotAt > 2)) { this.idle = (this.idle || 0) + dt; if (this.idle > .5) { this.idle = 0; this.endDrill(false, 'Raté'); } } else this.idle = 0; }
    else if (r === 'def') { if (k.pos.z < 5 && this.t > 3.5 || this.t > 16 || (k.last && k.last.team === 0 && !k.holder && k.last !== null && this.t > 1 && k.pos.distanceTo(this.players[2].pos) > 3 && k.pos.distanceTo(this.players[3].pos) > 3 && (this.idle = (this.idle || 0) + dt) > 1)) { this.idle = 0; this.stats.steals++; this.endDrill(false); } }
    else if (!k.holder && this.shotAt && this.time - this.shotAt > 1.6 && sp < 6 || this.t > 8) this.endDrill(false);
  }

  // ---------- événements ----------
  evt(e, f) {
    const k = this.puck; if (this.o.mode === 'solo' && (e === 'goal' || e === 'out')) return this.soloEvt(e, f);
    if (e === 'goal') return this.goal(f);
    if (e === 'out') { if (this.state === 'play') { const [x, z] = this.nearDot(); this.whistle('Rondelle hors jeu', '', x, z); } return; }
    if (e === 'net') { if (k.vel.length() > 3) this.h.sound('net', k.pos, 3); return; }
    this.h.sound(e, k.pos, f); if (e === 'post') { this.excite = Math.max(this.excite, .5); if (this.o.role) this.h.msg('Poteau !', '', 1); }
  }
  goal(sg) {
    if (this.state !== 'play') return; const team = sg < 0 ? 0 : 1, k = this.puck, s = this.stats, by = k.shooter; this.lamp = sg; k.holder = null;
    this.h.sound('net', k.pos, 5); this.score[team]++; const mine = team === 0 && this.me && !this.me.goalie && (k.last === this.me || (by === this.me && k.last?.team !== 0)); if (mine) s.goals++; if (team === 1) s.against++;
    this.excite = team === 0 ? 1 : .35; if (team === 0) this.h.sound('horn');
    if (this.o.mode !== 'match') return this.endDrill(true);
    this.state = 'dead'; this.t = 0; this.wait = 4; this.h.msg(team === 0 ? 'But des Carcajous !' : 'But des Bruyants', mine ? `Ton but, ${Math.round((k.speed || 0) * 3.6)} km/h` : by && by.team === team ? 'Marqué par le ' + ({ C: 'centre', LW: 'ailier gauche', RW: 'ailier droit', LD: 'défenseur', RD: 'défenseur' }[by.role] || 'gardien') : '', 3.4);
    this.next = () => this.period > 3 ? this.finish() : this.faceoff(0, 0, 'Mise au jeu', `${this.score[0]} à ${this.score[1]}`);
  }
  finish() { this.over = true; this.state = 'over'; const [a, b] = this.score; this.h.msg(a > b ? 'Victoire !' : a < b ? 'Défaite' : 'Match nul', `${a} à ${b}`, 6); this.h.sound('horn'); this.h.over(); }

  // ---------- boucle ----------
  /** me : {head,yaw,vel,blade0,blade1,scale,fore,gain,assist,glove,fly,grip,tap} en coordonnées monde */
  step(dt, me, time) {
    if (!this.players.length) return; this.time = time; this.dt = dt; this.t += dt; const k = this.puck;
    this.excite = Math.max(0, this.excite - dt * .22);
    if (this.me && me) this.syncHuman(me, dt);
    if (this.state === 'faceoff' && this.t > 2.3) { if (this.t - dt <= 2.3) k.vel.y = -1.5; this.state = 'play'; this.t = 0; this.contest = .3 + this.lv.react * 1.2; k.dump = null; }
    if (this.state === 'dead' && this.t > (this.wait || 2.2)) { this.wait = 0; this.next?.(); }
    if (this.state === 'play') { if (this.o.mode === 'match') this.rules(dt); else this.drillTick(dt); this.contest = Math.max(0, (this.contest || 0) - dt); if (this.call > 0) this.call -= dt; }
    if (this.state !== 'over') for (const p of this.players) if (!p.human) p.goalie ? this.goalieAI(p, dt) : this.skaterAI(p, dt); else if (p.cool > 0) p.cool -= dt;
    this.bodies(dt);
    if (this.state !== 'faceoff') this.physics(dt, me);
    this.speedOut();
  }
  syncHuman(me, dt) {
    const p = this.me; p.vel.lerp(me.vel, .5); p.pos.set(me.head.x, 0, me.head.z); p.yaw = me.yaw; p.look.copy(this.puck.pos); p.empty = !!me.empty; if (me.blade1) p.blade.set(.15, 0, 0).applyMatrix4(me.blade1);
    if (p.goalie) { p.fly = lerp(p.fly, me.fly, 1 - Math.exp(-dt * 16)); p.hasGlove = !!me.glove; if (me.glove) p.gloveW.copy(me.glove); else p.gloveW.set(0, -9, 0); if (me.grip) p.blockW.copy(me.grip); p.headY = me.head.y; }
  }
  physics(dt, me) {
    const k = this.puck, has = this.me && me?.blade0; let near = false, bs = 0;
    if (has) { m0.copy(me.blade0); me.blade0.decompose(P0, Q0, S1); me.blade1.decompose(P1, Q1, S1); S1.set(1, 1, 1); bs = P0.distanceTo(P1) / dt + Q0.angleTo(Q1) / dt * .35; near = k.pos.distanceTo(P1) < 1 + (bs + k.vel.length()) * dt; }
    const N = substeps(dt, k.vel.length(), near ? bs : 0), h = dt / N; let hit = 0, touch = false; const on = (e, f, ref) => { if (e === 'blade') { touch = true; hit = Math.max(hit, f); } else if (e === 'body') this.bodyHit(ref, f); else if (f > .6 || e === 'goal' || e === 'net' || e === 'out') this.evt(e, f); };
    for (let i = 0; i < N; i++) {
      if (has) { PP.lerpVectors(P0, P1, (i + 1) / N); QQ.slerpQuaternions(Q0, Q1, (i + 1) / N); m1.compose(PP, QQ, S1); }
      stepPuck(k, h, on, { blade: near && !k.inNet ? { M0: m0, M1: m1, fore: me.fore, gain: me.gain, scale: me.scale, mu: me.assist ? .75 : .5, grip: me.assist ? 14 : 0 } : null, bodies: add => this.hits(add) });
      if (touch && k.holder) this.strip(k.holder, this.me);
      if (near && me.assist && !k.holder && !k.inNet) this.cradle(m1, me, h);
      if (has) m0.copy(m1);
    }
    if (touch) { this.touched(this.me); this.poss = 0; if (this.me.goalie && hit > 5) this.saved(this.me, hit); }
    if (hit > .15) this.h.haptic(clamp(.12 + hit / 14, 0, 1), 20 + hit * 5, 'stick'); if (hit > .5) this.h.sound('stick', k.pos, hit);
    if (hit > .2 && k.vel.length() > 7 && this.me && !this.me.goalie) { const sp = k.vel.length(); k.speed = sp; this.fired = true; this.shotAt = this.time; k.shooter = this.me; if (k.vel.z < -5) { this.stats.best = Math.max(this.stats.best, sp); this.h.speed?.(sp * 3.6); if (this.onNet(1) && !this.counted) { this.stats.shots++; this.counted = 1; } } } else if (k.vel.length() < 4) this.counted = 0;
  }
  /** Aide au contrôle : amortit doucement la rondelle posée contre une lame lente. */
  cradle(m, me, h) {
    const k = this.puck; if (k.pos.y > .06 || Math.abs(n.setFromMatrixColumn(m, 2).y) > .6) return; q.copy(k.pos).applyMatrix4(m0inv.copy(m).invert()); if (q.x < -.06 || q.x > .4 || Math.abs(q.z) > .14) return;
    n.setFromMatrixPosition(m).sub(q2.setFromMatrixPosition(m0)).divideScalar(h); if (n.length() > 3.2) return; n.y = 0; const a = 1 - Math.exp(-h * 9); k.vel.x += (n.x - k.vel.x) * a; k.vel.z += (n.z - k.vel.z) * a;
  }
  hits(add) {
    const k = this.puck; if (this.bars) for (const [A, B, r] of this.bars) add(A, B, r, .25, .3, null, NOBODY); if (this.props) for (const [A, B, r, w] of this.props) add(A, B, r, .5, .3, w, NOBODY); // objets du mode bizarre
    for (const p of this.players) {
      if (p === k.holder || (p.cool > 0 && !p.human && !p.goalie)) continue; if (Math.abs(k.pos.x - p.pos.x) > 1.4 || Math.abs(k.pos.z - p.pos.z) > 1.4) continue;
      for (const [c, r] of p.goalie ? GCAP : p.human ? HCAP : SCAP) add(p.caps[c].A, p.caps[c].B, r, p.goalie ? .14 : .22, .35, p.vel, HIT[this.players.indexOf(p)][c]);
    }
  }
  bodyHit([i, c], f) {
    const p = this.players[i], k = this.puck, g = p?.goalie; if (!p || this.state === 'dead') return;
    if (f > 1) { this.h.sound(c === 3 && g ? 'glove' : 'pad', k.pos, f); if (p.human) this.h.haptic(.9, 60, c === 3 ? 'glove' : 'both'); }
    if (g) { if (f > 4) this.saved(p, f); if (c === 3 && f > 3 && (p.human || Math.random() < .6)) { k.vel.set(0, 0, 0); layFlat(k); this.freeze(p, 'Mitaine !'); return; } }
    if (f > .1) this.touched(p);
  }
  /** Dernier à toucher la rondelle, et où elle était : c'est elle qui compte pour le dégagement, pas le corps du joueur. */
  touched(p) { const k = this.puck; k.last = p; k.dump = k.pos.z; }
  /** Dégagement hybride : à la ligne des buts, est-ce que l'équipe t est la plus proche de la rondelle ? À égalité, on siffle. */
  firstToPuck(t) { const k = this.puck, near = a => Math.min(99, ...this.players.filter(p => !p.goalie && p.stun <= 0 && (p.team === t) === a).map(p => Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z))); return near(true) < near(false) - .5; }
  saved(p, f) { if (p.savedAt && this.time - p.savedAt < 1) return; p.savedAt = this.time; this.excite = Math.max(this.excite, .55); if (p.human) { if (this.o.mode === 'match') { this.stats.saves++; this.h.msg('Arrêt !', `${Math.round(f * 3.6)} km/h`, 1); } } }
  freeze(p, why = 'Rondelle gelée') { if (this.state !== 'play') return; this.whistle(why, '', (this.puck.pos.x < 0 ? -1 : 1) * 6.7, Zu(p.team, -21)); }
  strip(from, by) { from.cool = .7; from.wind = 0; this.puck.holder = null; if (by?.human) { this.stats.steals++; this.excite = Math.max(this.excite, .3); } }
  onNet(team) { const k = this.puck, z = team ? -RINK.goal : RINK.goal; if (k.vel.z * z <= 0) return false; const t = (z - k.pos.z) / k.vel.z; return t > 0 && t < 2.5 && Math.abs(k.pos.x + k.vel.x * t) < NET.hw + .1 && k.pos.y + k.vel.y * t - 4.9 * t * t < NET.h + .1; }

  rules(dt) {
    const k = this.puck; this.clock -= dt;
    if (this.clock <= 0) { this.clock = 0; this.period++; this.h.sound('horn'); if (this.period > 3 && (this.score[0] !== this.score[1] || this.period > 4)) return this.finish(); this.clock = this.period > 3 ? 180 : (this.o.minutes || 3) * 60; this.state = 'dead'; this.t = 0; const pr = this.period; this.h.msg('Fin de la période', '', 2); this.next = () => this.faceoff(0, 0, pr > 3 ? 'Prolongation' : `${pr}e période`, pr > 3 ? 'Le prochain but gagne' : ''); return; }
    const z = k.pos.z, pz = this.pz ?? z; this.pz = z;
    // hors-jeu
    for (const t of [0, 1]) if (U(t, pz) <= RINK.blue + .3 && U(t, z) > RINK.blue + .3) { const l = k.holder || k.last; if (l && l.team === t) { const off = this.players.find(p => p.team === t && p !== l && !p.goalie && U(t, p.pos.z) > RINK.blue + .7); if (off && !this.o.weird) return this.whistle('Hors-jeu', off.human ? 'Attends que la rondelle entre avant toi' : '', (k.pos.x < 0 ? -1 : 1) * 6.7, Zu(t, 6.1)); } }
    // dégagement refusé
    if (!this.o.weird && Math.abs(z) > RINK.goal && Math.abs(pz) <= RINK.goal && !k.holder && !k.inNet && k.last && k.dump != null) {
      const t = k.last.team; if (U(t, z) > 0 && U(t, k.dump) < 0) {
        if (!this.firstToPuck(t)) return this.whistle('Dégagement refusé', k.last.human ? 'Tu as lancé avant la ligne rouge' : 'Lancé avant la ligne rouge', (k.pos.x < 0 ? -1 : 1) * 6.7, Zu(t, -21));
        k.dump = null; this.h.msg('Dégagement annulé', t ? 'Les Bruyants arrivent les premiers' : 'Ton équipe arrive la première', 1.4);
      }
    }
    // rondelle gelée par un gardien
    let near = null; for (const p of this.players) if (p.goalie && !k.holder && Math.abs(k.pos.z) < RINK.goal + .2 && Math.hypot(k.pos.x - p.pos.x, k.pos.z - p.pos.z) < .95 && k.vel.length() < 1.6) near = p;
    k.frozen = near ? (k.frozen || 0) + dt : 0; if (k.frozen > .7) this.freeze(near);
  }

  // ---------- corps ----------
  bodies(dt) {
    const P = this.players;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || .01, R = .72; if (d > R) continue;
      const nx = dx / d, nz = dz / d, push = R - d, rv = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz, am = a.human || a.goalie, bm = b.human || b.goalie;
      if (!am) { a.pos.x -= nx * push * (bm ? 1 : .5); a.pos.z -= nz * push * (bm ? 1 : .5); } if (!bm) { b.pos.x += nx * push * (am ? 1 : .5); b.pos.z += nz * push * (am ? 1 : .5); }
      if (rv > 0) { if (!am) { a.vel.x -= nx * rv * .6; a.vel.z -= nz * rv * .6; } if (!bm) { b.vel.x += nx * rv * .6; b.vel.z += nz * rv * .6; } }
      if (rv > 2.6 && a.team !== b.team) { const hu = a.human ? a : b.human ? b : null, o = hu === a ? b : a; if (hu && !hu.goalie) { this.h.sound('hit', o.pos, 8); this.h.haptic(1, 140, 'both'); if (hu === a ? true : hu === b) { if (!o.goalie) { o.stun = 1.3; o.vel.x += (hu === a ? nx : -nx) * 2.5; o.vel.z += (hu === a ? nz : -nz) * 2.5; } if (this.puck.holder === o) this.strip(o, hu); this.excite = Math.max(this.excite, .45); } } else if (!hu && rv > 5 && this.puck.holder && (this.puck.holder === a || this.puck.holder === b)) { this.h.sound('hit', a.pos, 6); const v = this.puck.holder; v.stun = .8; this.strip(v, null); } }
    }
    for (const p of P) if (!p.human) { const d = rinkSDF(p.pos.x, p.pos.z, n) + .4; if (d > 0) { p.pos.addScaledVector(n, -d); const vn = p.vel.dot(n); if (vn > 0) p.vel.addScaledVector(n, -vn); } if (!p.goalie) this.cage(p.pos, .42); }
  }
  cage(pos, r) { const s = Math.sign(pos.z) || 1, dz = pos.z * s - RINK.goal; if (dz > -r * .5 && dz < NET.d + r && Math.abs(pos.x) < NET.hw + r) { const px = NET.hw + r - Math.abs(pos.x), f = dz + r * .5, b = NET.d + r - dz; if (px < f && px < b) pos.x += Math.sign(pos.x || 1) * px; else if (f < b) pos.z -= s * f; else pos.z += s * b; } }

  // ---------- IA ----------
  move(p, tx, tz, dt, max = this.lv.speed * p.sk, face) {
    const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz), sp = Math.min(max, d * 1.7), ax = d > .05 ? dx / d * sp : 0, az = d > .05 ? dz / d * sp : 0;
    let ex = ax - p.vel.x, ez = az - p.vel.z; const e = Math.hypot(ex, ez), lim = (p.stun > 0 ? 1.2 : 7) * dt; if (e > lim) { ex *= lim / e; ez *= lim / e; } p.vel.x += ex; p.vel.z += ez; p.vel.y = 0; p.pos.addScaledVector(p.vel, dt);
    const s = Math.hypot(p.vel.x, p.vel.z), fx = face && s < 3.5 ? face.x - p.pos.x : p.vel.x, fz = face && s < 3.5 ? face.z - p.pos.z : p.vel.z; if (Math.hypot(fx, fz) > .3) { let w = Math.atan2(-fx, -fz) - p.yaw; w = Math.atan2(Math.sin(w), Math.cos(w)); const k = clamp(w, -5 * dt, 5 * dt); p.yaw += k; p.lean = lerp(p.lean, clamp(-k / dt * s * .035, -.6, .6), dt * 5); }
    const ph = p.phase; p.phase += dt * (2.2 + s * .55) * Math.min(1, s / 1.5); if (s > 2 && Math.floor(ph / Math.PI) !== Math.floor(p.phase / Math.PI)) this.h.sound('stride', p.pos, s * .6);
  }
  skaterAI(p, dt) {
    const k = this.puck, t = p.team, lv = this.lv; p.cool = Math.max(0, p.cool - dt); p.stun = Math.max(0, p.stun - dt); p.look.copy(k.pos); p.wob += dt;
    if (this.state === 'faceoff') { p.vel.set(0, 0, 0); this.stickTo(p, p.shoots * .3, -.95, dt); return; }
    if (this.state === 'dead') { this.move(p, p.pos.x + p.vel.x * .3, p.pos.z + p.vel.z * .3, dt, 2); this.stickTo(p, p.shoots * .45, -1.05, dt); return; }
    if (this.o.mode === 'drill' && this.o.role !== 'def') return this.drillAI(p, dt);
    // mode bizarre : danse sur place, ou flânerie pendant la banane
    if (p.dance > 0) { p.vel.multiplyScalar(Math.exp(-dt * 3)); p.pos.addScaledVector(p.vel, dt); p.yaw += dt * 4.5 * (p.sk > 1 ? 1 : -1); this.stickTo(p, p.shoots * .45, -1.05, dt); return; }
    if (p.eat > 0 && k.holder !== p) { this.move(p, p.pos.x + Math.sin(p.wob) * 2, p.pos.z + Math.cos(p.wob * .7) * 2, dt, 1.3, k.pos); this.stickTo(p, p.shoots * .3, -.95, dt); return; }
    if (k.holder === p) { this.poss = t; return this.carrier(p, dt); }
    // course vers une rondelle libre
    const eta = o => { const d = Math.hypot(k.pos.x - o.pos.x, k.pos.z - o.pos.z), tt = Math.min(1.4, d / 8); return Math.hypot(k.pos.x + k.vel.x * tt - o.pos.x, k.pos.z + k.vel.z * tt - o.pos.z) * (o.human ? .8 : 1); };
    const mates = this.players.filter(o => o.team === t && !o.goalie && o.stun <= 0), mine = eta(p), first = !mates.some(o => o !== p && eta(o) < mine), hp = this.humanHas();
    if (!k.holder && !hp && first && !k.inNet) { const d = Math.hypot(k.pos.x - p.pos.x, k.pos.z - p.pos.z), tt = Math.min(1.2, d / 9); this.move(p, k.pos.x + k.vel.x * tt, k.pos.z + k.vel.z * tt, dt, lv.speed * 1.05 * p.sk, k.pos); this.reach(p, dt); return this.pickup(p); }
    const tp = k.holder ? k.holder.team : hp ? 0 : this.poss, pu = U(t, k.pos.z), pw = W(t, k.pos.x);
    let u, w;
    if (tp === t) { // appui offensif
      const five = this.o.size === 5; if (p.role === 'C') { u = pu + 2; w = -Math.sign(pw || 1) * 2.5; } else if (p.role === 'LW') { u = pu + 6; w = five ? -7.5 : pw > 0 ? -6 : 5; } else if (p.role === 'RW') { u = pu + 6; w = 7.5; } else { u = pu - 7; w = p.role === 'LD' ? five ? -5 : -Math.sign(pw || 1) * 3 : 5; }
      if (pu > 12) { if (p.role === 'LW') { u = 22; w = pw > 0 ? -3 : -7; } if (p.role === 'RW') { u = 22; w = pw > 0 ? 7 : 3; } if (p.role === 'C') { u = 17; w = -Math.sign(pw) * 1.5; } if (p.role[1] === 'D') u = Math.max(9.2, Math.min(u, 12)); }
      u = clamp(u, -22, 24); if (pu < RINK.blue + .5) u = Math.min(u, RINK.blue - .9); w += Math.sin(p.wob * .8) * 1.2;
      if (this.o.mode === 'drill') { u = Math.min(23, Math.max(pu + 1, 9)); w = -Math.sign(pw || 1) * 3.6; }
      this.move(p, Xw(t, w), Zu(t, u), dt, lv.speed * p.sk, k.pos); this.reach(p, dt); return this.pickup(p);
    }
    // défense
    const target = k.holder || (hp ? this.me : null);
    if (first) { const gx = k.pos.x * .85, gz = k.pos.z + (Zu(t, -26) - k.pos.z) * .08; this.move(p, gx, gz, dt, lv.speed * p.sk, k.pos); this.reach(p, dt); const d = Math.hypot(k.pos.x - p.blade.x, k.pos.z - p.blade.z); if (target && target.team !== t && d < .5 && p.cool <= 0 && Math.random() < (target.human ? lv.poke : lv.steal * 1.3) * dt) { if (k.holder) this.strip(k.holder, p); k.vel.set(rand(-3, 3), 0, Zu(t, rand(1, 4))); k.last = p; k.dump = null; target.cool = .5; p.cool = .35; this.poss = t; this.h.sound('stick', k.pos, 4); if (target.human) this.h.haptic(.6, 50, 'stick'); } return this.pickup(p); }
    const foe = this.players.find(o => o.team !== t && o.role === (this.o.size === 5 ? MARK[p.role] : { C: 'C', LW: 'LD', LD: 'LW' }[p.role])) || this.players.find(o => o.team !== t && !o.goalie);
    let fu = U(t, foe.pos.z), fw = W(t, foe.pos.x); const deep = p.role[1] === 'D'; u = Math.min(fu - 1.6, deep ? pu - 3 : pu + 1); w = lerp(fw, 0, .2); u = clamp(u, -25, 12); if (deep && pu < -10) u = Math.min(u, -20);
    this.move(p, Xw(t, w), Zu(t, u), dt, lv.speed * p.sk, k.pos); this.reach(p, dt); this.pickup(p);
  }
  humanHas() { const k = this.puck, m = this.me; return !!(m && !m.goalie && !m.empty && k.last === m && !k.holder && k.pos.y < 2 && Math.hypot(k.pos.x - m.blade.x, k.pos.z - m.blade.z) < .8); }
  stickTo(p, x, z, dt, y = 0, r = 9) { const a = 1 - Math.exp(-dt * r); p.bladeL.x += (x - p.bladeL.x) * a; p.bladeL.y += (y - p.bladeL.y) * a; p.bladeL.z += (z - p.bladeL.z) * a; this.toWorld(p, p.bladeL, p.blade); }
  reach(p, dt) { const k = this.puck, dx = k.pos.x - p.pos.x, dz = k.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d < 2.1 && p.stun <= 0) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), x = c * dx - s * dz, z = s * dx + c * dz, f = Math.min(1, 1.55 / d); if (z < .3) return this.stickTo(p, x * f, Math.min(-.35, z * f), dt, 0, 12); } this.stickTo(p, p.shoots * .45, -1.05, dt); }
  /** Un bot doit amener sa palette sur la rondelle et la maîtriser un instant ; une rondelle vive peut lui rebondir dessus. */
  pickup(p) {
    const k = this.puck, lv = this.lv, dt = this.dt, drill = this.o.mode === 'drill'; if (k.holder || p.cool > 0 || p.stun > 0 || k.inNet || k.pos.y > (drill ? .45 : .16) || this.contest > 0 || this.state !== 'play') { p.ctl = 0; return; }
    const d = Math.hypot(k.pos.x - p.blade.x, k.pos.z - p.blade.z); if (d > (drill ? .5 : lv.grab)) { p.ctl = 0; return; }
    if (this.humanHas()) { p.ctl = 0; return; } // à toi : il doit d'abord te la harponner
    n.copy(k.vel).sub(p.vel).setY(0); const v = n.length(), mate = k.last && k.last !== p && k.last.team === p.team;
    if (!drill && v > lv.soft && !p.ctl) { // arrivée vive : une seule chance de l'amortir, meilleure sur une passe
      const c = lv.hands * (mate ? 1.6 : .7) * clamp(1.35 - (v - lv.soft) / 16, 0, 1); if (Math.random() > c) { k.vel.multiplyScalar(rand(.35, .7)); k.vel.x += rand(-2.2, 2.2); k.vel.z += rand(-2.2, 2.2); this.touched(p); p.cool = rand(.35, .6); this.h.sound('stick', k.pos, 5); return; }
    }
    p.ctl = (p.ctl || 0) + dt; const a = 1 - Math.exp(-dt * 10); k.vel.x += (p.vel.x - k.vel.x) * a; k.vel.z += (p.vel.z - k.vel.z) * a; // la palette amortit
    if (!drill && p.ctl < lv.settle * (mate ? .35 : 1)) return;
    p.ctl = 0; if (k.last === this.me && this.me && p.team === 0 && !this.me.goalie) this.stats.passes++;
    k.holder = p; k.last = p; k.dump = null; p.hold = 0; p.beat = 0; p.miss = 0; this.poss = p.team; p.think = .15; this.h.sound('stick', k.pos, 3);
  }
  /** Sous pression, le porteur peut échapper la rondelle devant lui. */
  fumble(p, press, dt) { const k = this.puck; if (this.o.mode === 'drill' || press > 1.7 || Math.random() > this.lv.fumble * dt) return false; this.strip(p, null); p.cool = rand(.4, .7); k.last = p; k.vel.copy(p.vel).multiplyScalar(1.15); k.vel.x += rand(-2, 2); k.vel.z += rand(-1, 1); this.h.sound('stick', k.pos, 3); return true; }
  /**
   * Maniement : la rondelle n'est jamais attachée. À chaque touche, le bot la pousse vers l'autre côté, là où il sera à la touche suivante ;
   * entre les deux elle glisse seule et la palette passe devant pour l'accueillir. Trop loin au moment de la touche : il la perd.
   */
  dribble(p, dt, still = 0) {
    const k = this.puck, c = Math.cos(p.yaw), s = Math.sin(p.yaw), sp = Math.hypot(p.vel.x, p.vel.z), lx = k.pos.x - p.pos.x, lz = k.pos.z - p.pos.z, x = c * lx - s * lz, z = s * lx + c * lz, d = Math.hypot(k.pos.x - p.blade.x, k.pos.z - p.blade.z); p.beat = (p.beat || 0) - dt;
    // accélération et virage en cours, lissés, pour pousser la rondelle là où il sera vraiment
    const f = 1 - Math.exp(-dt * 12), dy = Math.atan2(Math.sin(p.yaw - (p.y0 ?? p.yaw)), Math.cos(p.yaw - (p.y0 ?? p.yaw))); if (p.v0t !== this.time - dt && Math.abs((p.v0t ?? -9) - (this.time - dt)) > .02) { p.ax = p.az = p.yv = 0; } else { p.ax += ((p.vel.x - p.vx0) / dt - p.ax) * f; p.az += ((p.vel.z - p.vz0) / dt - p.az) * f; p.yv += (dy / dt - p.yv) * (1 - Math.exp(-dt * 40)); } p.vx0 = p.vel.x; p.vz0 = p.vel.z; p.y0 = p.yaw; p.v0t = this.time;
    // elle dérive et la palette est dessus : il la reprend sans attendre
    if (p.beat > 0 && p.since > .1 && d < .25 && (z > -.6 || z < -1.45 || Math.abs(x - p.shoots * .24) > .36)) p.beat = 0; p.since = (p.since || 0) + dt;
    if (!still && Math.hypot(x, z) > 2.1) { k.holder = null; p.cool = .1; p.ctl = 0; return; }
    if (still || p.beat <= 0) {
      if (Math.hypot(x, z) > 2 || z > .5 || d > .6 || k.pos.y > .2) { if (still || (p.miss = (p.miss || 0) + dt) < .15) { this.stickTo(p, x, Math.min(-.3, z), dt, 0, 26); return; } p.miss = 0; k.holder = null; p.cool = .15; p.ctl = 0; return; }
      p.miss = 0; p.since = 0; p.hand = -(p.hand || 1); const T = p.beat = still || this.lv.beat * rand(.85, 1.2), open = still ? 0 : clamp((sp - 2) / 5, 0, 1); p.aimX = p.shoots * (still ? .3 : .24) + (still ? 0 : p.hand * lerp(.16, .08, open)); p.aimZ = still ? -1 : -1.08 - .22 * open;
      const y1 = p.yaw + clamp(p.yv * T, -.9, .9), c1 = Math.cos(y1), s1 = Math.sin(y1), h = T * T * .4;
      n.set(p.pos.x + p.vel.x * T + p.ax * h + c1 * p.aimX + s1 * p.aimZ - k.pos.x, 0, p.pos.z + p.vel.z * T + p.az * h - s1 * p.aimX + c1 * p.aimZ - k.pos.z).divideScalar(T).sub(p.vel); n.y = 0; if (n.length() > 5) n.setLength(5); k.vel.x = p.vel.x + n.x; k.vel.z = p.vel.z + n.z; k.last = p; if (d < .5) this.h.sound('stick', k.pos, .7); if (still) return;
    }
    const w = clamp(1 - p.beat / (this.lv.beat * .55), 0, 1); this.stickTo(p, x + (p.hand || 1) * .13 * (1 - w), clamp(z, -1.65, -.35), dt, 0, 24);
  }
  /** Le bot n'agit sur la rondelle (tir, passe) que palette dessus. */
  onBlade(p) { const k = this.puck; return Math.hypot(k.pos.x - p.blade.x, k.pos.z - p.blade.z) < .28 && k.pos.y < .2; }
  release(p, vx, vy, vz, shot) { const k = this.puck; k.holder = null; layFlat(k, p.shoots * k.vel.set(vx, vy, vz).length() * 4); this.touched(p); p.cool = .45; k.speed = k.vel.length(); k.shooter = shot ? p : null; if (shot) { this.aiShots[p.team]++; this.shotAt = this.time; for (const g of this.players) if (g.goalie) { g.seen = 0; g.err = rand(-1, 1) * this.lv.noise; } } this.h.sound('stick', k.pos, k.speed * .7); }
  shoot(p) {
    const k = this.puck, t = p.team, gz = Zu(t, RINK.goal), g = this.players.find(o => o.goalie && o.team !== t), lv = this.lv, gap = g ? g.pos.x : 0;
    const side = Math.random() < .7 ? -Math.sign(gap + rand(-.25, .25)) || 1 : Math.sign(rand(-1, 1)), tx = side * rand(.55, .86) * NET.k + rand(-lv.err, lv.err), ty = Math.random() < .45 ? rand(.05, .3) : rand(.5, 1.1) * NET.k + rand(-lv.err, lv.err) * .5, sp = lv.shot * rand(.75, 1.05), dx = tx - k.pos.x, dz = gz - k.pos.z, d = Math.hypot(dx, dz), T = Math.max(d, 3) / sp;
    this.release(p, dx / d * sp, Math.max(0, (ty - .02) / T + 4.9 * T), dz / d * sp, true);
  }
  pass(p, o) {
    const k = this.puck, far = o.human ? 13 : 16, tx = o.human ? o.blade.x : o.pos.x, tz = o.human ? o.blade.z : o.pos.z, d0 = Math.hypot(tx - k.pos.x, tz - k.pos.z), sp = o.human ? clamp(d0 * .95, 6, far) : clamp(d0 * 1.4, 9, far), T = d0 / sp, dx = tx + o.vel.x * T * .8 - k.pos.x, dz = tz + o.vel.z * T * .8 - k.pos.z, l = Math.hypot(dx, dz) || 1, v = sp + .3 * T; this.release(p, dx / l * v, 0, dz / l * v, false); if (o.human) { this.call = 0; this.h.msg('Passe !', '', .8); }
  }
  lane(a, bx, bz, t) { let m = 9; const dx = bx - a.x, dz = bz - a.z, l2 = dx * dx + dz * dz || 1; for (const o of this.players) if (o.team !== t && !o.goalie) { const s = clamp(((o.pos.x - a.x) * dx + (o.pos.z - a.z) * dz) / l2, 0, 1); m = Math.min(m, Math.hypot(a.x + dx * s - o.pos.x, a.z + dz * s - o.pos.z)); } return m; }
  /**
   * À qui passer ? Vers l'avant d'abord, et au joueur s'il est libre. En arrière seulement sous pression, sans option devant.
   * Jamais à un coéquipier déjà en zone adverse quand la rondelle n'y est pas : ce serait hors-jeu.
   */
  choosePass(p, mates, press) {
    const k = this.puck, t = p.team, u = U(t, p.pos.z); let best = null, bs = -1, back = null, bb = 0;
    for (const o of mates) {
      const ou = U(t, o.pos.z), d = o.pos.distanceTo(p.pos), call = o.human && this.call > 0; if (d < 2.5 || d > (o.human ? 24 : 19) || (ou > RINK.blue - .2 && u < RINK.blue)) continue; const ln = this.lane(k.pos, o.pos.x, o.pos.z, t); if (ln < (call ? .5 : .8)) continue;
      const s = Math.min(ln, 3) * .4 + clamp(ou - u, -3, 12) * .12 + (o.human ? 1 : 0) + (call ? 4 : 0); if (ou > u - 1.5 || call) { if (s > bs) { bs = s; best = o; } } else if (ln > 1.5 && s > bb) { bb = s; back = o; }
    }
    if (best) return [best, best.human ? (this.call > 0 ? .8 : press < 2.2 ? .45 : .16) : press < 2.2 ? .3 : .05];
    return back && press < 1.8 ? [back, .2] : [null, 0];
  }
  carrier(p, dt) {
    const k = this.puck, t = p.team, u = U(t, p.pos.z), w = W(t, p.pos.x), lv = this.lv; p.hold += dt; p.think -= dt;
    if (p.wind > 0) { if (p.wind === .34) this.dribble(p, dt, .34); p.wind -= dt; const f = 1 - p.wind / .34; this.move(p, p.pos.x + p.vel.x, p.pos.z + p.vel.z, dt, lv.speed, n.set(0, 0, Zu(t, RINK.goal))); this.stickTo(p, p.shoots * lerp(.55, .3, f), lerp(-.35, -1.15, f), dt, 0, 20); if (p.wind <= 0) this.shoot(p); return; }
    let press = 9, foe = null; for (const o of this.players) if (o.team !== t && !o.goalie) { const d = o.pos.distanceTo(p.pos) - (U(t, o.pos.z) > u ? .6 : 0); if (d < press) { press = d; foe = o; } }
    const mates = this.players.filter(o => o.team === t && !o.goalie && o !== p && o.stun <= 0), dist = Math.hypot(p.pos.x, RINK.goal - u), offs = mates.some(o => U(t, o.pos.z) > RINK.blue + .3);
    if (this.fumble(p, press, dt)) return;
    if (p.think <= 0 && this.onBlade(p)) {
      p.think = .16; const angle = (RINK.goal - u) / (dist || 1);
      if (u > 10.5 && u < 26 && dist < 15 && angle > .32 && p.hold > .45) { const ln = this.lane(k.pos, 0, Zu(t, RINK.goal), t), pr = (dist < 7.5 ? .6 : dist < 11 ? .3 : .13) * (ln > .5 ? 1 : .5); if (Math.random() < pr) { p.wind = .34; return; } }
      if (p.hold > .35 && mates.length) { const [o, pr] = this.choosePass(p, mates, press); if (o && Math.random() < pr) return this.pass(p, o); }
      if (p.hold > 7 && u < 0 && press < 2) { const v = Math.sqrt(1.25 * (23 - u)); return this.release(p, Xw(t, Math.sign(w || 1) * .45 * v), 1, Zu(t, .85 * v)); } // dégage par la bande, dosé pour mourir avant la ligne des buts
    }
    let tu = u + 7, tw = w * .9; if (u > RINK.blue - 2.5 && u < RINK.blue + .3 && offs) { tu = RINK.blue - 1.2; tw = w + Math.sin(p.wob) * 3; } else if (u > 9) { tu = 21.5; tw = clamp(w * .55, -4, 4) + Math.sin(p.wob * 1.3) * 1.5; } if (u > 22) { tu = 19; tw = w > 0 ? 5 : -5; }
    if (foe && press < 4 && U(t, foe.pos.z) > u - .3) tw += (w - W(t, foe.pos.x) >= 0 ? 1 : -1) * (4.4 - press) * 1.7; tw = clamp(tw, -11, 11);
    this.move(p, Xw(t, tw), Zu(t, tu), dt, lv.speed * .93 * p.sk); this.dribble(p, dt);
  }
  drillAI(p, dt) {
    const k = this.puck, face = this.o.role === 'gar' ? this.me.pos : this.me.pos; p.hold += dt;
    if (k.holder === p) {
      this.move(p, p.pos.x, p.pos.z, dt, 1, this.o.role === 'gar' ? q2.set(0, 0, RINK.goal) : face);
      if (this.o.role === 'att') { this.dribble(p, dt); if (p.hold > p.pass && this.onBlade(p)) this.pass(p, this.me); return; }
      if (p.wind > 0) { if (p.wind === .45) this.dribble(p, dt, .45); p.wind -= dt; const f = 1 - p.wind / .45; this.stickTo(p, p.shoots * lerp(.6, .3, f), lerp(-.3, -1.15, f), dt, 0, 20); if (p.wind <= 0) { this.shoot(p); this.fired = true; } return; }
      this.dribble(p, dt); if (k.holder !== p) return;
      if (p.hold > p.pass && this.onBlade(p)) { if (this.drillPass > 0) { this.drillPass--; const o = this.players.filter(x => x.team === 1 && x !== p); this.shotAt = 0; const r = o[Math.floor(rand(o.length))]; r.pass = this.t + rand(.15, .5); r.hold = 0; r.pass = rand(.2, .5); this.pass(p, r); } else p.wind = .45; } return;
    }
    if (this.o.role === 'gar' && !k.holder && !(this.shotAt && this.time - this.shotAt < 5 && k.shooter?.team === 1 && k.last?.goalie)) { this.reach(p, dt); this.move(p, p.goal.x, p.goal.z, dt, 3, k.pos); if (!(k.shooter && this.time - this.shotAt < 3)) this.pickup(p); return; }
    // passe ratée ou rondelle échappée : le coéquipier va la rechercher et la redonne
    if (this.o.role === 'att' && !p.goalie && !k.holder && !this.fired && !this.humanHas() && k.vel.length() < 2 && Math.hypot(k.pos.x - this.me.pos.x, k.pos.z - this.me.pos.z) > 2) { this.reach(p, dt); this.move(p, k.pos.x, k.pos.z, dt, 5, k.pos); return this.pickup(p); }
    this.move(p, p.pos.x, p.pos.z, dt, 1, k.pos); this.stickTo(p, p.shoots * .4, -1.05, dt);
  }
  goalieAI(p, dt) {
    const k = this.puck, t = p.team, lv = this.lv, gz = Zu(t, -RINK.goal), out = fwd(t); p.look.copy(k.pos);
    const dz = (k.pos.z - gz) * out, ang = Math.atan2(k.pos.x, Math.max(.3, dz)), depth = dz < 0 ? .25 : clamp(.45 + dz * .05, .5, 1.25);
    let tx = Math.sin(ang) * depth, tz = gz + out * (.18 + Math.cos(ang) * depth * .8), fly = 0, slide = lv.slide * .75; tx = clamp(tx, -.85 * NET.k, .85 * NET.k);
    p.glove.lerp(n.set(-p.shoots * .42, .78 - .2 * p.fly, -.34), 1 - Math.exp(-dt * 6)); p.block.lerp(n.set(p.shoots * .4, .72 - .15 * p.fly, -.3), 1 - Math.exp(-dt * 6));
    const vz = -k.vel.z * out, inc = !k.holder && vz > 5 && dz > 0;
    if (inc) {
      p.seen += dt; const T = Math.max(0, (dz - .6) / vz), x = k.pos.x + k.vel.x * T, y = Math.max(.02, k.pos.y + k.vel.y * T - 4.9 * T * T * (k.pos.y > .03 || k.vel.y > 0 ? 1 : 0));
      if (T < 1.1 && p.seen > lv.react && Math.abs(x) < NET.hw + .43 && y < NET.h + .38) {
        const e = p.err || 0; tx = clamp(x + e, -NET.hw, NET.hw) * .8; slide = lv.slide; if (y < .55) fly = 1; const lx = (x + e - p.pos.x) * (out < 0 ? 1 : -1); const mv = lv.glove * dt;
        if (y > .3) { const gl = lx * -p.shoots > 0 ? p.glove : p.block; n.set(clamp(lx, -.95, .95), clamp(y, .3, 1.35), -.38).sub(gl); const l = n.length(); if (l > mv) n.multiplyScalar(mv / l); gl.add(n); }
      }
    } else { p.seen = 0; if (dz < 2.5 && Math.abs(k.pos.x) < 2) fly = .75; }
    if (this.state !== 'play') fly = 0;
    p.fly += clamp(fly - p.fly, -2.2 * dt, 6 * dt); const dx = tx - p.pos.x, ddz = tz - p.pos.z, d = Math.hypot(dx, ddz), s = Math.min(slide * (1 - .35 * p.fly), d * 7); p.vel.set(d > .001 ? dx / d * s : 0, 0, d > .001 ? ddz / d * s : 0); p.pos.addScaledVector(p.vel, dt);
    const yw = Math.atan2(-(k.pos.x - p.pos.x), -(k.pos.z - p.pos.z)); let w = yw - (t ? Math.PI : 0); w = clamp(Math.atan2(Math.sin(w), Math.cos(w)), -.9, .9); p.yaw = lerp(p.yaw, (t ? Math.PI : 0) + w, 1 - Math.exp(-dt * 8));
  }
  speedOut() { const c = Math.max(0, Math.ceil(this.clock)); this.view = { h: this.score[0], a: this.score[1], clock: this.o.mode === 'match' ? `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}` : this.o.mode === 'solo' ? 'SOLO' : 'PRATIQUE', period: this.o.mode === 'solo' ? '' : this.o.mode === 'match' ? (this.period > 3 ? 'PROLONGATION' : `PÉRIODE ${Math.min(3, this.period)}`) : LEVELS[this.o.level].name.toUpperCase() }; }
  /** Tir en mode écran : même rondelle, même vol, mais la vitesse vient de la charge du clic. */
  screenShot(target, speed) {
    const k = this.puck; if (this.state !== 'play' || k.inNet) return false; if (k.holder) { if (k.holder.team === 0) return false; this.strip(k.holder, this.me); }
    const dx = target.x - k.pos.x, dz = target.z - k.pos.z, d = Math.hypot(dx, dz) || 1, T = Math.max(d, 3) / speed; k.vel.set(dx / d * speed, Math.max(0, (target.y - k.pos.y) / T + 4.9 * T * (target.y > .06 ? 1 : 0)), dz / d * speed);
    layFlat(k, this.me.shoots * speed * 4); k.shooter = this.me; this.touched(this.me); k.speed = speed; this.fired = true; this.shotAt = this.time; this.stats.best = Math.max(this.stats.best, speed); for (const g of this.players) if (g.goalie) { g.seen = 0; g.err = rand(-1, 1) * this.lv.noise; }
    if (this.onNet(1)) this.stats.shots++; this.h.sound('stick', k.pos, speed * .7); return true;
  }
  tap() { if (this.puck.holder && this.puck.holder.team === 0 && !this.puck.holder.human) { this.call = 2.5; if (this.o.mode === 'match' && U(0, this.me.pos.z) > RINK.blue - .2 && U(0, this.puck.holder.pos.z) < RINK.blue) this.h.msg('Tu es hors-jeu', 'Reviens derrière la ligne bleue pour recevoir', 1.6); } }
}
// capsules [indice, rayon] : gardien, patineur, joueur (jambes séparées : la rondelle passe entre elles)
const GCAP = [[0, .13], [1, .13], [2, .25], [3, .15], [4, .15], [5, .16], [6, .06]], SCAP = [[0, .07], [1, .07], [2, .2]], HCAP = [[0, .06], [1, .06]], HIT = Array.from({ length: 12 }, (_, i) => Array.from({ length: 7 }, (_, c) => [i, c]));
const NOBODY = [-1, 0];
const m0inv = new THREE.Matrix4(), q2 = new THREE.Vector3();
