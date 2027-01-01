import * as THREE from 'three';
import { Rink } from './rink.js';
import { Squad, bladeGeo, sweep, gloveGeo, blockerGeo } from './players.js';
import { Quality, mirrorMat } from './gfx.js';
import { Fx } from './fx.js';
import { Weird } from './weird.js';
import { Game, LEVELS } from './game.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';
import { Calibrator, loadCalibration, clearCalibration, frameFromShaft, TwoHands } from './stick.js';
import { GrabStick } from './grab.js';
import { rinkSDF, RINK, layFlat } from './physics.js';

const $ = id => document.getElementById(id), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp;
const OPT_KEY = 'glace-vive-options-v1';
const opt = { role: 'att', mode: 'match', size: 3, level: 'junior', power: 'aide', shoots: 1, minutes: 3, comfort: 1, handLen: 1.25, skate: 'joy', height: 0, net: 1.15, gfx: 'auto', grab: false };
try { Object.assign(opt, JSON.parse(localStorage.getItem(OPT_KEY)) || {}); } catch { /* stockage absent */ }
const save = () => { try { localStorage.setItem(OPT_KEY, JSON.stringify(opt)); } catch { /* idem */ } };
const ROWS = [
  ['Poste', 'role', [['att', 'Attaquant'], ['def', 'Défenseur'], ['gar', 'Gardien']]],
  ['Jeu', 'mode', [['match', 'Match'], ['fou', 'Bizarre'], ['drill', 'Entraînement'], ['solo', 'Solo']]],
  ['Format', 'size', [[3, '3 contre 3'], [5, '5 contre 5']]],
  ['Niveau', 'level', [['novice', 'Novice'], ['junior', 'Junior'], ['pro', 'Pro']]],
  ['Tirs', 'power', [['aide', 'Assistés'], ['reel', 'Réalistes']]],
  ['Lancer', 'shoots', [[-1, 'Gauche'], [1, 'Droite']]],
  ['But', 'net', [[1, 'Officiel'], [1.15, 'Grand']]],
  ['Patiner', 'skate', [['joy', 'Joystick'], ['lean', 'En se penchant']]],
  ['Image', 'gfx', [['auto', 'Auto'], ['ultra', 'Ultra belle'], ['beau', 'Belle'], ['fluide', 'Fluide']]]
];
const isMatch = () => opt.mode === 'match' || opt.mode === 'fou'; // le mode bizarre est un match avec des surprises
const isG = () => opt.role === 'gar' && opt.mode !== 'solo';
// hauteur ajoutée au joueur (m). Avec un vrai bâton attaché, le plancher réel doit rester la glace.
const lift = () => calib?.real ? -calib.floorY : opt.height / 100;

await Promise.race([document.fonts?.load('800 60px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
const scene = new THREE.Scene(), bg = scene.background = new THREE.Color('#131a22'), camera = new THREE.PerspectiveCamera(68, 1, .05, 120), rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const rink = new Rink(renderer, scene), squad = new Squad(scene, rink.shadowTex, rink.mirrorLive), snd = new Sound(), hud = new Hud(scene, camera);

let ownGear = null; // équipement détaillé des mains du joueur
const fx = new Fx(renderer, scene, rink), gfx = new Quality(renderer, (l, xr) => { rink.quality(l, xr); fx.quality(l); const n = l > 3 ? 4 : 0; if (squad.hdN !== n) squad.detail(n, 11); ownGear?.(n > 0); }); gfx.start(false, opt.gfx);

// ---------- bâton et gants du joueur ----------
const own = new THREE.Group(); scene.add(own); own.visible = false;
const M = o => new THREE.MeshStandardMaterial({ roughness: .5, ...o }), part = (g, m) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = true; own.add(o); return o; };
const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// manche en carbone : tissage, bandes et lettrage sur les deux faces larges
const shaftTex = paint(256, 2048, (g, w, h) => {
  g.fillStyle = '#15171b'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = (x + y) / 8 % 2 ? '#1d2026' : '#111317'; g.fillRect(x, y, 8, 8); }
  for (const x of [0, 128]) { g.save(); g.beginPath(); g.rect(x, 0, 128, h); g.clip(); g.fillStyle = '#c4122f'; g.beginPath(); g.moveTo(x, 1180); g.lineTo(x + 128, 1060); g.lineTo(x + 128, 1500); g.lineTo(x, 1620); g.fill(); g.fillStyle = '#f2f3f4'; g.beginPath(); g.moveTo(x, 1660); g.lineTo(x + 128, 1540); g.lineTo(x + 128, 1570); g.lineTo(x, 1690); g.fill(); g.translate(x + 64, 760); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f2f3f4'; g.font = '800 76px "Barlow Condensed", Impact, sans-serif'; g.fillText('GLACE VIVE', 0, 0); g.font = '600 40px "Barlow Condensed", Impact, sans-serif'; g.fillText('85 FLEX', -330, 0); g.restore(); }
});
// ruban : spires inclinées qui se chevauchent
const tapeTex = (base, line, from) => paint(1024, 128, (g, w, h) => { g.fillStyle = '#17191d'; g.fillRect(0, 0, w, h); g.fillStyle = base; g.fillRect(from * w, 0, w, h); for (let x = from * w; x < w + 60; x += 46) { g.strokeStyle = line; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 26, h); g.stroke(); g.strokeStyle = '#ffffff18'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 5, 0); g.lineTo(x - 21, h); g.stroke(); } for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? '#ffffff0c' : '#0000001c'; g.fillRect(from * w + Math.random() * w, Math.random() * h, 2, 2); } });
const ringsY = (ys, a, b) => ys.map((y, i) => ({ c: new V3(0, y, 0), n: new V3(0, 0, 1), z: new V3(1, 0, 0), a: a[i] ?? a[0], b: b[i] ?? b[0] }));
const darkTape = tapeTex('#24262b', '#0b0c0e', .16), lightTape = tapeTex('#eeeeea', '#b9bab6', .16), bladeMat = M({ map: darkTape, roughness: .88, side: THREE.DoubleSide });
const oBlade = part(bladeGeo(1, -1), bladeMat), oBladeL = part(bladeGeo(1, 1), bladeMat);
const oShaft = part(sweep(ringsY([0, 1], [.0148], [.0098])), M({ map: shaftTex, roughness: .28, metalness: .15, side: THREE.DoubleSide }));
const gripTape = paint(64, 512, (g, w, h) => { g.fillStyle = '#f1f1ee'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b5b6b2'; g.lineWidth = 3; for (let y = -30; y < h; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 26); g.stroke(); } });
const oTape = part(sweep(ringsY([-.09, -.088, .075, .08, .1, .106, .1061], [.0155, .0162, .0162, .021, .021, .017, .001], [.0105, .0114, .0114, .017, .017, .013, .001])), M({ map: gripTape, roughness: .95, side: THREE.DoubleSide }));
// col : transition moulée entre la palette et le manche, recalculée si l'angle du bâton change
const oNeck = part(new THREE.BufferGeometry(), M({ color: '#17191d', roughness: .3, metalness: .15, side: THREE.DoubleSide })), neckDir = new V3(); let neckScale = 0;
function neck(up, sc) {
  if (neckDir.angleTo(up) < .015 && neckScale === sc) return; neckDir.copy(up); neckScale = sc; const A = new V3(.05, .034, 0).multiplyScalar(sc), B = new V3(.002, .026, 0).multiplyScalar(sc), C = up.clone().multiplyScalar(.15), z = new V3(0, 0, 1), rings = [], xo = new V3(1, 0, 0); xo.addScaledVector(up, -xo.dot(up)).normalize(); const zs = new V3().crossVectors(xo, up).normalize();
  for (let i = 0; i <= 14; i++) { const t = i / 14, e = t * t * (3 - 2 * t), c = A.clone().multiplyScalar((1 - t) ** 2).addScaledVector(B, 2 * t * (1 - t)).addScaledVector(C, t * t), T = B.clone().sub(A).multiplyScalar(1 - t).addScaledVector(C.clone().sub(B), t).normalize(); const zi = z.clone().lerp(zs, e); zi.addScaledVector(T, -zi.dot(T)).normalize(); rings.push({ c, n: new V3().crossVectors(zi, T).normalize(), z: zi, a: (.029 * sc) * (1 - e) + .0149 * e, b: .0045 * (1 - e) + .0099 * e }); }
  oNeck.geometry.dispose(); oNeck.geometry = sweep(rings); 
}
const gloveM = M({ color: '#21407e', vertexColors: true, roughness: .62 }), gg = gloveGeo(), oG1 = part(gg, gloveM), oG2 = part(gg, gloveM), oBlock = part(blockerGeo(), M({ vertexColors: true, roughness: .42 }));
{ const light = [[oG1, 'glove'], [oG2, 'glove'], [oBlock, 'blocker']].map(([o, k]) => [o, k, o.geometry, o.material]); ownGear = on => { for (const [o, k, g, m] of light) { const h = on ? squad.hd[k].o : null; o.geometry = h ? h.geometry : g; o.material = h ? squad.solo(k) : m; } }; ownGear(squad.hdN > 0); }
// reflet du bâton dans la glace
const ownMirror = new THREE.Group(); rink.mirrorLive.add(ownMirror); const twins = [[oBlade, '#1b1d21'], [oBladeL, '#1b1d21'], [oShaft, '#24262b'], [oNeck, '#17191d'], [oG1, '#21407e'], [oG2, '#21407e']].map(([o, c]) => { const t = new THREE.Mesh(o.geometry, mirrorMat(null, c, { side: THREE.DoubleSide })); t.matrixAutoUpdate = false; t.matrix = o.matrix; ownMirror.add(t); return [o, t]; });

let demo = true, paused = false, inXR = false, ar = false, calib = loadCalibration(), cal = null, helper = false;
const buzz = { stick: null, glove: null };
const game = new Game({
  roster: p => squad.roster(p), sound: (n, p, k) => { fx.event(n, p, k); if (!demo) snd.play(n, p, k); },
  msg: (a, b, d) => { if (demo) return; hud.msg(a, b, d); const m = $('msg'); m.firstElementChild.textContent = a; m.lastElementChild.textContent = b || ''; m.classList.add('on'); clearTimeout(m.t); m.t = setTimeout(() => m.classList.remove('on'), d * 1000); },
  haptic: (k, ms, who) => { for (const w of who === 'both' || (who === 'stick' && duoOn) ? ['stick', 'glove'] : [who]) { const a = buzz[w]?.gamepad?.hapticActuators?.[0]; a?.pulse?.(clamp(k, 0, 1), ms); } },
  speed: v => { const t = `${Math.round(v)} km/h`; radar = [t, 3]; }, place: (p, y) => place(p, y), over: () => setTimeout(() => { if (!demo && game.over) pause(); }, 5000)
});
const weird = new Weird(scene, game, fx, rink.shadowTex, { snd: (n, p, k) => snd.play(n, p, k), haptic: (k, ms) => game.h.haptic(k, ms, 'stick') });
let radar = ['', 0];
// bâton à deux mains : capT = secondes restantes pour saisir la position de jeu
const duo = new TwoHands(TwoHands.load()); let duoOn = false, capT = 0;
// bâton à saisir : serrer une manette pour le prendre, lâcher pour le laisser tomber
const loose = new GrabStick(duo), grabMode = () => opt.grab && !calib?.real && !isG() && !ar;

// ---------- position du joueur ----------
const head = new V3(0, 1.7, 0), headL = new V3(0, 1.7, 0), neutral = new V3(0, 1.7, 0), vel = new V3(), dir = new V3(), me = { head, vel, yaw: 0, blade0: null, blade1: null, fly: 0, fore: -1, gain: 1, scale: 1, assist: true, glove: null, grip: null };
let yawL = 0, skip = 2; const t1 = new V3(), t2 = new V3(), q1 = new THREE.Quaternion(), UPY = new V3(0, 1, 0), desk = { h: 1.72, yaw: 0, fly: 0, charge: 0, swing: 0, cx: 0, cy: -.3, joy: new V3(), cool: 0 }, keys = new Set();
function place(p, yaw) {
  vel.set(0, 0, 0); skip = 2;
  if (inXR) { rig.rotation.y = yaw - yawL; t1.copy(headL).applyAxisAngle(UPY, rig.rotation.y); rig.position.set(p.x - t1.x, lift(), p.z - t1.z); neutral.copy(headL); }
  else { rig.rotation.y = 0; rig.position.set(p.x, 0, p.z); desk.yaw = yaw; }
  rig.updateMatrixWorld(true); head.set(p.x, head.y, p.z); if (!loose.count) loose.serve(headL, yawL, lift());
}
function recenter() { neutral.copy(headL); }
/** Règle le bâton à deux mains une fois pour toutes ; il reste ensuite rigide. */
function setStick() { if (calib?.real || isG()) return; if (grabMode() && loose.count < 2) { loose.straighten(); return; } capT = 2; hud.msg('Réglage du bâton', 'Position de jeu, lame sur la glace, ne bouge plus', 2); }

// ---------- lancement, pause ----------
function startGame() { save(); snd.start(); demo = false; paused = false; document.body.classList.add('play'); hud.closeMenu(); weird.stop(); game.start(opt.mode === 'fou' ? { ...opt, mode: 'match', weird: true } : opt); if (opt.mode === 'fou') weird.start(renderer, camera); if (inXR && grabMode()) { if (!loose.count) { loose.serve(headL, yawL, lift()); hud.msg('Prends ton bâton', 'Serre les boutons sur le côté, et garde-les serrés', 5); } } else if (inXR && !duo.ready) setStick(); if (!inXR) canvasEl.focus(); showHelp(); }
function startDemo() { demo = true; paused = false; document.body.classList.remove('play', 'paused'); weird.stop(); game.start({ role: null, mode: 'match', size: 5, level: 'pro', minutes: 20 }); own.visible = false; if (inXR) { place(new V3(0, 0, 9), 0); } }
function pause() { if (demo || paused) return; paused = true; document.body.classList.add('paused'); drawScore(); if (inXR) hud.openMenu(head, me.yaw); }
function resume() { paused = false; document.body.classList.remove('paused'); hud.closeMenu(); recenter(); skip = 2; }
function showHelp() { $('help').textContent = isG() ? 'A et D : glisser. Souris : mitaine. Espace : papillon. Échap : pause' : (opt.mode === 'solo' ? 'R : ramener la rondelle. ' : '') + 'WASD : patiner. Souris : bâton et direction. Clic maintenu : tirer. Maj : freiner. Espace : appeler la passe. Échap : pause'; $('help').classList.add('on'); clearTimeout(showHelp.t); showHelp.t = setTimeout(() => $('help').classList.remove('on'), 9000); }
function choose(id) {
  const [k, v] = id.split(':');
  if (k === 'h') { opt.height = v === '0' ? 0 : clamp(opt.height + (v === '+' ? 5 : -5), -60, 80); save(); }
  else if (k === 'go') startGame(); else if (k === 'resume') game.over ? startGame() : resume(); else if (k === 'home') { startDemo(); if (inXR) hud.openMenu(head, me.yaw); }
  else if (id === 'cal:grab') { calib = null; clearCalibration(); opt.grab = true; loose.serve(headL, yawL, lift()); save(); syncPage(); snd.play('tap', head, 1); }
  else if (id === 'cal:duo') { if (!opt.grab) duo.reset(); opt.grab = false; calib = null; clearCalibration(); save(); syncPage(); snd.play('tap', head, 1); }
  else if (k === 'cal') { cal = new Calibrator(v === 'real'); hud.closeMenu(); } else if (k === 'exit') renderer.xr.getSession()?.end();
  else { const r = ROWS.find(r => r[1] === k); opt[k] = r[2].find(o => String(o[0]) === v)[0]; save(); syncPage(); if (k === 'gfx') { if (v !== 'fluide') gfx.cap = 3; gfx.start(inXR, v); if (inXR && (v === 'ultra' || v === 'beau')) hud.msg('Image : ' + (v === 'ultra' ? 'Ultra belle' : 'Belle'), 'Netteté complète à ta prochaine entrée en VR', 3); } }
}
function drawMenu() {
  const c = seen;
  const rows = ROWS.map(([label, k, o]) => ({ label, opts: o.map(([v, text]) => ({ id: `${k}:${v}`, text, on: opt[k] === v })) }));
  rows.push({ label: 'Bâton', opts: [{ id: 'cal:duo', text: 'Deux manettes', on: !calib?.real && !opt.grab }, { id: 'cal:grab', text: 'À saisir', on: !calib?.real && opt.grab }, { id: 'cal:real', text: 'Vrai bâton', on: calib?.real }] });
  rows.push({ label: 'Hauteur', opts: calib?.real ? [{ id: 'h:0', text: 'Réglée par ton vrai bâton', on: true }] : [{ id: 'h:-', text: 'Plus bas' }, { id: 'h:0', text: opt.height ? `${opt.height > 0 ? '+' : '−'}${Math.abs(opt.height)} cm` : 'Normale', on: true }, { id: 'h:+', text: 'Plus haut' }] });
  if (ar) hud.setMenu('Calibration', c, [rows.at(-2)], [{ id: 'exit', text: 'Terminer', primary: true }]);
  else hud.setMenu(paused ? (game.over ? 'Match terminé' : 'Pause') : 'Glace vive', paused ? `${game.score[0]} à ${game.score[1]}` : c, rows, paused ? [{ id: 'resume', text: game.over ? 'Rejouer' : 'Continuer', primary: true }, { id: 'go', text: 'Nouveau' }, { id: 'home', text: 'Accueil' }] : [{ id: 'go', text: 'Sauter sur la glace', primary: true }]);
}

// ---------- entrées XR ----------
let seen = '';
/** Arrêt sec : les deux patins de travers, 7,4 m/s à zéro en une demi-seconde environ. */
const STOP = 15; let braking = false;
function brake(dt, on) {
  const v = vel.length(), go = on && v > .05; if (go) { vel.multiplyScalar(Math.max(0, v - STOP * dt) / v); if (!braking && v > 1.2) { snd.play('stop', t2.copy(head).setY(.05), v); game.h.haptic(clamp(v / 8, .25, .8), 60 + v * 45, 'both'); } } braking = on; return on;
}
const lasers = [0, 1].map(i => { const c = renderer.xr.getController(i), g = new THREE.CylinderGeometry(.002, .004, 1, 6); g.rotateX(-Math.PI / 2); g.translate(0, 0, -.5); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff9d00', transparent: true, opacity: .85, depthTest: false })); m.renderOrder = 23; m.visible = false; const b = new THREE.Mesh(new THREE.CapsuleGeometry(.02, .07, 4, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#12233f' })); b.visible = false; c.add(m, b); rig.add(c); const e = { c, m, b, click: false, on: false, o: new V3(), d: new V3(), len: 3 }; c.addEventListener('selectstart', () => { e.click = true; }); c.addEventListener('connected', ev => { e.on = ev.data.targetRayMode === 'tracked-pointer'; e.hand = ev.data.handedness; }); c.addEventListener('disconnected', () => { e.on = false; }); return e; });
const grips = [0, 1].map(i => { const g = renderer.xr.getControllerGrip(i), h = renderer.xr.getHand(i); rig.add(g, h); const e = { g, h, src: null }; g.addEventListener('connected', ev => { e.src = ev.data; }); g.addEventListener('disconnected', () => { e.src = null; }); h.addEventListener('connected', ev => { if (ev.data.hand) e.hsrc = ev.data; }); h.addEventListener('disconnected', () => { e.hsrc = null; }); return e; });
const prevBtn = {}; const hit = (k, on) => { const r = on && !prevBtn[k]; prevBtn[k] = on; return r; };
function poses() { const o = {}; for (const e of grips) if (e.src && !e.src.hand && e.g.visible && e.src.handedness !== 'none') o[e.src.handedness] = { p: e.g.position.clone(), q: e.g.quaternion.clone(), src: e.src }; return o; }
function hands() { const o = {}; for (const e of grips) { const a = e.h.joints?.['middle-finger-phalanx-proximal'], b = e.h.joints?.wrist; if (e.hsrc && a?.visible && b?.visible) o[e.hsrc.handedness] = a.position.clone().multiplyScalar(.75).addScaledVector(b.position, .25).addScaledVector(t1.set(0, -1, 0).applyQuaternion(a.quaternion), .03); } return o; }
const bladeNow = new THREE.Matrix4(), bladeOld = new THREE.Matrix4(), topW = new V3(), mt = new THREE.Matrix4(); let lowGap = .47, liftT = 0, tapV = 0, wasY = 1;

function xrInput(dt, frame) {
  const vp = frame.getViewerPose(renderer.xr.getReferenceSpace()); if (!vp) return false;
  headL.copy(vp.transform.position); q1.copy(vp.transform.orientation); t1.set(0, 0, -1).applyQuaternion(q1); if (Math.hypot(t1.x, t1.z) > .2) yawL = Math.atan2(-t1.x, -t1.z); dir.copy(t1);
  const P = poses(), HA = hands(), H = Object.keys(P).length ? {} : HA; let okBtn = false, nav = null, stop = false, sx = 0, sy = 0, turn = 0, menuBtn = false;
  for (const s in P) { const g = P[s].src.gamepad; if (!g) continue; const b = i => !!g.buttons[i]?.pressed; if (hit(s + 'a', b(4))) { okBtn = true; if (!hud.menu.visible) { recenter(); setStick(); } } if (hit(s + 'b', b(5))) menuBtn = true; if (b(3) || (s === 'left' && b(0))) stop = true; const ax = g.axes[2] || 0, ay = g.axes[3] || 0; if (hud.menu.visible) { if (hit(s + 'n', Math.hypot(ax, ay) > .6)) nav = Math.abs(ax) > Math.abs(ay) ? [Math.sign(ax), 0] : [0, Math.sign(ay)]; continue; } if ((s === 'left' || !P.left) && Math.hypot(ax, ay) > .2) { sx = s === 'left' ? ax : 0; sy = ay; } if (s === 'right' && Math.abs(ax) > .7 && Math.abs(ay) < .5) { if (hit('snap', true)) turn = -Math.sign(ax) * Math.PI / 6; } else if (s === 'right') prevBtn.snap = false; }
  if (turn) { t1.copy(headL).applyAxisAngle(UPY, rig.rotation.y).add(rig.position); rig.rotation.y += turn; t2.copy(headL).applyAxisAngle(UPY, rig.rotation.y); rig.position.x = t1.x - t2.x; rig.position.z = t1.z - t2.z; skip = 2; }
  const pts = {}; for (const w of ['left', 'right']) if (P[w]) pts[w] = P[w]; else if (HA[w]) pts[w] = { p: HA[w] };
  const nm = w => P[w] ? 'manette' : HA[w] ? 'main' : 'absente'; seen = `Gauche : ${nm('left')}   Droite : ${nm('right')}`;
  const live = !demo && !paused && !cal && !ar;
  // pendant la mise au jeu, le centre suit le joueur : on repart toujours de sa vraie posture
  if (live && game.state === 'faceoff') neutral.lerp(headL, 1 - Math.exp(-dt * 4));
  if (live) brake(dt, stop);
  // patinage : on se penche, on part. Près du centre, on glisse.
  const goalie = isG(); t1.set(0, 0, 0); let amount = 0;
  if (live && stop) { /* freinage : aucune poussée */ }
  else if (live && game.state !== 'faceoff') {
    if (Math.hypot(sx, sy) > .2) { t1.set(sx, 0, sy).applyAxisAngle(UPY, yawL + rig.rotation.y); amount = Math.min(1, t1.length()); t1.normalize(); }
    else if (!goalie && opt.skate === 'lean') { t1.subVectors(headL, neutral).setY(0); const l = t1.length(); amount = clamp((l - .07) / .22, 0, 1); if (l > 0) t1.divideScalar(l); t1.applyAxisAngle(UPY, rig.rotation.y); }
    const mx = goalie ? 2.4 : 7.4, ac = amount > 0 ? (goalie ? 14 : 5.5) : (goalie ? 14 : opt.skate === 'lean' ? 1.6 : 2.6); t1.multiplyScalar(amount * mx).sub(vel).setY(0); const l = t1.length(); if (l > ac * dt) t1.multiplyScalar(ac * dt / l); vel.add(t1);
  } else vel.set(0, 0, 0);
  rig.position.addScaledVector(vel, dt); rig.position.y = lift(); rig.updateMatrixWorld(true);
  head.copy(headL).applyMatrix4(rig.matrixWorld); limit(); me.yaw = yawL + rig.rotation.y; dir.applyAxisAngle(UPY, rig.rotation.y);
  me.fly = goalie ? clamp((neutral.y - headL.y - .1) / .28, 0, 1) : 0;
  // bâton
  const side = opt.shoots; let ok = false; me.glove = me.grip = null; bladeOld.copy(bladeNow); buzz.stick = buzz.glove = null;
  const bound = calib?.real && P[calib.hand]; const cap = capT > 0 && !hud.menu.visible; duoOn = false; lowGap = .47;
  const up = lift(), hp = {}; for (const w in pts) hp[w] = { p: pts[w].p.clone().setY(pts[w].p.y + up), q: pts[w].q };
  const grab = grabMode() && !cal; handsFree.length = 0; game.bars = null;
  // en mode à saisir, le réglage (A ou X, deux mains sur le bâton) ne sert qu'à en fixer la longueur et l'angle
  const both = !goalie && !bound && (!grab || (cap && loose.count === 2)) && duo.update(hp, cap, bladeNow, dt, up);
  if (cap && (capT -= dt) <= 0) { capT = 0; if (both && duo.ready) { if (grab) loose.straighten(true); else opt.shoots = duo.top === 'left' ? 1 : -1; if (game.me) game.me.shoots = opt.shoots; duo.save(); save(); syncPage(); hud.msg('Bâton réglé', 'Il ne changera plus. A ou X pour recommencer', 2); } }
  if (grab) {
    const gp = {}; for (const w in P) gp[w] = { p: P[w].p, q: P[w].q, grip: P[w].src.gamepad?.buttons[1]?.value || 0 }; const was = loose.near.left + '' + loose.near.right;
    for (const e of loose.update(dt, gp, rig.matrixWorld, up, headL, yawL, live)) { if (e === 'grab') { skip = 2; snd.play('tap', loose.topW, .6); } else if (e === 'land') snd.play('tap', t1.setFromMatrixPosition(loose.blade), clamp(loose.hit / 4, .2, 1)); }
    bladeNow.copy(loose.blade); topW.copy(loose.topW); ok = loose.mode === 'held'; game.bars = loose.bars(); const A = loose.held[loose.top], o = loose.top === 'left' ? 'right' : 'left', B = loose.held[o];
    buzz.stick = A ? P[loose.top]?.src : null; buzz.glove = B ? P[o]?.src : null; duoOn = !!(A && B); for (const w in P) { if (!loose.held[w]) { handsFree.push(P[w]); if (loose.near[w] && !was.includes('true')) P[w].src.gamepad?.hapticActuators?.[0]?.pulse?.(.2, 20); } }
  } else if (both) { // deux mains sur le manche
    ok = duoOn = true; mt.copy(rig.matrixWorld); mt.elements[13] = 0; bladeNow.premultiply(mt); topW.copy(duo.topP).applyMatrix4(mt); lowGap = duo.gap; const low = duo.top === 'left' ? 'right' : 'left'; buzz.stick = P[duo.top]?.src; buzz.glove = P[low]?.src;
  } else if (P.left || P.right) {
    const pref = goalie ? (side > 0 ? 'right' : 'left') : 'right', sh = bound ? calib.hand : P[pref] ? pref : P.right ? 'right' : 'left', other = sh === 'right' ? 'left' : 'right', p = P[sh], o = pts[other]; ok = true; buzz.stick = p.src; if (o) { buzz.glove = o.src; me.glove = o.p.clone().applyMatrix4(rig.matrixWorld); }
    topW.copy(p.p).applyMatrix4(rig.matrixWorld); me.grip = topW.clone();
    if (bound) bladeNow.compose(p.p, p.q, t1.set(1, 1, 1)).multiply(calib.matrix).premultiply(rig.matrixWorld);
    else { t1.set(0, 0, -1).applyQuaternion(p.q).applyAxisAngle(UPY, rig.rotation.y); if (t1.y > -.25) { t1.y = -.25; t1.normalize(); } frameFromShaft(topW, t1, 1.25, bladeNow); }
  } else if (goalie && (H.left || H.right)) {
    const a = side > 0 ? H.left : H.right, b = side > 0 ? H.right : H.left; topW.copy(b || a).applyMatrix4(rig.matrixWorld); me.grip = topW.clone(); if (a && b) me.glove = a.clone().applyMatrix4(rig.matrixWorld); t1.set(-side * .15, -.9, -.4).normalize().applyAxisAngle(UPY, me.yaw); frameFromShaft(topW, t1, 1, bladeNow); ok = true;
  }
  if (cal) { calibrate(dt, P, H, side); }
  if (ok) { floorClamp(); // coup de lame sur la glace : appel de passe
    t1.setFromMatrixPosition(bladeNow); const vy = (t1.y - wasY) / dt; if (t1.y < .035 && tapV < -1.1 && live) { snd.play('tap', t1, 1); game.h.haptic(.35, 25, 'stick'); game.tap(); } tapV = t1.y < .035 ? 0 : Math.min(vy, tapV * .8); wasY = t1.y;
    liftT = live && t1.y > head.y + .3 ? liftT + dt : 0; if (liftT > 1.8) { liftT = 0; menuBtn = true; } }
  me.empty = grab && !ok; drawOwn((ok || grab) && !hud.menu.visible && (!demo || !!cal || ar) || !!cal, goalie); if (grab && own.visible) drawHands();
  if (skip > 0) { skip--; bladeOld.copy(bladeNow); } me.blade0 = ok ? bladeOld : null; me.blade1 = ok ? bladeNow : null;
  if (menuBtn && !demo) paused ? resume() : pause();
  const menu = hud.menu.visible && !cal, rays = []; for (const l of lasers) { l.b.visible = l.m.visible = menu && l.on && l.c.visible; if (l.m.visible) { l.c.getWorldPosition(l.o); l.d.set(0, 0, -1).transformDirection(l.c.matrixWorld); rays.push(l); } else { if (l.click && live && opt.mode === 'solo' && (l.hand !== 'left' || !P.right)) game.bring(); l.click = false; } }
  if (menu) { drawMenu(); const id = hud.choose(dt, head, dir, rays, nav, okBtn, !rays.length || !!bound); for (const l of rays) { l.m.scale.z = l.len; l.click = false; } if (id) { snd.start(); snd.play('tap', head, 1); choose(id); } }
  // repères
  const lean = live && !goalie && opt.skate === 'lean'; hud.ring.visible = hud.dot.visible = lean; if (lean) { t1.copy(neutral).applyMatrix4(rig.matrixWorld); hud.ring.position.set(t1.x, .012, t1.z); hud.dot.position.set(head.x, .014, head.z); }
  hud.vig.visible = !!opt.comfort && live; hud.vig.material.opacity = THREE.MathUtils.lerp(hud.vig.material.opacity, clamp((vel.length() - 1.5) / 6, 0, .7), 1 - Math.exp(-dt * 6));
  return live;
}
function calibrate(dt, P, H, side) {
  if (!Object.keys(P).length && H.left && H.right) { // mains suivies : on règle seulement la longueur du manche
    cal.ht = (cal.ht || 0) + dt; hudCal(['Prends ta position de jeu', `Lame au sol, deux mains sur le manche : ${Math.max(0, Math.ceil(4 - cal.ht))} s`]); if (cal.ht > 4) { const a = side > 0 ? H.left : H.right, b = side > 0 ? H.right : H.left, d = b.clone().sub(a).normalize(); if (d.y < -.25) { opt.handLen = clamp(a.y / -d.y, .8, 1.6); save(); endCal('Longueur du bâton réglée'); } else cal.ht = 0; } return;
  }
  cal.update(dt, P); hudCal(cal.text); if (cal.phase === 'done') { calib = loadCalibration() || cal.result; if (cal.t > 1.6) endCal(); }
}
let calTxt = ''; function hudCal(t) { const k = t.join('|'); if (k !== calTxt) { calTxt = k; hud.msg(t[0], t[1], 60); } else hud.tl = 1; }
function endCal(m) { cal = null; calTxt = ''; hud.msg(m || 'Bâton prêt', 'Vérifie que la lame suit la tienne', 2.5); syncPage(); hud.openMenu(head, me.yaw); }
function floorClamp() { t1.setFromMatrixPosition(bladeNow); const toe = t2.set(.3, 0, 0).applyMatrix4(bladeNow).y, low = Math.min(t1.y, toe); if (low < 0) { bladeNow.elements[13] -= low; topW.y -= low; } // tout le bâton remonte, sans s'étirer
  }
function limit() { const n = t2, d = rinkSDF(head.x, head.z, n) + .35; if (d > 0) { rig.position.addScaledVector(n, -d); head.addScaledVector(n, -d); const v = vel.dot(n); if (v > 0) vel.addScaledVector(n, -v); rig.updateMatrixWorld(true); } if (!isG() && !demo) { t1.copy(head); game.cage(t1, .3); rig.position.x += t1.x - head.x; rig.position.z += t1.z - head.z; head.x = t1.x; head.z = t1.z; rig.updateMatrixWorld(true); } }
const bx = new V3(), by = new V3(), bz = new V3();
function drawOwn(on, goalie) {
  own.visible = ownMirror.visible = on; if (!on) return; const left = opt.shoots < 0; me.fore = left ? 1 : -1; me.scale = goalie ? 1.25 : 1; oBlade.visible = !left; oBladeL.visible = left; const b = left ? oBladeL : oBlade; b.matrix.copy(bladeNow).scale(t1.set(me.scale, me.scale, 1)); b.matrixWorldNeedsUpdate = true; const tm = goalie ? lightTape : darkTape; if (bladeMat.map !== tm) { bladeMat.map = tm; bladeMat.needsUpdate = true; }
  t2.setFromMatrixPosition(bladeNow); by.subVectors(topW, t2); const L = by.length() + .12; by.normalize(); bz.setFromMatrixColumn(bladeNow, 0); bz.addScaledVector(by, -bz.dot(by)).normalize(); bx.crossVectors(by, bz);
  const at = (o, d, sy = 1) => { o.matrix.makeBasis(bx, by, bz).scale(t1.set(1, sy, 1)).setPosition(bx2.copy(t2).addScaledVector(by, d)); o.matrixWorldNeedsUpdate = true; };
  at(oShaft, .145, L - .15); at(oTape, L - .1); neck(bx2.copy(by).transformDirection(mt.copy(bladeNow).invert()), me.scale); oNeck.matrix.copy(bladeNow); oNeck.matrixWorldNeedsUpdate = true; at(oG1, L - .13); at(oG2, L - .13 - lowGap); oG1.matrix.multiply(TURN); oG2.matrix.multiply(TURN); oG2.visible = !goalie; oG1.visible = !goalie; oBlock.visible = goalie; at(oBlock, L - .14); for (const [o, t] of twins) { t.visible = o.visible; t.geometry = o.geometry; t.matrixWorldNeedsUpdate = true; }
}
const bx2 = new V3(), handsFree = [];
/** Bâton à saisir : un gant par manette, sur le manche si elle le tient, sinon là où est la main. */
function drawHands() {
  const gs = [oG1, oG2]; let i = 0; t2.setFromMatrixPosition(bladeNow); by.subVectors(topW, t2).normalize(); bz.setFromMatrixColumn(bladeNow, 0); bz.addScaledVector(by, -bz.dot(by)).normalize(); bx.crossVectors(by, bz);
  for (const w in loose.held) gs[i++].matrix.makeBasis(bx, by, bz).setPosition(bx2.copy(topW).addScaledVector(by, -loose.held[w].s)).multiply(TURN);
  for (const h of handsFree) if (i < 2) gs[i++].matrix.compose(h.p, h.q, t1.set(1, 1, 1)).multiply(GRIP).premultiply(rig.matrixWorld);
  for (const o of gs) { o.visible = i-- > 0; o.matrixWorldNeedsUpdate = true; } for (const [o, t] of twins) { t.visible = o.visible; t.matrixWorldNeedsUpdate = true; }
}
const TURN = new THREE.Matrix4().makeRotationY(Math.PI); // poignet vers le joueur, pas vers la palette
const GRIP = new THREE.Matrix4().makeRotationX(-Math.PI / 2); // axe du manche = axe de la poignée, pouce vers le haut

// ---------- entrées écran ----------
const canvasEl = $('view'), ray = new THREE.Raycaster(), aim = new V3(), ndc = new THREE.Vector2();
addEventListener('keydown', e => { if (demo) return; if (e.code === 'Escape' || e.code === 'KeyP') { paused ? resume() : pause(); return; } if (paused) return; if (e.code === 'KeyR' && opt.mode === 'solo') game.bring(); if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && !isG()) { snd.play('tap', game.me.blade, 1); game.tap(); } } if (e.code.startsWith('Arrow')) e.preventDefault(); keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const cur = e => { desk.cx = e.clientX / innerWidth * 2 - 1; desk.cy = 1 - e.clientY / innerHeight * 2; };
canvasEl.addEventListener('pointermove', cur); canvasEl.addEventListener('pointerdown', e => { cur(e); if (!demo && !paused) desk.charge = .001; }); addEventListener('pointerup', e => { if (e.target.closest?.('#joy')) return; if (desk.charge > 0) shoot(); desk.charge = 0; });
const joy = $('joy'); joy.addEventListener('pointerdown', e => { joy.setPointerCapture(e.pointerId); jm(e); }); joy.addEventListener('pointermove', e => { if (joy.hasPointerCapture(e.pointerId)) jm(e); }); for (const n of ['pointerup', 'pointercancel']) joy.addEventListener(n, () => { desk.joy.set(0, 0, 0); joy.firstElementChild.style.transform = ''; });
function jm(e) { const r = joy.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), y = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1); desk.joy.set(x, 0, y); joy.firstElementChild.style.transform = `translate(${x * 34}px,${y * 34}px)`; }
$('pause').onclick = () => pause();
function shoot() { const k = game.puck, m = game.me; if (demo || paused || !m || m.goalie) return; desk.swing = .22; if (Math.hypot(k.pos.x - m.pos.x, k.pos.z - m.pos.z) > 2.7 || k.pos.y > .6) return; if (game.screenShot(aim, 11 + 24 * Math.min(1, desk.charge / .8))) { desk.cool = .5; game.h.speed(k.speed * 3.6); } }
function deskInput(dt) {
  const live = !demo && !paused; if (demo) { own.visible = ownMirror.visible = false; return false; } const goalie = isG(), K = (...c) => c.some(x => keys.has(x)) ? 1 : 0;
  if (live) {
    if (goalie) { const w = Math.atan2(-(game.puck.pos.x - head.x), -(game.puck.pos.z - head.z)); desk.yaw += (clamp(w, -.8, .8) - desk.yaw) * (1 - Math.exp(-dt * 5)); } else desk.yaw += (K('KeyQ', 'ArrowLeft') - K('KeyE', 'ArrowRight')) * 2.2 * dt - Math.sign(desk.cx) * Math.max(0, Math.abs(desk.cx) - .3) ** 1.5 * 3.4 * dt;
    t1.set(K('KeyD') - K('KeyA') + desk.joy.x, 0, K('KeyS', 'ArrowDown') - K('KeyW', 'ArrowUp') + desk.joy.z); const l = t1.length(); if (l > 1) t1.divideScalar(l); t1.applyAxisAngle(UPY, desk.yaw).multiplyScalar(goalie ? 2.8 : 7.4); const ac = l ? (goalie ? 16 : 9) : (goalie ? 16 : 2.4); t1.sub(vel); const d = t1.length(); if (d > ac * dt) t1.multiplyScalar(ac * dt / d); if (game.state === 'faceoff') vel.set(0, 0, 0); else if (!brake(dt, !!K('ShiftLeft', 'ShiftRight'))) vel.add(t1);
    desk.fly += ((goalie && K('Space', 'KeyS') || goalie && desk.joy.y > .6 ? 1 : 0) - desk.fly) * (1 - Math.exp(-dt * 14)); if (desk.charge) desk.charge += dt; desk.swing = Math.max(0, desk.swing - dt); desk.cool = Math.max(0, desk.cool - dt);
    rig.position.addScaledVector(vel, dt);
  }
  rig.rotation.y = 0; camera.position.set(0, desk.h - (goalie ? .25 : 0) - .32 * desk.fly, 0); camera.rotation.set(goalie ? -.2 : -.34, desk.yaw, 0, 'YXZ'); head.copy(camera.position).add(rig.position); rig.updateMatrixWorld(true); limit(); me.yaw = desk.yaw; me.fly = desk.fly;
  ray.setFromCamera(ndc.set(desk.cx, desk.cy), camera); const o = ray.ray.origin, r = ray.ray.direction, c = Math.cos(desk.yaw), s = Math.sin(desk.yaw), side = opt.shoots; let tg = (-RINK.goal - o.z) / r.z; if (tg > 0 && tg < 70) aim.copy(o).addScaledVector(r, tg); if (!(tg > 0 && tg < 70) || aim.y < 0) aim.copy(o).addScaledVector(r, r.y < 0 ? -o.y / r.y : 20); aim.y = clamp(aim.y, .02, 3);
  bladeOld.copy(bladeNow); dir.set(-s, 0, -c);
  if (goalie) { t1.copy(r).multiplyScalar(.75 / Math.max(.4, r.dot(dir))).add(o); t1.y = clamp(t1.y, .12, 1.5); (me.glove ??= new V3()).lerp(t1, 1 - Math.exp(-dt * 18)); topW.set(head.x + c * side * .32 - s * .4, .78 - .2 * desk.fly, head.z - s * side * .32 - c * .4); me.grip = topW.clone(); t1.set(-side * .2 * c - s * .25, -1, side * .2 * s - c * .25).normalize(); frameFromShaft(topW, t1, 1, bladeNow); bx.set(-side * c, 0, side * s); by.set(0, 1, 0); bz.crossVectors(bx, by); t2.setFromMatrixPosition(bladeNow); bladeNow.makeBasis(bx, by, bz).setPosition(t2); }
  else {
    me.glove = me.grip = null; if (r.y < -.02) t1.copy(o).addScaledVector(r, -o.y / r.y); else t1.copy(o).addScaledVector(r, 3); t1.sub(head).setY(0); const l = clamp(t1.length(), .9, 2); t1.setLength(l); if (desk.charge) t1.addScaledVector(bx.set(side * c - s * -.4, 0, -side * s + c * .4), Math.min(.4, desk.charge)); if (desk.swing) t1.addScaledVector(dir, .5 * Math.sin(desk.swing / .22 * Math.PI)); t1.add(head).setY(0);
    bz.setFromMatrixPosition(bladeNow); if (skip > 0 || bz.distanceTo(t1) > 3) bz.copy(t1); bz.addScaledVector(vel, live ? dt : 0).lerp(t1, 1 - Math.exp(-dt * 20)); bx.set(side * c - s * .25, 0, -side * s - c * .25).normalize(); by.set(0, 1, 0); t2.copy(bz).setY(0); bladeNow.makeBasis(bx, by, bz.crossVectors(bx, by)).setPosition(t2); topW.set(head.x - c * side * .1 - s * .32, 1.12, head.z + s * side * .1 - c * .32);
    // aide écran : la rondelle proche reste sur la lame
    const k = game.puck; if (live && !k.holder && !k.inNet && !desk.cool && k.pos.y < .3 && game.state === 'play') { t1.set(.16, 0, me.fore * .05).applyMatrix4(bladeNow); const d = Math.hypot(k.pos.x - t1.x, k.pos.z - t1.z), rv = Math.hypot(k.vel.x - vel.x, k.vel.z - vel.z); if (d < .75 && rv < 14) { const a = 1 - Math.exp(-dt * 16); k.pos.x += (t1.x - k.pos.x) * a; k.pos.z += (t1.z - k.pos.z) * a; k.vel.lerp(vel, a); layFlat(k); if (k.last !== game.me) snd.play('stick', k.pos, 3); game.touched(game.me); game.poss = 0; me.magnet = true; } else me.magnet = false; }
  }
  drawOwn(true, goalie); if (skip > 0) { skip--; bladeOld.copy(bladeNow); } me.blade0 = me.magnet && !goalie ? null : bladeOld; me.blade1 = bladeNow; return live;
}

// ---------- boucle ----------
let last = 0, clock = 0, demoA = 0; const eye = new V3(), focus = new V3();
function tick(now, frame) {
  gfx.tick((now - last) / 1000); const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; clock += dt; me.gain = opt.power === 'aide' ? 1.9 : 1; me.assist = opt.power === 'aide';
  const xr = inXR && frame, live = xr ? xrInput(dt, frame) : inXR ? false : deskInput(dt);
  if (demo || live) game.step(dt, live ? me : null, clock);
  const p = game.puck; rink.puck.position.copy(p.pos); rink.puck.quaternion.copy(p.q); rink.puck.visible = !ar;
  radar[1] -= dt; const v = game.view; if (v) rink.score(v.h, v.a, v.clock, v.period, demo ? 'GLACE VIVE' : radar[1] > 0 ? `DERNIER TIR ${radar[0]}` : weird.line || game.line);
  if (!demo && v) { $('sb').textContent = isMatch() ? `Carcajous ${v.h}   ${v.clock}   ${v.a} Bruyants` : game.line; }
  if (demo && !inXR) { demoA += (p.pos.z - demoA) * (1 - Math.exp(-dt * .9)); desk.px = (desk.px || 0) + (desk.cx - (desk.px || 0)) * (1 - Math.exp(-dt * 2)); camera.position.set(9.6, 2.5, clamp(demoA * .75 + 6.5, -20, 24) + desk.px * .7); camera.lookAt(t1.set(-1.5 + p.pos.x * .3, .7, demoA)); if (innerWidth > 760) camera.rotateY(.3); else camera.rotateX(-.36); rig.position.set(0, 0, 0); rig.rotation.y = 0; }
  // flèche vers une rondelle hors du champ de vision
  if (live) { t1.subVectors(p.pos, head).setY(0); const a = Math.atan2(-t1.x, -t1.z), d = Math.atan2(Math.sin(a - me.yaw), Math.cos(a - me.yaw)); hud.arrow.visible = Math.abs(d) > .7 && t1.length() > 1.5; if (hud.arrow.visible) { hud.arrow.position.set(head.x - Math.sin(me.yaw + clamp(d, -.6, .6)) * 1.5, .013, head.z - Math.cos(me.yaw + clamp(d, -.6, .6)) * 1.5); hud.arrow.rotation.y = a; } } else hud.arrow.visible = false;
  hud.update(dt, head, me.yaw, inXR); if (!demo && snd.ctx) { snd.listener(head, dir); snd.mood(game.excite, vel.length(), dt); }
  // zone ombrée : autour du joueur, un peu devant lui
  if (!ar) { squad.eye.setFromMatrixPosition(camera.matrixWorld); if (live) weird.update(dt, head); squad.update(game.players, p.pos); weird.hands(); if (demo && !inXR) { eye.setFromMatrixPosition(camera.matrixWorld); focus.set(clamp(p.pos.x, -5, 5), 0, demoA); } else { eye.copy(head); focus.set(head.x - Math.sin(me.yaw) * 3, 0, head.z - Math.cos(me.yaw) * 3); } const fresh = game.t0 !== game.period + ':' + game.start0; if (fresh) { game.t0 = game.period + ':' + game.start0; fx.resurface(); }
    rink.calm = !demo && opt.mode === 'drill'; rink.update(clock, game.excite, game.lamp, eye, focus, (weird.on && weird.disco > 0) || !demo && isMatch() && game.period === 1 && game.state === 'faceoff' && game.score[0] + game.score[1] === 0 && game.clock > game.full - .01); fx.update(clock, demo || live ? dt : 0, game.players, { lamp: rink.calm ? 0 : game.lamp, excite: game.excite, eye, h: xr ? renderer.xr.getCamera().cameras[0]?.viewport?.w || 1800 : renderer.domElement.height }); }
  renderer.render(scene, camera);
}
function size() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', () => { if (!inXR) size(); }); size(); startDemo(); renderer.setAnimationLoop(tick);

// ---------- sessions XR ----------
async function enter(kind) {
  snd.start(); $('vrnote').textContent = '';
  try {
    const s = await navigator.xr.requestSession(kind, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] }); ar = kind === 'immersive-ar'; inXR = true; hud.vig.visible = false; if (ar) { scene.background = null; rink.group.visible = squad.group.visible = false; }
    s.addEventListener('end', () => { inXR = false; ar = false; cal = null; calTxt = ''; hud.closeMenu(); hud.ring.visible = hud.dot.visible = hud.vig.visible = false; hud.toast.visible = false; scene.background = bg; rink.group.visible = squad.group.visible = true; camera.position.set(0, 1.7, 0); camera.quaternion.identity(); startDemo(); gfx.start(false, opt.gfx); size(); syncPage(); });
    s.addEventListener('visibilitychange', () => { if (s.visibilityState !== 'visible' && !demo) pause(); });
    renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFramebufferScaleFactor(opt.gfx === 'ultra' ? 1.45 : opt.gfx === 'beau' ? 1.25 : 1); await renderer.xr.setSession(s); gfx.start(true, opt.gfx); demo = true; startDemo(); setTimeout(() => { if (!inXR) return; place(new V3(0, 0, ar ? 0 : 9), 0); recenter(); hud.openMenu(head, me.yaw); }, 600);
  } catch (e) { inXR = ar = false; $('vrnote').textContent = 'Le casque a refusé la session : ' + (e.message || e.name); }
}
const can = async k => { try { return !!(await navigator.xr?.isSessionSupported(k)); } catch { return false; } };
const [vr, arOk] = await Promise.all([can('immersive-vr'), can('immersive-ar')]);
$('vr').disabled = !vr; $('arcal').hidden = !arOk; $('vr').onclick = () => enter('immersive-vr'); $('arcal').onclick = () => enter('immersive-ar');
if (!vr) $('vrnote').textContent = self !== top ? 'Cet aperçu bloque la VR. Essaie à l’écran, puis ouvre le jeu hébergé dans le navigateur du Quest.' : isSecureContext ? 'Ouvre cette page dans le navigateur du Meta Quest pour jouer en VR.' : 'La VR exige une adresse HTTPS.';
$('go').onclick = startGame; $('cont').onclick = () => choose('resume'); $('again').onclick = startGame; $('quit').onclick = startDemo;
$('opts').innerHTML = ROWS.map(([l, k, o]) => `<fieldset><legend>${l}</legend>${o.map(([v, t]) => `<label><input type="radio" id="${k}-${v}" name="${k}" value="${v}"><span>${t}</span></label>`).join('')}</fieldset>`).join('');
$('opts').addEventListener('change', e => choose(`${e.target.name}:${e.target.value}`));
function drawScore() { const s = game.stats; $('ptitle').textContent = game.over ? 'Match terminé' : 'Pause'; $('pstats').textContent = isMatch() ? `${game.score[0]} à ${game.score[1]}. ` + (isG() ? `${s.saves} arrêts.` : `${s.goals} buts, ${s.shots} tirs cadrés, ${s.steals} rondelles volées.`) + (s.best ? ` Meilleur tir : ${Math.round(s.best * 3.6)} km/h.` : '') : game.line; $('cont').textContent = game.over ? 'Rejouer' : 'Continuer'; }
function syncPage() { for (const [, k] of ROWS) { const r = $(`${k}-${opt[k]}`); if (r) r.checked = true; } $('stickst').textContent = calib ? (calib.real ? `Vrai bâton calibré, précision ${Math.round(calib.rms * 1000)} mm.` : '') : 'Bâton tenu avec les deux manettes, ou attache-en une à ton vrai bâton.'; }
syncPage(); document.body.classList.add('ready');
window.__gv = { weird, loose, fx, gfx, rink, duo, squad, game, me, opt, rig, hud, head, vel, renderer, scene, camera, get calib() { return calib; }, get cal() { return cal; }, get state() { return { demo, paused, inXR, ar }; }, choose, bladeNow };
