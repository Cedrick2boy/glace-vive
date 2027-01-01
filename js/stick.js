// Bâton réel : calibration et reconstruction de la lame à partir d'une manette Touch.
// Repère de la lame : origine = talon, X = vers la pointe, Y = haut de la lame, Z = normale à la face.
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const KEY = 'glace-vive-baton-v1';

/** Résout A·x = b (n×n) par pivot de Gauss. Renvoie null si le système est mal conditionné. */
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-6) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * Calibration par pivot : le talon reste immobile au sol pendant qu'on bouge le manche.
 * Pour chaque pose (R,p) de la manette : R·t + p = c. On cherche t (talon dans le repère
 * de la manette) et c (point fixe au sol) aux moindres carrés.
 * samples : [{p:Vector3, q:Quaternion}]
 */
export function solvePivot(samples) {
  if (samples.length < 20) return { ok: false, why: 'Pas assez de mesures' };
  const A = Array.from({ length: 6 }, () => Array(6).fill(0)), b = Array(6).fill(0);
  const m = new THREE.Matrix4();
  const mean = V(); samples.forEach(s => mean.add(s.p)); mean.divideScalar(samples.length);
  for (const s of samples) {
    const e = m.makeRotationFromQuaternion(s.q).elements;
    const p = s.p.clone().sub(mean).toArray();
    for (let r = 0; r < 3; r++) {
      const row = [e[r], e[r + 4], e[r + 8], 0, 0, 0]; row[3 + r] = -1;
      for (let i = 0; i < 6; i++) { b[i] -= row[i] * p[r]; for (let j = 0; j < 6; j++) A[i][j] += row[i] * row[j]; }
    }
  }
  let spread = 0;
  for (const s of samples) spread = Math.max(spread, s.q.angleTo(samples[0].q));
  if (spread < 0.35) return { ok: false, why: 'Bouge davantage le manche, dans toutes les directions' };
  const x = solve(A, b);
  if (!x) return { ok: false, why: 'Bouge aussi le manche de côté' };
  const heel = new THREE.Vector3(x[0], x[1], x[2]), floor = new THREE.Vector3(x[3], x[4], x[5]).add(mean);
  let e2 = 0;
  for (const s of samples) e2 += heel.clone().applyQuaternion(s.q).add(s.p).distanceToSquared(floor);
  const rms = Math.sqrt(e2 / samples.length), len = heel.length();
  if (rms > 0.03) return { ok: false, why: 'Le talon a glissé, garde-le au même point', rms };
  if (len < 0.25 || len > 1.9) return { ok: false, why: 'Longueur impossible, recommence', rms };
  return { ok: true, heel, floorY: floor.y, rms, len };
}

/**
 * Pose de référence : lame à plat au sol. La lame prolonge la projection horizontale du manche.
 * Renvoie la matrice lame -> manette.
 */
export function stanceFrame(pose, heelLocal) {
  const heelW = heelLocal.clone().applyQuaternion(pose.q).add(pose.p);
  const x = heelW.clone().sub(pose.p); x.y = 0;
  if (x.length() < 0.08) return null; // manche vertical : direction de lame indéterminée
  x.normalize();
  const z = V().crossVectors(x, UP).normalize();
  const world = new THREE.Matrix4().makeBasis(x, UP, z).setPosition(heelW);
  return new THREE.Matrix4().compose(pose.p, pose.q, new THREE.Vector3(1, 1, 1)).invert().multiply(world);
}

/** Calibration rapide sans bâton attaché : le manche suit l'axe de la poignée (-Z) jusqu'au sol. */
export function quickHeel(pose) {
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(pose.q);
  if (d.y > -0.3) return null;
  const L = THREE.MathUtils.clamp(pose.p.y / -d.y, 0.7, 1.6);
  return new THREE.Vector3(0, 0, -L);
}

/** Lame déduite d'un manche seul (deux mains suivies, ou manette non calibrée). */
export function frameFromShaft(top, dir, length, out) {
  const heel = top.clone().addScaledVector(dir, length);
  if (heel.y < 0) heel.copy(top).addScaledVector(dir, Math.max(0.3, top.y / Math.max(0.05, -dir.y)));
  const x = dir.clone(); x.y = 0; if (x.lengthSq() < 1e-4) x.set(0, 0, -1); x.normalize();
  const z = V().crossVectors(x, UP).normalize();
  return out.makeBasis(x, UP, z).setPosition(heel);
}

const DUO = 'glace-vive-deux-mains-v1', DIRS = ['left', 'right'];
/**
 * Bâton tenu à deux mains (deux manettes, ou une manette et une main suivie).
 * Le bâton est rigide : longueur et angle manche-lame sont fixés par un réglage, puis ne changent plus.
 * La ligne entre les mains oriente le manche ; la rotation d'une manette ouvre ou ferme la lame.
 * pts : {left?, right?} de {p, q?}, glace à y = 0. capture : le joueur tient sa position de jeu.
 */
export class TwoHands {
  constructor(saved = null) {
    this.reset(); if (!saved) return;
    try { if (!DIRS.includes(saved.top) || ![saved.topY, saved.slope, ...saved.dirB, ...saved.dirL, ...saved.roll].every(Number.isFinite)) return; Object.assign(this, { top: saved.top, ref: saved.ref, topY: saved.topY, slope: saved.slope, dirB: V().fromArray(saved.dirB), dirL: V().fromArray(saved.dirL), roll: new THREE.Quaternion().fromArray(saved.roll), ready: true }); } catch { /* réglage illisible */ }
  }
  static load() { try { return JSON.parse(localStorage.getItem(DUO)); } catch { return null; } }
  save() { try { localStorage.setItem(DUO, JSON.stringify({ top: this.top, ref: this.ref, topY: this.topY, slope: this.slope, dirB: this.dirB.toArray(), dirL: this.dirL.toArray(), roll: this.roll.toArray() })); } catch { /* stockage absent */ } }
  reset() { this.ready = false; this.top = this.ref = null; this.topY = 1; this.slope = 0.75; this.gap = 0.47; this.topP = V(); this.q = null; this.lost = null; }
  /** lift : hauteur ajoutée au joueur ; seule elle allonge le bâton après le réglage. */
  length(lift) { return THREE.MathUtils.clamp((this.topY + lift) / this.slope, 0.6, 2.4); }
  update(pts, capture, out, dt = 1 / 72, lift = 0) {
    const both = pts.left && pts.right;
    if (both && (capture || !this.top) && (!this.top || Math.abs(pts.left.p.y - pts.right.p.y) > 0.05)) this.top = pts.left.p.y > pts.right.p.y ? 'left' : 'right';
    const a = pts[this.top], b = pts[this.top === 'left' ? 'right' : 'left']; let goal, pos;
    if (both) {
      const dir = V().subVectors(b.p, a.p), gap = dir.length(); dir.divideScalar(gap || 1); pos = a.p; if (gap > 0.12) this.gap = gap;
      if (capture || !this.ready) { // lame à plat dans le prolongement du manche
        if (gap < 0.12) return false; const ref = a.q ? this.top : b.q ? (this.top === 'left' ? 'right' : 'left') : null, r = pts[ref];
        frameFromShaft(a.p, dir, 1, out); goal = new THREE.Quaternion().setFromRotationMatrix(out); const inv = goal.clone().invert();
        this.ref = ref; this.topY = Math.max(0.3, a.p.y - lift); this.slope = THREE.MathUtils.clamp(-dir.y, 0.4, 1); this.dirB = dir.clone().applyQuaternion(inv); this.dirL = r ? dir.clone().applyQuaternion(r.q.clone().invert()) : dir.clone(); this.roll = r ? r.q.clone().invert().multiply(goal) : goal.clone(); this.ready = capture; this.q = null;
      } else if (this.ref && pts[this.ref].q) { const r = pts[this.ref], d0 = this.dirL.clone().applyQuaternion(r.q); goal = new THREE.Quaternion().setFromUnitVectors(d0, gap > 0.12 ? dir : d0).multiply(r.q).multiply(this.roll); }
      else { frameFromShaft(a.p, dir, 1, out); goal = new THREE.Quaternion().setFromRotationMatrix(out); goal.premultiply(new THREE.Quaternion().setFromUnitVectors(this.dirB.clone().applyQuaternion(goal), dir)); }
    } else { // une main perdue de vue : l'autre manette porte le bâton, sans saut
      const w = DIRS.find(w => pts[w]?.q), l = w && this.lost?.[w]; if (!this.ready || !l) return false;
      goal = pts[w].q.clone().multiply(l.q); pos = l.p.clone().applyQuaternion(pts[w].q).add(pts[w].p);
    }
    // filtre adaptatif : immobile quand les mains le sont, sans retard sur un geste vif
    if (!this.q) { this.q = goal.clone(); this.topP.copy(pos); }
    else {
      const k = (v, lo, gain) => 1 - Math.exp(-dt * 2 * Math.PI * (lo + gain * v)), w = this.q.angleTo(goal); this.q.slerp(goal, k(w / dt, 1.2, 9)); this.topP.lerp(pos, k(this.topP.distanceTo(pos) / dt, 2, 60));
    }
    if (both) { this.lost = {}; for (const w of DIRS) if (pts[w].q) { const i = pts[w].q.clone().invert(); this.lost[w] = { q: i.clone().multiply(this.q), p: this.topP.clone().sub(pts[w].p).applyQuaternion(i) }; } }
    out.compose(this.dirB.clone().applyQuaternion(this.q).multiplyScalar(this.length(lift)).add(this.topP), this.q, ONE); return true;
  }
}
const ONE = new THREE.Vector3(1, 1, 1);

export function clearCalibration() { try { localStorage.removeItem(KEY); } catch { /* stockage absent */ } }
export function saveCalibration(c) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...c, matrix: c.matrix.toArray() })); } catch { /* stockage absent */ }
}
export function loadCalibration() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    if (!c || c.matrix?.length !== 16 || c.matrix.some(v => !Number.isFinite(v))) return null;
    return { ...c, matrix: new THREE.Matrix4().fromArray(c.matrix) };
  } catch { return null; }
}

/** Assistant de calibration mains libres : tout avance au chronomètre, aucun bouton requis. */
export class Calibrator {
  constructor(real) { this.real = real; this.phase = real ? 'ready' : 'stance'; this.t = 0; this.samples = []; this.hold = []; this.err = ''; this.result = null; }
  /** poses : {left?, right?} de {p,q} dans le repère local de la salle */
  update(dt, poses) {
    this.t += dt;
    if (this.phase === 'ready' && this.t > 5) { this.phase = 'pivot'; this.t = 0; this.samples = { left: [], right: [] }; }
    else if (this.phase === 'pivot') {
      for (const h of ['left', 'right']) if (poses[h]) this.samples[h].push({ p: poses[h].p.clone(), q: poses[h].q.clone() });
      if (this.t > 7) {
        // la manette du bâton est celle qui a le plus tourné
        const spin = a => a.reduce((m, s) => Math.max(m, s.q.angleTo(a[0].q)), 0);
        const tries = ['left', 'right'].filter(h => this.samples[h].length).sort((a, b) => spin(this.samples[b]) - spin(this.samples[a]));
        let r = { ok: false, why: 'Aucune manette détectée' };
        for (const h of tries) { const s = solvePivot(this.samples[h]); if (s.ok) { r = s; this.hand = h; break; } if (h === tries[0]) r = s; }
        if (r.ok) { this.pivot = r; this.phase = 'stance'; this.err = ''; } else { this.err = r.why; this.phase = 'ready'; }
        this.t = 0;
      }
    } else if (this.phase === 'stance') {
      if (!this.hand) this.hand = poses.right ? 'right' : poses.left ? 'left' : null;
      if (!this.real) { // sans attache : la manette la plus inclinée vers le sol tient le bâton
        const down = h => poses[h] ? -new THREE.Vector3(0, 0, -1).applyQuaternion(poses[h].q).y : -9;
        if (this.t < 2) this.hand = down('left') > down('right') ? 'left' : 'right';
      }
      const pose = poses[this.hand];
      if (!pose) { this.hold.length = 0; return; }
      if (this.t < 3) return;
      this.hold.push({ p: pose.p.clone(), q: pose.q.clone() });
      const a = this.hold[0];
      if (a.p.distanceTo(pose.p) > 0.03 || a.q.angleTo(pose.q) > 0.08) this.hold.length = 0;
      else if (this.hold.length > 10 && (this.held = (this.held || 0) + dt) > 1.5) {
        const heel = this.real ? this.pivot.heel : quickHeel(pose);
        const matrix = heel && stanceFrame(pose, heel);
        this.held = 0; this.hold.length = 0;
        if (!matrix) { this.err = 'Incline le manche comme en position de jeu'; return; }
        const fy = this.real && Math.abs(this.pivot.floorY) < 0.15 ? this.pivot.floorY : 0;
        this.result = { hand: this.hand, matrix, floorY: fy, real: this.real, rms: this.pivot?.rms ?? 0, len: heel.length() };
        saveCalibration(this.result); this.phase = 'done'; this.t = 0;
      }
      if (!this.hold.length) this.held = 0;
    }
  }
  get text() {
    const left = s => Math.max(0, Math.ceil(s - this.t));
    switch (this.phase) {
      case 'ready': return ['Pose le talon de la lame au sol', this.err || `Garde-le au même point. Départ dans ${left(5)} s`];
      case 'pivot': return ['Fais tourner le manche', `Devant, derrière, à gauche, à droite. Talon immobile : ${left(7)} s`];
      case 'stance': return ['Prends ta position de jeu', this.err || 'Lame bien à plat devant toi, ne bouge plus'];
      default: return ['Bâton calibré', this.real ? `Précision ${(this.result.rms * 1000).toFixed(0)} mm` : 'Bâton virtuel réglé'];
    }
  }
}
