// Joueurs procéduraux : squelette par cinématique inverse, rendu par instances (un appel par type de pièce).
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { drawLogo, drawBear } from './logo.js';
import { detailed } from './detail.js';
import { bendAt, BLADE } from './physics.js';
import { paint, canvas, tex, font, grad, grain, relief, surf, curve, rbox, tint, celled, mirrorMat, rim } from './gfx.js';
const K = 1.07; // patineurs : 1,88 m debout, plus les patins

export const MAX = 12;
const pool = Array.from({ length: 96 }, () => new THREE.Vector3()); let pi = 0;
const v = (x = 0, y = 0, z = 0) => pool[pi++ % 96].set(x, y, z);
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), WHITE = new THREE.Color(1, 1, 1);
const TAU = Math.PI * 2, sm = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

// ---------- géométries ----------
const P_TORSO = curve([[0, .16], [.03, .212], [.14, .228], [.45, .236], [.7, .262], [.86, .262], [.95, .19], [1, .105], [1.03, .06]]);
/** Chandail : épaulettes, plis et taille bouffante. */
const torsoGeo = (nu = 32, nv = 18) => surf(nu, nv, (u, v) => { const a = u * TAU, y = v * 1.03, f = (1 - v) * (.007 * Math.sin(a * 5 + y * 11) + .005 * Math.sin(a * 9 - y * 17)) + .004 * Math.sin(a * 3 + y * 23) * sm(.95, .6, v), r = P_TORSO(y) + f, w = 1 + .09 * sm(.55, .82, y), x = Math.sin(a) * r * w; return [x, y - .5 * x * x * sm(.6, .95, y), Math.cos(a) * r * (.7 - .03 * Math.cos(a) * sm(.5, .8, y))]; });
const limbGeo = (a, b, c, fold, nu = 18, nv = 14) => { const r = curve([[-.24, 0], [-.17, a * .5], [-.06, a * .88], [.1, a], [.5, b], [.93, c], [1, c * .8], [1.04, 0]]); return surf(nu, nv, (u, v) => { const t = u * TAU, y = -.24 + v * 1.28, q = r(y) + fold * sm(-.1, .15, y) * sm(1, .85, y) * (Math.sin(y * 31 + Math.sin(t * 2) * 1.6) * .6 + Math.sin(t * 4 + y * 13) * .4); return [Math.sin(t) * q, y, Math.cos(t) * q]; }); };
const P_PANTS = curve([[0, .1], [.03, .165], [.2, .2], [.55, .222], [.9, .2], [1, .14]]), pantsGeo = (nu = 24, nv = 8) => surf(nu, nv, (u, v) => { const t = u * TAU, r = P_PANTS(v) + .006 * Math.sin(t * 6 + v * 9); return [Math.sin(t) * r, v, Math.cos(t) * r * .8]; });
/** Gant : doigts en boudins, pouce, manchette. Main au centre, avant-bras vers +Z. */
export function gloveGeo() {
  const l = [], K1 = '#ffffff', K2 = '#8d939c'; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) l.push(tint(rbox(.05, .027, .042, .012, .038 - j * .004 - (j === 2 ? .03 : 0), .043 - i * .029, -.052 + (j === 1 ? .012 : j === 0 ? .05 : -.008)), j === 1 ? K2 : K1));
  l.push(tint(rbox(.07, .112, .09, .025, -.005, 0, .012), '#4a4e55'), tint(rbox(.075, .035, .06, .014, -.028, .06, -.02), K1), tint(rbox(.055, .05, .05, .014, .03, .02, .05), K1), tint(rbox(.055, .05, .05, .014, .03, -.032, .05), K1));
  const cuff = surf(16, 5, (u, v) => { const t = u * TAU, r = .05 + .022 * v; return [Math.sin(t) * r * .95, Math.cos(t) * r * 1.05, .045 + v * .095]; }); l.push(tint(cuff, K1, (x, y, z) => .55 + .45 * sm(.05, .1, z))); return mergeGeometries(l);
}
/** Patin : botte moulée, embout, languette, lacets, porte-lame et lame. Avant vers -Z. */
function skateGeo() {
  const top = curve([[0, .1], [.28, .115], [.5, .155], [.64, .215], [1, .2]]), wid = curve([[0, .03], [.12, .047], [.45, .046], [.75, .04], [1, .03]]);
  const boot = surf(18, 12, (u, v) => { const t = u * TAU, z = -.145 + .28 * v, h = top(v), c = Math.cos(t), s = Math.sin(t), e = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 9)); return [s * wid(v) * e * (1 - .22 * sm(.1, .25, .06 + (h - .06) * (c + 1) / 2)), .058 + (h - .058) * ((c + 1) / 2 * e + (1 - e) * .4), z]; });
  const l = [tint(boot, '#191b1f', (x, y, z) => (z < -.09 ? 2.2 : 1) * (.6 + .4 * sm(.05, .12, y))), tint(rbox(.05, .11, .02, .008, 0, .235, .0).rotateX(-.18), '#3a3e45')];
  for (let i = 0; i < 6; i++) l.push(tint(rbox(.05, .006, .012, .003, 0, .128 + i * .021, -.05 + i * .0105), '#f0f2f4'));
  l.push(tint(rbox(.05, .012, .25, .005, 0, .057, 0), '#9aa1a8'), tint(rbox(.02, .034, .07, .008, 0, .04, -.075), '#c9ced3'), tint(rbox(.02, .034, .06, .008, 0, .04, .08), '#c9ced3'), tint(rbox(.011, .014, .27, .004, 0, .025, 0), '#b9bfc5'));
  const st = new THREE.BoxGeometry(.004, .016, .285, 1, 1, 8), q = st.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + .01 + 2.4 * Math.max(0, Math.abs(q.getZ(i)) - .09) ** 2); st.computeVertexNormals(); l.push(tint(st, '#8e989f')); return mergeGeometries(l);
}
/** Casque : calotte, arête, protège-oreilles. u = 0,75 devant. */
function helmetGeo(nu = 30, nv = 14) { return surf(nu, nv, (u, v) => { const t = u * TAU, f = -Math.cos(t), sx = Math.sin(t), th = v * 1.95, y = Math.cos(th), r0 = Math.sin(th); let r = .143 + .006 * sm(.06, .0, Math.abs(sx * r0) - .035) * sm(.1, .5, y + .2) + .004 * Math.sin(t * 2) ** 2; const low = v > .8 ? (f > .25 ? 1.62 : f < -.4 ? 1.95 : 1.9) : 9, th2 = Math.min(th, low); return [sx * Math.sin(th2) * r * .93, Math.cos(th2) * r * 1.02, -f * Math.sin(th2) * r * 1.13]; }); }
/** Tête : mâchoire, nez, arcades et cou. Visage peint à u = 0,5 (avant). */
function headGeo() {
  const h = surf(28, 22, (u, v) => { const t = u * TAU, th = (1 - v) * Math.PI, y = Math.cos(th), r = Math.sin(th), sx = Math.sin(t), f = -Math.cos(t), j = sm(.1, -.9, y), fr = Math.max(0, f); let x = sx * r * .099 * (1 - .24 * j), z = -f * r * .113 * (1 - .05 * j); const nose = Math.exp(-(((y + .16) / .17) ** 2) - (sx * r / .15) ** 2) * fr, brow = Math.exp(-(((y - .2) / .1) ** 2)) * fr * sm(.75, .2, Math.abs(sx)), eye = Math.exp(-(((y - .03) / .1) ** 2) - ((Math.abs(sx * r) - .36) / .16) ** 2) * fr, chin = Math.exp(-(((y + .86) / .2) ** 2)) * fr, lip = Math.exp(-(((y + .5) / .09) ** 2) - (sx * r / .28) ** 2) * fr; z -= .025 * nose + .006 * brow - .007 * eye + .012 * chin + .005 * lip; return [x, y * .135 - .045, z]; });
  const neck = surf(14, 2, (u, v) => [Math.sin(u * TAU) * .058, -.21 + v * .12, .018 + Math.cos(u * TAU) * .058]), q = neck.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, .02, .2); return mergeGeometries([tint(h), tint(neck, '#9a8f8c')]);
}
/** Jambière : boudins horizontaux, ailes, sangles. Face vers -Z. */
function padGeo() {
  const front = new THREE.BoxGeometry(.29, .84, .11, 6, 30, 2), p = front.attributes.position, uv = front.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / .145, y = p.getY(i) / .84 + .5, z = p.getZ(i); uv.setXY(i, .5 - x * .5, y); const roll = Math.abs(Math.sin(y * Math.PI * 9)) ** .5, k = z < 0 ? 1 : 0; p.setXYZ(i, p.getX(i) * (1 - .1 * sm(.8, 1, y) - .05 * k), y * .84, z - .09 - k * (.022 * roll * (1 - x * x * .6) + .02 * Math.exp(-(((y - .47) / .1) ** 2))) + k * .025 * Math.abs(x) ** 4 - .05 * k * sm(.16, 0, y)); } front.computeVertexNormals();
  const l = [tint(front, '#ffffff', (x, y) => .6 + .4 * sm(0, .12, y))]; for (const s of [-1, 1]) l.push(plain(tint(rbox(.055, .82, .14, .022, s * .135, .42, -.015), '#d5d8da', (x, y) => .55 + .45 * sm(0, .15, y)))); l.push(plain(tint(rbox(.24, .09, .21, .03, 0, .05, -.1), '#e8eaeb', () => .75))); for (const y of [.2, .42, .66]) l.push(plain(tint(rbox(.3, .025, .03, .008, 0, y, .055), '#22262c'))); return mergeGeometries(l);
}
const plain = g => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .03, .97); return g; };
/** Mitaine (attrape) : poche creuse, bourrelet, lacets, poignet. */
export function trapperGeo() {
  const pocket = new THREE.SphereGeometry(.15, 24, 12, 0, TAU, 0, 1.6); pocket.rotateX(Math.PI / 2); pocket.scale(1, 1.1, .5); const rim = new THREE.TorusGeometry(.148, .021, 10, 32); rim.scale(1, 1.1, 1.3); const l = [tint(pocket, '#c9c2bb', (x, y, z) => .35 + .65 * sm(0, .15, Math.hypot(x, y))), tint(rim)];
  for (let i = -3; i <= 3; i++) { const g = new THREE.CylinderGeometry(.0045, .0045, .15, 5); g.rotateZ(.5 + i * .02); g.translate(.05 + i * .017, .09 - Math.abs(i) * .012, -.012); l.push(tint(g, '#f2ead8')); const k = g.clone(); k.translate(-.1 - i * .034, 0, 0).rotateZ(-.4); l.push(tint(k, '#f2ead8')); }
  l.push(tint(rbox(.17, .2, .1, .035, -.03, -.2, .03), '#f0f0f0', (x, y) => .7 + .3 * sm(-.12, -.25, y)), tint(rbox(.175, .03, .105, .012, -.03, -.2, .03), '#33373d')); return mergeGeometries(l);
}
export const blockerGeo = () => mergeGeometries([tint(rbox(.205, .37, .05, .02, 0, -.04, -.085)), tint(rbox(.15, .3, .02, .008, 0, -.04, -.112), '#d9dee2'), tint(rbox(.15, .018, .024, .006, 0, .02, -.114), '#c4122f'), tint(rbox(.15, .018, .024, .006, 0, -.1, -.114), '#c4122f'), tint(rbox(.13, .13, .14, .04), '#5a6068')]);

// ---------- textures ----------
const KIT = [
  { base: '#b80f2a', lite: '#d8213f', dark: '#6d0717', band: '#17336b', edge: '#f4f4f2', pants: '#152a54', num: '#f8f8f6', helmet: '#17336b', mask: '#ffffff', glove: '#21407e', pad: '#f6f4ef', trapper: '#c41430', blocker: '#f6f4ef' },
  { base: '#17181b', lite: '#383a40', dark: '#050506', out: '#f5b51b', band: '#f5b51b', edge: '#f4f1e6', pants: '#141518', num: '#ffffff', helmet: '#17181b', mask: '#f5b51b', glove: '#1d1e22', pad: '#f4f1e6', trapper: '#d99a0c', blocker: '#f4f1e6' }
];
const NUMS = [9, 19, 14, 4, 27, 31, 10, 17, 88, 5, 44, 35], SKIN = ['#efc4a5', '#cf9870', '#925f40', '#f6d3b8'], HAIR = ['#4f3322', '#38281f', '#241c19', '#8f6235', '#6e3d20', '#c79a58'];
/** Ombrage de tissu : occlusion, plis, lumière venue du haut. */
function folds(g, w, h, n, a) { for (let i = 0; i < n; i++) { const x = Math.random() * w, y = Math.random() * h, l = h * (.15 + Math.random() * .35), d = (Math.random() - .5) * w * .1, b = 6 + Math.random() * 16; for (const o of [-w, 0, w]) for (const [k, c] of [[0, `rgba(0,0,10,${a})`], [b * .8, `rgba(255,255,255,${a * .6})`]]) { g.strokeStyle = c; g.lineWidth = b; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + o + k, y); g.quadraticCurveTo(x + o + k + d, y + l / 2, x + o + k + d * .4, y + l); g.stroke(); } } }
const CW = 1024, CH = 512, yT = y => (1 - y / 1.03) * CH;
function jerseyBase(k, t) {
  const [c, g] = canvas(CW, CH), bar = (a, b, col) => { g.fillStyle = col; g.fillRect(0, yT(b), CW, yT(a) - yT(b)); }; g.fillStyle = grad(g, 0, 0, 0, CH, [0, k.lite], [.45, k.base], [1, k.base]); g.fillRect(0, 0, CW, CH);
  if (t === 0) { bar(.385, .71, k.edge); bar(.43, .665, k.band); bar(0, .15, k.edge); bar(0, .115, k.band); } else { bar(.1, .3, k.edge); bar(.125, .275, k.band); bar(.17, .23, k.base); g.fillStyle = k.band; for (const x of [0, CW]) { g.beginPath(); g.ellipse(x, 0, 240, 92, 0, 0, 7); g.fill(); } g.beginPath(); g.ellipse(CW / 2, 0, 210, 74, 0, 0, 7); g.fill(); }
  // col lacé, écusson, coutures
  bar(.985, 1.03, k.edge); g.strokeStyle = '#fff'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(CW / 2 - 12, 30 + i * 13); g.lineTo(CW / 2 + 12, 40 + i * 13); g.moveTo(CW / 2 + 12, 30 + i * 13); g.lineTo(CW / 2 - 12, 40 + i * 13); g.stroke(); }
  g.save(); g.translate(CW / 2, yT(.6)); g.scale(106, 122); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; t ? drawBear(g) : drawLogo(g); g.restore();
  g.setLineDash([5, 4]); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1.5; for (const x of [.25 * CW, .75 * CW]) { g.beginPath(); g.moveTo(x, 90); g.lineTo(x, CH); g.stroke(); } g.setLineDash([]);
  g.fillStyle = 'rgba(0,0,0,.13)'; for (let y = 0; y < CH; y += 5) for (let x = y % 10 ? 2 : 0; x < CW; x += 5) g.fillRect(x, y, 2, 2); // maille
  return c;
}
function jerseyCell(g, x, y, base, k, n) {
  g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.translate(x, y); g.drawImage(base, 0, 0);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = font(218); for (const o of [0, CW]) { g.save(); g.translate(o, yT(.58)); g.scale(.9, 1); g.strokeStyle = k.out || k.dark; g.lineWidth = 16; g.strokeText(n, 0, 8); g.fillStyle = k.num; g.fillText(n, 0, 8); g.restore(); }
  for (const u of [.25, .75]) { const a = g.createRadialGradient(u * CW, yT(.72), 10, u * CW, yT(.72), 150); a.addColorStop(0, 'rgba(0,0,12,.5)'); a.addColorStop(1, 'rgba(0,0,12,0)'); g.fillStyle = a; g.fillRect(0, 0, CW, CH); } folds(g, CW, CH, 34, .1);
  g.fillStyle = grad(g, 0, 0, 0, CH, [0, 'rgba(0,0,12,.3)'], [.07, 'rgba(0,0,12,0)'], [.72, 'rgba(0,0,12,0)'], [1, 'rgba(0,0,12,.5)']); g.fillRect(0, 0, CW, CH); g.restore();
}
/** Atlas des membres, 2 équipes x 5 rangs : bras, avant-bras, bas, culotte, cuisse. */
const ROWSL = { upper: 0, fore: 1, shin: 2, pants: 3, thigh: 4 };
const limbsTex = () => paint(1024, 1280, g => KIT.forEach((k, t) => Object.entries(ROWSL).forEach(([n, r]) => {
  const W = 512, H = 256, y = v => (1 - (v + .24) / 1.28) * H, bar = (a, b, c) => { g.fillStyle = c; g.fillRect(0, y(b), W, y(a) - y(b)); }; g.save(); g.beginPath(); g.rect(t * W, r * H, W, H); g.clip(); g.translate(t * W, r * H); const leg = n === 'pants' || n === 'thigh'; g.fillStyle = leg ? k.pants : grad(g, 0, 0, W, 0, [0, k.base], [.5, k.lite], [1, k.base]); g.fillRect(0, 0, W, H);
  if (n === 'fore') { bar(.36, .74, k.edge); bar(.41, .69, k.band); bar(.9, 1.04, k.edge); } if (n === 'shin') { bar(.3, .74, k.edge); bar(.35, .69, k.band); if (t) bar(.46, .58, k.base); } if (n === 'upper') { g.fillStyle = t ? k.band : k.edge; g.fillRect(0, y(.06), W, 9); } if (leg) for (const x of [.25, .75]) { g.fillStyle = k.edge; g.fillRect(x * W - 17, 0, 34, H); g.fillStyle = t ? k.band : '#c4122f'; g.fillRect(x * W - 10, 0, 20, H); }
  if (!leg) { g.fillStyle = 'rgba(0,0,0,.12)'; for (let j = 0; j < H; j += 5) for (let i = j % 10 ? 2 : 0; i < W; i += 5) g.fillRect(i, j, 2, 2); } else grain(g, 0, 0, W, H, 1500, .08);
  folds(g, W, H, 14, .1); g.fillStyle = grad(g, 0, 0, 0, H, [0, 'rgba(0,0,12,.45)'], [.25, 'rgba(0,0,12,.05)'], [.6, 'rgba(0,0,12,0)'], [1, 'rgba(0,0,12,.42)']); g.fillRect(0, 0, W, H); g.restore();
})));
const faceTex = () => paint(1024, 512, (g, w, h) => { // blanc = peau ; visage au centre
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const X = w / 2, Y = v => (1 - v) * h; for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(190,90,70,${Math.random() * .05})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 14, 0, 7); g.fill(); }
  const soft = (x, y, a, b, c) => { g.save(); g.translate(x, y); g.scale(a, b); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, c); r.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); };
  soft(X, Y(.27), 150, 80, 'rgba(60,45,45,.5)'); for (const s of [-1, 1]) { soft(X + s * 92, Y(.4), 60, 46, 'rgba(220,70,60,.3)'); soft(X + s * 62, Y(.51), 46, 26, 'rgba(70,30,25,.6)'); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(X + s * 60, Y(.508), 23, 10.5, 0, 0, 7); g.fill(); g.fillStyle = '#4d6b80'; g.beginPath(); g.arc(X + s * 59, Y(.509), 9.5, 0, 7); g.fill(); g.fillStyle = '#0c0b0d'; g.beginPath(); g.arc(X + s * 59, Y(.509), 5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(X + s * 59 + 2, Y(.509) - 5, 3, 3); g.strokeStyle = '#2b1712'; g.lineWidth = 4; g.beginPath(); g.ellipse(X + s * 60, Y(.508), 24, 12, 0, Math.PI, 0); g.stroke(); g.lineCap = 'round'; g.strokeStyle = '#3c241a'; g.lineWidth = 9; g.beginPath(); g.moveTo(X + s * 32, Y(.558)); g.quadraticCurveTo(X + s * 62, Y(.585), X + s * 92, Y(.557)); g.stroke(); soft(X + s * 13, Y(.415), 12, 8, 'rgba(70,20,20,.8)'); }
  g.fillStyle = '#b06459'; g.beginPath(); g.ellipse(X, Y(.338), 36, 9, 0, 0, 7); g.fill(); g.strokeStyle = '#5b2826'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(X - 36, Y(.339)); g.quadraticCurveTo(X, Y(.331), X + 36, Y(.339)); g.stroke();
  g.fillStyle = '#2f1e16'; for (const o of [0, w]) { g.beginPath(); g.ellipse(o, Y(.52), 200, 74, 0, 0, 7); g.fill(); } for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X + s * 250, Y(.53), 22, 60, 0, 0, 7); g.fill(); }
});
const helmetTex = () => paint(1024, 512, (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); g.fillStyle = grad(g, 0, 0, 0, h, [0, 'rgba(0,0,0,.5)'], [.2, 'rgba(0,0,0,0)']); g.fillRect(0, 0, w, h); for (const u of [.12, .2, .3, .38, .62, .7, .8, .88]) for (const v of [.5, .68]) { g.save(); g.translate(u * w, (.12 + .5 * v) * h + 60); g.rotate((u > .5 ? -1 : 1) * .25); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-13, -31, 26, 62, 12); g.fill(); g.fillStyle = '#08090b'; g.beginPath(); g.roundRect(-10, -28, 20, 56, 10); g.fill(); g.restore(); } g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 4; for (const u of [.25, .75]) { g.beginPath(); g.moveTo(u * w, 0); g.lineTo(u * w, h); g.stroke(); } });
const padTex = () => paint(256, 768, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = grad(g, 0, 0, w, 0, [0, 'rgba(0,0,0,.3)'], [.2, 'rgba(0,0,0,0)'], [.8, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.3)']); g.fillRect(0, 0, w, h); for (let i = 0; i <= 9; i++) { const y = i * h / 9; g.fillStyle = grad(g, 0, y - 16, 0, y + 16, [0, 'rgba(20,26,36,0)'], [.5, 'rgba(20,26,36,.5)'], [1, 'rgba(20,26,36,0)']); g.fillRect(0, y - 16, w, 32); g.strokeStyle = 'rgba(20,26,36,.35)'; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(0, y + 20); g.lineTo(w, y + 20); g.stroke(); } g.setLineDash([]); g.fillStyle = '#c4122f'; for (const y of [.13, .8]) { g.beginPath(); g.moveTo(0, h * y); g.lineTo(w, h * (y - .05)); g.lineTo(w, h * (y - .02)); g.lineTo(0, h * (y + .03)); g.fill(); } g.fillStyle = '#17223a'; g.font = font(40); g.textAlign = 'center'; g.fillText('GLACE VIVE', w / 2, h * .32, 200); g.fillStyle = '#fff'; g.fillRect(0, 0, 14, 40); });
const shaftT = () => paint(64, 1024, (g, w, h) => { g.fillStyle = '#15171b'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4122f'; g.fillRect(0, h * .42, w, h * .2); g.fillStyle = '#f2f3f4'; g.fillRect(0, h * .63, w, 14); g.save(); g.translate(w / 2, h * .3); g.rotate(Math.PI / 2); g.font = font(44); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GLACE VIVE', 0, 0); g.restore(); g.fillStyle = '#ecece8'; g.fillRect(0, h * .885, w, h * .115); g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = h * .885; y < h; y += 14) g.fillRect(0, y, w, 2); });
/** Relief de tissu : maille et froissement. */
export const clothRelief = () => relief(256, (x, y) => { const a = x / 256 * TAU, b = y / 256 * TAU; return .5 + .22 * Math.sin(a * 2 + 1.7 * Math.sin(b)) * Math.cos(b * 3 + Math.sin(a * 2)) + .1 * Math.sin(a * 5 - b * 4 + Math.sin(b * 2)) + .035 * (Math.sin(a * 32) * Math.sin(b * 32)); }, 2.4);

/** Pièces : [géométrie, nombre par joueur, matériau, projette une ombre, reflet {g: géométrie allégée, m}] */
function parts(jersey) {
  const std = (o = {}) => new THREE.MeshStandardMaterial({ roughness: .75, ...o }), nrm = clothRelief(); nrm.repeat.set(3, 3); const ns = new THREE.Vector2(.5, .5);
  const cloth = map => new THREE.MeshLambertMaterial({ map, normalMap: nrm, normalScale: ns, color: new THREE.Color(1.3, 1.3, 1.33) }), lt = limbsTex(); lt.repeat.set(1 / 2, 1 / 5); jersey.repeat.set(1 / 3, 1 / 4); const limbM = celled(cloth(lt)), bodyM = celled(cloth(jersey)), limbR = mirrorMat(lt, '#ffffff', {}, true), bodyR = mirrorMat(jersey, '#ffffff', {}, true), flatR = mirrorMat(), tintR = mirrorMat(null, '#ffffff', { vertexColors: true });
  const shell = o => std({ roughness: .16, envMapIntensity: 1.5, ...o }), leather = o => std({ vertexColors: true, roughness: .55, ...o });
  const cage = []; for (let i = -3; i <= 3; i++) { const g = new THREE.TorusGeometry(.137, .0036, 5, 18, Math.PI); g.rotateX(-Math.PI / 2); g.translate(0, -.075 + i * .024, -.03); cage.push(g); } for (let i = -2; i <= 2; i++) { const g = new THREE.CylinderGeometry(.0036, .0036, .17, 5), a = i * .42; g.translate(Math.sin(a) * .137, -.075, -.03 - Math.cos(a) * .137); cage.push(g); }
  const mask = surf(28, 18, (u, v) => { const t = u * TAU, th = (1 - v) * Math.PI, y = Math.cos(th), r = Math.sin(th), f = -Math.cos(t), hole = sm(.45, .75, f) * sm(-.95, -.8, y) * sm(.28, .1, y); return [Math.sin(t) * r * .15 * (1 - .18 * sm(0, -1, y)), y * .172, -f * r * .17 * (1 - .32 * hole) - .02 * sm(-.5, -.9, y) * Math.max(0, f)]; });
  const sh = surf(8, 1, (u, v) => { const t = u * TAU + .39; return [Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** .6 * .013, v, Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** .6 * .017]; }), dk = std({ color: '#1b1d21', roughness: .85 });
  return {
    torso: [torsoGeo(), 1, bodyM, 1, { g: torsoGeo(14, 8), m: bodyR }], pants: [pantsGeo(), 1, limbM, 1, { g: pantsGeo(12, 4), m: limbR }],
    upper: [limbGeo(.1, .09, .076, .004), 2, limbM, 1, { g: limbGeo(.1, .09, .076, 0, 8, 6), m: limbR }], fore: [limbGeo(.078, .078, .064, .004), 2, limbM, 1, { g: limbGeo(.078, .078, .064, 0, 8, 6), m: limbR }],
    thigh: [limbGeo(.138, .124, .1, .005), 2, limbM, 1, { g: limbGeo(.138, .124, .1, 0, 8, 6), m: limbR }], shin: [limbGeo(.09, .09, .06, .003), 2, limbM, 1, { g: limbGeo(.09, .09, .06, 0, 8, 6), m: limbR }],
    glove: [gloveGeo(), 2, leather({ roughness: .62 }), 1], skate: [skateGeo(), 2, leather({ roughness: .3 }), 1, { g: tint(rbox(.085, .2, .27, .03, 0, .14, 0), '#1a1c20'), m: tintR }],
    head: [headGeo(), 1, std({ map: faceTex(), vertexColors: true, roughness: .55 })], helmet: [helmetGeo(), 1, shell({ map: helmetTex(), side: THREE.DoubleSide }), 1, { g: helmetGeo(12, 6), m: flatR }],
    visor: [(() => { const g = new THREE.SphereGeometry(.146, 20, 6, Math.PI * 1.1, Math.PI * .8, 1.45, .5); g.scale(.95, 1, 1.13); return g; })(), 1, std({ color: '#cfe6f0', transparent: true, opacity: .24, roughness: .03, envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false })],
    mask: [mask, 1, shell(), 1], cage: [mergeGeometries(cage), 1, std({ color: '#dfe5e9', metalness: .9, roughness: .22 })],
    pad: [padGeo(), 2, leather({ map: padTex(), roughness: .42 }), 1, { g: rbox(.3, .84, .16, .03, 0, .42, -.07), m: flatR }], trapper: [trapperGeo(), 1, leather()], blocker: [blockerGeo(), 1, leather({ roughness: .42 }), 1],
    shaft: [sh, 1, std({ map: shaftT(), roughness: .3 }), 1, { g: sh, m: mirrorMat(null, '#24262b') }], blade: [bladeGeo(1, -1, BLADE.len, 14, 4), 1, dk, 1, { g: bladeGeo(1, -1, BLADE.len, 8, 2), m: mirrorMat(null, '#1b1d21') }], gblade: [mergeGeometries([bladeGeo(1.25, -1, BLADE.len, 14, 4), rbox(.09, .6, .03, .008).translate(0, .33, 0).rotateZ(.3)]), 1, std({ color: '#eceae4', roughness: .8 }), 1]
  };
}
/** Palette : talon étroit, pointe arrondie, léger berceau, courbe réelle de la physique et face qui s'ouvre vers la pointe. */
export function bladeGeo(s, fore = -1, len = BLADE.len, nx = 36, ny = 8) {
  const g = new THREE.BoxGeometry(len * s, 1, 1, nx, ny, 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (len * s) + .5, v = p.getY(i) + .5, x = u * len * s, e = Math.max(0, (u - .8) / .2), round = Math.sqrt(Math.max(.02, 1 - e * e));
    const lo = (.005 * (2 * u - 1) ** 4 + .014 * e ** 3) * s, h = (.06 + .018 * Math.sin(Math.min(1, u * 1.35) * Math.PI / 2)) * s, heel = Math.sqrt(Math.max(0, 1 - Math.max(0, (.1 - u) / .1) ** 2)), hi = lo + (h - lo) * (.15 + .85 * round) * (.3 + .7 * heel), edge = Math.min(1, 4 * v * (1 - v) + .55), y = lo + (hi - lo) * v;
    p.setXYZ(i, x, y, p.getZ(i) * (.0105 - .0045 * u) * edge + fore * (bendAt(x) - .12 * u * (y - .035 * s))); uv.setXY(i, u, v);
  }
  g.computeVertexNormals(); return g;
}
/** Corps balayé : rings = [{c, n, z, a, b}] (centre, axes de section, demi-largeurs). Section rectangulaire à coins arrondis. */
export function sweep(rings, seg = 20) {
  const p = [], uv = [], idx = []; rings.forEach((r, i) => { for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), f = x => Math.sign(x) * Math.abs(x) ** .42, q = r.c.clone().addScaledVector(r.n, f(c) * r.a).addScaledVector(r.z, f(s) * r.b); p.push(q.x, q.y, q.z); uv.push(j / seg, i / (rings.length - 1)); if (i && j) { const k = i * (seg + 1) + j; idx.push(k - seg - 2, k - 1, k - seg - 1, k - 1, k, k - seg - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// pièces propres aux gardiens et aux patineurs : on ne calcule que les exemplaires utiles
const GOALIE = ['pad', 'trapper', 'blocker', 'mask', 'cage', 'gblade', 'paddle'], SKATER = ['glove', 'head', 'helmet', 'visor', 'blade', 'shin'];

const WM = new THREE.Matrix4();
export class Squad {
  constructor(scene, shadowTex, mirror = new THREE.Group()) {
    this.hdN = 0; this.hdD = 0; this.rank = []; this.key = ''; this.eye = new THREE.Vector3(); this.parts = {}; this.group = new THREE.Group(); scene.add(this.group); this.mirror = new THREE.Group(); mirror.add(this.mirror);
    [this.jc, this.jg] = canvas(CW * 3, CH * 4); this.jt = tex(this.jc, 8); this.bases = KIT.map(jerseyBase); this.cells = [];
    for (const [k, [g, n, m, cast, r]] of Object.entries(parts(this.jt))) {
      if ((m.isMeshStandardMaterial || m.isMeshLambertMaterial) && !m.userData.rim) { rim(m); m.userData.rim = true; } const o = new THREE.InstancedMesh(g, m, n * MAX); o.frustumCulled = false; o.castShadow = !!cast; o.receiveShadow = k !== 'visor'; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n * MAX; i++) { o.setMatrixAt(i, ZERO); o.setColorAt(i, WHITE); }
      const cell = k === 'torso' || k in ROWSL ? new THREE.InstancedBufferAttribute(new Float32Array(n * MAX * 2), 2) : null; if (cell) g.setAttribute('aCell', cell);
      let q = null; if (r) { q = new THREE.InstancedMesh(r.g, r.m, n * MAX); if (cell) r.g.setAttribute('aCell', cell); q.instanceMatrix = o.instanceMatrix; q.instanceColor = o.instanceColor; q.frustumCulled = false; this.mirror.add(q); }
      this.parts[k] = { o, n, q, cell, slot: [], used: 0, qm: null }; this.group.add(o);
    }
    // ombres de contact : une sous le corps, une sous chaque patin
    const sg = new THREE.PlaneGeometry(1.5, 1.5); sg.rotateX(-Math.PI / 2); this.shadow = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false }), MAX * 3 + 1); this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; this.group.add(this.shadow);
  }
  /** Nombre de joueurs en haute définition, et à quelle distance (m). Les pièces ne sont sculptées qu'à la première demande. */
  detail(n, dist) {
    this.hdN = n; this.hdD = dist; this.key = ''; this.rank = []; if (!n) { if (this.hd) for (const h of Object.values(this.hd)) h.o.count = 0; for (const p of Object.values(this.parts)) if (p.q) p.q.instanceMatrix = p.o.instanceMatrix; return; }
    if (!this.hd) { this.hd = {}; const mats = {}, cloth = (k, map) => mats[this.parts[k].o.material.uuid] ??= rim(celled(new THREE.MeshLambertMaterial({ vertexColors: true, map: this.parts[k].o.material.map, color: this.parts[k].o.material.color, normalMap: map, normalScale: new THREE.Vector2(.55, .55) })));
      for (const [k, [g, mat, cast]] of Object.entries(detailed(cloth, { KIT, blade: bladeGeo, LEN: BLADE.len, helmetMap: this.parts.helmet.o.material.map }))) { const c = this.parts[k]?.n || 1, m = mat || this.parts[k].o.material; if (mat?.isMeshStandardMaterial && !mat.userData.rim) { rim(mat); mat.userData.rim = true; } const o = new THREE.InstancedMesh(g, m, c * MAX); o.count = 0; o.frustumCulled = false; o.castShadow = !!cast; o.receiveShadow = k !== 'visor'; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.setColorAt(0, WHITE); let cell = null; if (this.parts[k]?.cell || mat?.userData.team) g.setAttribute('aCell', cell = new THREE.InstancedBufferAttribute(new Float32Array(c * MAX * 2), 2)); this.hd[k] = { o, n: c, cell, team: !!mat?.userData.team, slot: [] }; this.group.add(o); } }
    for (const p of Object.values(this.parts)) if (p.q) { p.qm ??= new THREE.InstancedBufferAttribute(new Float32Array(p.n * MAX * 16), 16).setUsage(THREE.DynamicDrawUsage); p.q.instanceMatrix = p.qm; }
  }
  /** Choisit les joueurs proches de l'œil ; avec un peu d'hystérésis pour ne pas alterner. */
  near(players) {
    const d = players.map((p, i) => [i, p.human && !p.goalie ? 99 : Math.hypot(p.pos.x - this.eye.x, p.pos.z - this.eye.z) - (this.rank[i] ? 1 : 0)]).filter(a => a[1] < this.hdD).sort((a, b) => a[1] - b[1]).slice(0, this.hdN), key = d.map(a => a[0]).sort((a, b) => a - b).join(); if (key === this.key) return; this.key = key; this.rank = players.map((_, i) => d.some(a => a[0] === i)); const C = new THREE.Color();
    for (const [k, h] of Object.entries(this.hd)) { let used = 0; h.slot = players.map((p, i) => !this.rank[i] ? -1 : (k === 'head' || k === 'eyes' ? !p.human : k === 'hair' ? !p.goalie : k === 'beard' ? !p.goalie && i % 3 !== 0 : GOALIE.includes(k) ? p.goalie : p.goalie ? !p.human && !SKATER.includes(k) : !p.human) ? used++ : -1); h.o.count = used * h.n; for (let a = 0; a < h.o.count; a++) h.o.setMatrixAt(a, ZERO);
      players.forEach((p, i) => { const kit = KIT[p.team], ca = this.parts[k]?.cell, ls = this.parts[k]?.slot[i]; for (let j = 0; h.slot[i] >= 0 && j < h.n; j++) { const a = h.slot[i] * h.n + j; h.o.setColorAt(a, k === 'head' ? C.set(SKIN[(i * 5 + 1) % 4]) : k === 'hair' || k === 'beard' ? C.set(HAIR[(i * 5 + 1) % 4 === 2 ? 2 : i * 7 % 6]) : !h.team && k !== 'pants' && kit[k] ? C.set(kit[k]) : WHITE); if (h.team) h.cell.setXY(a, p.team / 2, 0); else if (h.cell) h.cell.setXY(a, ca.getX(ls * h.n + j), ca.getY(ls * h.n + j)); } }); h.o.instanceColor.needsUpdate = true; if (h.cell) h.cell.needsUpdate = true; }
  }
  roster(players) { this.key = '';
    const C = new THREE.Color(); for (const { o, n } of Object.values(this.parts)) for (let i = 0; i < n * MAX; i++) o.setMatrixAt(i, ZERO); for (let i = 0; i < MAX * 3 + 1; i++) this.shadow.setMatrixAt(i, ZERO);
    for (const [k, P] of Object.entries(this.parts)) { P.used = 0; P.slot = players.map(p => (GOALIE.includes(k) ? p.goalie : p.goalie ? !p.human && !SKATER.includes(k) : !p.human) ? P.used++ : -1); }
    let drawn = false; players.forEach((p, i) => {
      const kit = KIT[p.team], x = i % 3, y = i / 3 | 0, key = p.team + ':' + NUMS[i]; if (this.cells[i] !== key) { this.cells[i] = key; drawn = true; jerseyCell(this.jg, x * CW, y * CH, this.bases[p.team], kit, NUMS[i]); }
      for (const [k, { o, n, cell, slot }] of Object.entries(this.parts)) for (let j = 0; slot[i] >= 0 && j < n; j++) { const a = slot[i] * n + j; o.setColorAt(a, k === 'head' ? C.set(SKIN[(i * 5 + 1) % 4]) : k !== 'pants' && kit[k] ? C.set(kit[k]) : WHITE); if (cell) k === 'torso' ? cell.setXY(a, x / 3, (3 - y) / 4) : cell.setXY(a, p.team / 2, (4 - ROWSL[k]) / 5); }
    });
    if (drawn) this.jt.needsUpdate = true; for (const { o, n, q, cell, used } of Object.values(this.parts)) { o.count = n * used; if (q) q.count = n * used; o.instanceColor.needsUpdate = true; if (cell) cell.needsUpdate = true; }
  }
  /** Déformation du joueur en cours (mode bizarre) : hauteur et envol, autour de la glace. */
  bend(m) { const e = WM.copy(m).elements, k = this.wy; e[1] *= k; e[5] *= k; e[9] *= k; e[13] = e[13] * k + this.wd; return WM; }
  put(k, i, j, m) { if (this.wy !== 1 || this.wd) m = this.bend(m); const p = this.parts[k], s = p ? p.slot[i] : -1, h = this.hdN ? this.hd[k] : null, r = h ? h.slot[i] : -1; if (s >= 0) { p.o.setMatrixAt(s * p.n + j, r >= 0 ? ZERO : m); if (this.hdN && p.qm) m.toArray(p.qm.array, (s * p.n + j) * 16); } if (r >= 0) h.o.setMatrixAt(r * h.n + j, m); }
  /** Segment A→B ; pour les pièces unitaires la longueur est mise à l'échelle sur Y. */
  seg(k, i, j, A, B, hint, scale = true) {
    Y.subVectors(B, A); const l = Y.length() || 1e-4; Y.divideScalar(l); Z.copy(hint).addScaledVector(Y, -hint.dot(Y)); if (Z.lengthSq() < 1e-5) Z.set(0, 0, 1).addScaledVector(Y, -Y.z); Z.normalize(); X.crossVectors(Y, Z);
    M.makeBasis(X, Y, Z); if (scale) M.scale(v(1, l, 1)); M.setPosition(A); this.put(k, i, j, M);
  }
  joint(A, B, l1, l2, pole) {
    const d = v().subVectors(B, A); let l = d.length(); const mx = (l1 + l2) * .999; if (l > mx) { d.multiplyScalar(mx / l); B.copy(A).add(d); l = mx; } d.divideScalar(l || 1);
    const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l || 1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), q = v().copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return v().copy(A).addScaledVector(d, x).addScaledVector(q, h);
  }
  update(players, puck, humanView) {
    if (this.hdN) this.near(players);
    players.forEach((p, i) => { pi = 0; this.wy = p.sy || 1; this.wd = p.dy || 0; this.hs = p.hs || 1; p.goalie ? this.goalie(p, i, humanView) : p.human ? this.ghost(p, i) : this.skater(p, i); const s = p.goalie ? 1.3 : 1.05; M.makeScale(s, 1, s).setPosition(p.pos.x, .006, p.pos.z); this.shadow.setMatrixAt(i, M); for (let j = 0; j < 2; j++) { const a = p.caps[j].A, k = (p.goalie ? .42 : .3) / (1 + Math.max(0, a.y - .06) * 9); M.makeScale(k, 1, k * 1.25).setPosition(a.x, .007, a.z); this.shadow.setMatrixAt(MAX + 1 + i * 2 + j, p.human && !p.goalie ? ZERO : M); } });
    const s = Math.max(.08, .1 + puck.y * .12); M.makeScale(s, 1, s).setPosition(puck.x, .008, puck.z); this.shadow.setMatrixAt(MAX, M);
    for (const { o, qm } of Object.values(this.parts)) { o.instanceMatrix.needsUpdate = true; if (this.hdN && qm) qm.needsUpdate = true; } if (this.hdN) for (const { o } of Object.values(this.hd)) o.instanceMatrix.needsUpdate = true; this.shadow.instanceMatrix.needsUpdate = true;
  }
  /** Matériau détaillé pour une pièce hors des lots : équipe locale, sans case par exemplaire. */
  solo(k) { const m = this.hd[k].o.material; return (this.solos ??= {})[k] ??= rim(new THREE.MeshStandardMaterial({ map: m.map, roughness: m.roughness, vertexColors: true })); }
  /** Ce joueur est-il affiché en haute définition ? Son épaule est alors plus basse, prise dans le chandail. */
  sculpted(i) { return this.hdN > 0 && !!this.rank[i]; }
  ghost(p) { const { L } = this.basis(p); for (let j = 0; j < 2; j++) { const s = j ? 1 : -1; p.caps[j].A.copy(L(s * .22, .06, .05)); p.caps[j].B.copy(L(s * .12, .8, .1)); } }
  basis(p, k = 1) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); const L = (x, y, z) => v(p.pos.x + k * (c * x + s * z), y * k, p.pos.z + k * (-s * x + c * z)); const D = (x, y, z) => v(c * x + s * z, y, -s * x + c * z); return { L, D }; }
  skater(p, i) {
    const { L, D } = this.basis(p, K), f = D(0, 0, -1), sp = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 7), side = p.shoots, st = p.stun > 0 ? Math.min(1, p.stun * 2) : 0;
    const low = .04 * sp + .32 * st, bob = .02 * Math.sin(p.phase * 2) * sp, lean = p.lean * .35;
    const hip = L(lean * .5, .88 - low + bob, .1), chest = L(lean * 1.25, 1.3 - low * 1.5 + bob, -.2 - .1 * sp - .15 * st);
    const head = L(lean * 1.5, 1.6 - low * 1.7 + bob, -.34 - .13 * sp - .15 * st);
    // foulée : poussée diagonale puis retour
    const up = v().subVectors(chest, hip).normalize();
    for (let j = 0; j < 2; j++) {
      const s = j ? 1 : -1, ph = p.phase + j * Math.PI, push = Math.max(0, Math.sin(ph)), rec = Math.max(0, Math.sin(ph + 1.9)) * (1 - push);
      const foot = L(s * (.17 + .3 * sp * push) + lean * -.2, .11 + .1 * sp * rec, -.08 + .5 * sp * push - .1 * sp * rec), h = L(s * .11 + lean * .5, .84 - low + bob, .08);
      p.caps[j].A.copy(foot).setY(foot.y - .05); p.caps[j].B.copy(h); const knee = this.joint(h, foot, .43 * K, .41 * K, D(s * .25, 0, -1)), toe = D(s * (.25 + .7 * push * sp), 0, -1).normalize();
      this.seg('thigh', i, j, h, knee, f); this.seg('shin', i, j, knee, foot, f);
      X.crossVectors(v(0, 1, 0), toe.negate()).normalize(); Z.copy(toe); M.makeBasis(X, Y.set(0, 1, 0), Z).setPosition(foot.x, foot.y - .11, foot.z); this.put('skate', i, j, M);
    }
    this.body(p, i, hip, chest, head, up, f, false);
    // bâton
    const top = L(-side * .16 + lean, 1.06 - low * 1.5, -.42), bl = v().copy(p.blade), sh = v().subVectors(bl, top); const reach = sh.length(); if (reach > 1.45) { top.addScaledVector(sh, (reach - 1.45) / reach); sh.subVectors(bl, top); } sh.normalize();
    const butt = v().copy(top).addScaledVector(sh, -.08), heel = v().copy(bl).addScaledVector(sh, -.02), low2 = v().copy(top).addScaledVector(sh, .48);
    this.seg('shaft', i, 0, heel, butt, D(side, 0, 0));
    X.copy(sh).setY(0).normalize(); X.addScaledVector(D(side, 0, -.2), .35).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)).normalize(); M.makeBasis(X, Y, Z).setPosition(bl); this.put('blade', i, 0, M);
    // pause banane : la main du bas quitte le bâton et va à la bouche
    const eat = p.eat > 0; if (eat) { const done = 1 - p.eat / p.eat0; low2.copy(p.mouth).addScaledVector(f, .05 + .05 * Math.abs(Math.sin(p.eat * 5.3))).addScaledVector(D(side, 0, 0), .03); low2.y -= .2 - .1 * done; }
    [[-side, top], [side, low2]].forEach(([s, hand], j) => { const sho = v().copy(chest).add(this.sculpted(i) ? D(s * .232, -.015, .02) : D(s * .25, .05, .03)), el = this.joint(sho, hand, .3 * K, .3 * K, D(s * 1, -.7, .35)); this.seg('upper', i, j, sho, el, f); this.seg('fore', i, j, el, hand, f); Z.subVectors(el, hand).normalize(); X.crossVectors(eat && j ? v(0, 1, 0) : sh, Z).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(hand); if (eat && j) (p.snack ??= new THREE.Vector3()).copy(hand); this.put('glove', i, j, M); });
    p.caps[2].A.copy(hip); p.caps[2].B.copy(chest);
  }
  body(p, i, hip, chest, head, up, f, goalie) {
    const top = v().copy(chest).addScaledVector(up, .14), pb = v().copy(hip).addScaledVector(up, -.22), pt = v().copy(hip).addScaledVector(up, .1), base = v().copy(hip).addScaledVector(up, -.02), back = v().copy(f).negate();
    this.seg('torso', i, 0, base, top, back); this.seg('pants', i, 0, pb, pt, back);
    // la tête regarde la rondelle
    const look = v().copy(p.look).sub(head); look.y *= .6; look.normalize(); Z.copy(look).negate(); X.crossVectors(Y.set(0, 1, 0), Z).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(head); (p.mouth ??= new THREE.Vector3()).copy(head).addScaledVector(Y, -.118 * this.hs).addScaledVector(Z, -.118 * this.hs);
    if (this.hs !== 1) { M.scale(new THREE.Vector3().setScalar(this.hs)); M.elements[13] += .13 * (this.hs - 1); p.mouth.y += .13 * (this.hs - 1); }
    if (goalie) { this.put('mask', i, 0, M); this.put('cage', i, 0, M); if (this.hdN) { M.scale(v(.93, .96, .96)); this.put('head', i, 0, M); this.put('eyes', i, 0, M); } } else { this.put('eyes', i, 0, M); this.put('hair', i, 0, M); this.put('beard', i, 0, M); this.put('head', i, 0, M); this.put('helmet', i, 0, M); this.put('visor', i, 0, M); }
  }
  goalie(p, i) {
    const { L, D } = this.basis(p), f = D(0, 0, -1), b = p.fly, side = p.shoots;
    const hip = L(0, .74 - .34 * b, .12), chest = L(0, 1.16 - .34 * b, -.12), head = L(0, 1.47 - .36 * b, -.24), up = v().subVectors(chest, hip).normalize();
    const cap = p.caps;
    for (let j = 0; j < 2; j++) {
      const s = j ? 1 : -1, foot = L(s * (.3 + .62 * b), .06 + .06 * b, .0 + .06 * b), knee = L(s * (.17 - .07 * b), .56 - .42 * b, -.12 + .06 * b);
      const d = v().subVectors(knee, foot).normalize(), t2 = v().copy(foot).addScaledVector(d, .84); const back = D(0, .25 * b, 1);
      Y.copy(d); Z.copy(back).addScaledVector(Y, -back.dot(Y)).normalize(); X.crossVectors(Y, Z); M.makeBasis(X, Y, Z).setPosition(foot); this.put('pad', i, j, M);
      cap[j].A.copy(foot).addScaledVector(f, .06); cap[j].B.copy(t2).addScaledVector(f, .06);
      if (!p.human) { const h = v().copy(hip).add(D(s * .1, 0, 0)); this.seg('thigh', i, j, h, knee, f); X.crossVectors(v(0, 1, 0), Z.copy(D(-s * .3, 0, 1)).normalize()); M.makeBasis(X, Y.set(0, 1, 0), Z).setPosition(foot.x, 0, foot.z); this.put('skate', i, j, M); }
    }
    cap[2].A.copy(hip); cap[2].B.copy(chest); cap[5].A.copy(head); cap[5].B.copy(head);
    const gl = p.gloveW, bk = p.blockW;
    if (!p.human) {
      this.body(p, i, hip, chest, head, up, f, true);
      gl.copy(L(p.glove.x, p.glove.y, p.glove.z)); bk.copy(L(p.block.x, p.block.y, p.block.z));
      [[-side, gl], [side, bk]].forEach(([s, hand], j) => { const sho = v().copy(chest).add(this.sculpted(i) ? D(s * .24, -.01, .02) : D(s * .26, .06, .03)), h2 = v().copy(hand), pole = D(s, -.8, .4); let el = this.joint(sho, h2, .33, .33, pole); hand.copy(h2); if (!j && this.sculpted(i)) { h2.add(D(0, -.15, .15)); el = this.joint(sho, h2, .33, .33, pole); } this.seg('upper', i, j, sho, el, f); this.seg('fore', i, j, el, h2, f); });
      M.makeBasis(X.copy(D(1, 0, 0)), Y.set(0, 1, 0), Z.copy(D(0, 0, 1))).setPosition(bk); this.put('blocker', i, 0, M);
      const heel = L(side * .16, .0, -.42); this.seg('shaft', i, 0, heel, v().copy(bk).add(D(side * .02, .22, 0)), D(1, 0, 0)); X.copy(D(-side, 0, -.05)).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)); M.makeBasis(X, Y, Z).setPosition(heel); this.put('gblade', i, 0, M); if (this.sculpted(i)) { const d = v().copy(bk).add(D(side * .02, .22, 0)).sub(heel), n = d.length(); this.seg('paddle', i, 0, heel, v().copy(heel).addScaledVector(d, Math.min(.62, n - .1) / n), f); } cap[6].A.copy(heel).setY(.05); cap[6].B.copy(L(-side * .22, .05, -.42));
    } else { cap[6].A.set(0, -9, 0); cap[6].B.set(0, -9, 0); }
    if (!p.human || p.hasGlove) { M.makeBasis(X.copy(D(-side, 0, 0)), Y.set(0, 1, 0), Z.copy(D(0, 0, side < 0 ? -1 : 1))); if (M.determinant() < 0) M.makeBasis(X.copy(D(1, 0, 0)), Y, Z.copy(D(0, 0, 1))); M.setPosition(gl); this.put('trapper', i, 0, M); }
    cap[3].A.copy(gl); cap[3].B.copy(gl); cap[4].A.copy(bk).add(D(0, -.14, 0)); cap[4].B.copy(bk).add(D(0, .12, 0));
  }
}
