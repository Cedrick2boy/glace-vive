// Personnages haute définition : géométries sculptées, utilisées seulement pour les joueurs proches (voir Squad.detail).
// Mêmes repères et mêmes silhouettes que les versions légères de players.js, pour passer de l'une à l'autre sans saut.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { paint, relief, surf, curve, rbox, tint, celled, font, grad } from './gfx.js';
import { drawLogo } from './logo.js';

const TAU = Math.PI * 2, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, // a > b : transition inversée
  g2 = (x, s) => Math.exp(-((x / s) ** 2));
const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), L = (p, q, t) => p + (q - p) * t, h = (i, j, k) => hash(X + i, Y + j, Z + k); return L(L(L(h(0, 0, 0), h(1, 0, 0), a), L(h(0, 1, 0), h(1, 1, 0), a), b), L(L(h(0, 0, 1), h(1, 0, 1), a), L(h(0, 1, 1), h(1, 1, 1), a), b), c); }
/** Arête de pli : 1 sur la crête, 0 dans les creux. */
const ridge = (x, y, z) => 1 - Math.abs(2 * noise(x, y, z) - 1);
/** Boîte à arêtes vraiment rondes. */
function soft(w, h, d, r, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d, 6, 6, 6), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], D = new THREE.Vector3(); r = Math.min(r, ...H);
  for (let i = 0; i < p.count; i++) { const I = [], q = [p.getX(i), p.getY(i), p.getZ(i)].map((c, k) => { const e = H[k], s = Math.round((c / e + 1) * 3), v = [-e, -e + .42 * r, -e + r, 0, e - r, e - .42 * r, e][s]; I.push(Math.max(-e + r, Math.min(e - r, v))); return v; }); D.set(q[0] - I[0], q[1] - I[1], q[2] - I[2]).normalize(); p.setXYZ(i, I[0] + D.x * r + x, I[1] + D.y * r + y, I[2] + D.z * r + z); n.setXYZ(i, D.x, D.y, D.z); } return g;
}
const tube = (pts, r, n = 20, k = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, k);

// ---------- chandail, membres, culotte ----------
/** Surface de tissu : f renvoie [x, y, z, ombre 0..1] ; l'ombre des plis et des creux est gravée dans les sommets. */
function fabric(nu, nv, f) { const sh = [], g = surf(nu, nv, (u, v) => { const q = f(u, v); sh.push(Math.max(.34, Math.min(1.08, q[3]))); return q.slice(0, 3); }), c = new Float32Array(sh.length * 3); sh.forEach((k, i) => { c[i * 3] = k; c[i * 3 + 1] = c[i * 3 + 2] = k * (.94 + .06 * k); }); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
/** Pli net : crête étroite, creux large. */
const crease = (x, y, z) => ridge(x, y, z) ** 2.4;
const P_BODY = curve([[0, .232], [.05, .242], [.2, .238], [.4, .236], [.6, .25], [.76, .268], [.84, .27], [.89, .25], [.925, .208], [.955, .15], [.978, .102], [1, .08], [1.03, .074]]);
/** Chandail : épaules en pente continues avec les manches, poitrine plate, tissu ample qui tombe par-dessus la culotte. */
const torso = () => fabric(68, 56, (u, v) => {
  const a = u * TAU, y = v * 1.03, sx = Math.sin(a), cz = Math.cos(a), A = Math.abs(sx), front = sm(.1, -.6, cz), loose = sm(.84, .6, y);
  const fall = crease(sx * 2.3 + 4, y * 1.1 + A * .5, cz * 2.3), diag = crease(sx * 1.5 + y * 2.2 * Math.sign(sx || 1) + 9, y * 3 - A * 1.6, cz * 1.4), bunch = crease(sx * 2 + 2, y * 8, cz * 2 + 5) * g2(y - .3, .13), pit = crease(A * 5, y * 6 - A * 5, cz * 3) * g2(A - .8, .22) * g2(y - .68, .11);
  const d = (.026 * fall * sm(.75, .1, y) + .024 * diag + .018 * bunch + .016 * pit) * loose - .016 * loose, hem = -.007 * g2(y - .045, .012), r = P_BODY(y) + d + hem, w = 1 + .1 * sm(.5, .82, y), x = sx * r * w, depth = .76 - .1 * sm(.3, .8, y) - .02 * front;
  const pad = .009 * g2(y - .75, .08) * g2(A - .5, .25) * front, blade = .012 * g2(y - .72, .11) * g2(A - .48, .24) * (1 - front), spine = -.006 * g2(sx, .12) * sm(0, .6, cz) * g2(y - .6, .25);
  const shade = .74 + .3 * Math.max(fall * sm(.75, .1, y), diag, bunch * .8) + .26 * (1 - loose) - .34 * g2(A - 1, .16) * g2(y - .62, .14) - .22 * sm(.07, 0, y) + 9 * hem;
  return [x, y - .55 * x * x * sm(.6, .9, y) - .1 * sm(.25, 0, y) - .018 * sm(.12, 0, y) * (1 - front), cz * r * depth - pad + blade + spine, shade];
});
/** Membre : prof = rayon, form(y, sx, cz) = muscles et protections (cz = 1 devant), fold = ampleur, tight = plis serrés [position, largeur, force]. */
const limb = (prof, form, fold, tight, nu = 28, nv = 32) => { const r = curve(prof); return fabric(nu, nv, (u, v) => {
  const t = u * TAU, y = -.24 + v * 1.28, sx = Math.sin(t), cz = Math.cos(t), k = tight.reduce((m, [p, w, f]) => m + f * g2(y - p, w), .35), mask = sm(-.1, .1, y) * sm(1, .9, y), off = prof[2][1] * 90;
  const ring = crease(sx * .9 + off, y * 9 + sx * 1.1 + cz * .5, cz * .9), long = crease(sx * 2 + off, y * 2.2 + sx * .6, cz * 2), h = ring * k * .7 + long * .45, q = r(y) + mask * fold * (h - .35) + form(y, sx, cz); return [sx * q, y, cz * q, .76 + .34 * Math.min(1, h) - .2 * sm(.84, 1, y) - .12 * sm(.05, -.1, y)];
}); };
const upper = () => limb([[-.24, 0], [-.17, .05], [-.06, .078], [.1, .09], [.35, .09], [.6, .083], [.93, .074], [1, .055], [1.04, 0]], (y, sx, cz) => .006 * g2(y - .3, .2) * cz - .004 * g2(y - .55, .1) * Math.abs(sx), .016, [[.12, .14, .6], [.9, .16, 1]]);
const fore = () => limb([[-.24, 0], [-.17, .046], [-.06, .074], [.1, .08], [.4, .075], [.75, .064], [.92, .06], [.985, .052], [1.04, 0]], (y, sx, cz) => .012 * g2(y + .0, .12) * sm(.1, 1, -cz), .014, [[.1, .14, 1], [.82, .12, .9]]);
/** Jambe de culotte : large, plaque de cuisse, ourlet net juste au-dessus du genou. */
const thigh = () => limb([[-.24, 0], [-.17, .07], [-.06, .124], [.1, .142], [.4, .142], [.7, .137], [.86, .136], [.905, .132], [.925, .095], [1.04, 0]], (y, sx, cz) => .01 * sm(.15, .25, y) * sm(.8, .7, y) * sm(.45, .62, cz) + .008 * sm(.2, .32, y) * sm(.72, .6, y) * sm(.72, .86, Math.abs(sx)) - .005 * g2(y - .83, .014), .012, [[.05, .14, 1], [.75, .1, .3]], 36, 34);
/** Bas : genouillère, tibia droit du protège-tibia, mollet, cheville. */
const shin = () => limb([[-.24, 0], [-.17, .055], [-.06, .082], [.08, .086], [.3, .076], [.55, .07], [.78, .057], [.93, .05], [1, .042], [1.04, 0]], (y, sx, cz) => .012 * g2(y - .02, .1) * sm(.1, .9, cz) + .004 * g2(y - .17, .02) * -sm(.3, .9, cz) + .006 * sm(.2, .35, y) * sm(.9, .7, y) * sm(.5, .9, cz) + .017 * g2(y - .36, .17) * sm(.1, 1, -cz), .006, [[.14, .07, .8], [.9, .1, 1]]);
const P_HIP = curve([[0, .07], [.06, .13], [.2, .172], [.45, .196], [.75, .2], [.95, .19], [1, .16]]);
const pants = () => fabric(56, 24, (u, v) => { const t = u * TAU, sx = Math.sin(t), cz = Math.cos(t), f = crease(sx * 2, v * 3 + 2 + Math.abs(sx), cz * 2), seat = .014 * g2(v - .42, .22) * g2(Math.abs(sx) - .45, .28) * sm(.1, .7, cz) - .012 * g2(sx, .12) * sm(.3, .9, cz) * sm(.75, .4, v), r = P_HIP(v) + .012 * (f - .35) * sm(0, .2, v) + .008 * sx * sx * g2(v - .5, .2); return [sx * r, v, cz * (r * .78 + seat), .72 + .32 * f - .25 * sm(.3, 0, v) - .2 * sm(.75, 1, v)]; });

// ---------- nuancier d'équipe : chaque pièce vise une pastille, l'exemplaire choisit l'équipe ----------
const SW = { main: 0, edge: 1, accent: 2, dark: 3, tan: 4, lace: 5, metal: 6, pad: 7 };
const sw = (g, c, f) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (SW[c] + .5) / 8, .5); return tint(g, '#ffffff', f); };
const swatches = KIT => { const t = paint(64, 4, g => KIT.forEach((k, e) => [[k.glove, k.edge, e ? k.band : k.base, '#202329', '#a98a63', '#efe7d4', '#a7b0b7', k.pad].forEach((c, i) => { g.fillStyle = c; g.fillRect(e * 32 + i * 4, 0, 4, 4); })])); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.repeat.set(.5, 1); return t; };
/** Coutures : petits points le long d'une ligne. */
const stitch = (pts, n, c = 'lace') => { const k = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), l = []; for (let i = 0; i < n; i++) { const a = k.getPointAt((i + .2) / n), b = k.getPointAt((i + .75) / n); l.push(sw(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, .0009, 4), c)); } return l; };

// ---------- gant ----------
export function glove() {
  const l = [];
  for (let i = 0; i < 4; i++) { const y = .0435 - i * .029, k = 1 - .07 * Math.abs(i - 1.2), dip = (px, py) => .5 + .5 * sm(.0146, .005, Math.abs(py - y)); // doigts : trois boudins cousus, repliés sur le manche
    [[.041, .04, .02, 'main'], [.0465, -.006, .18, 'main'], [.034, -.047, .8, 'edge']].forEach(([x, z, a, c], j) => { const g = new THREE.CapsuleGeometry(.0128, .03 * k, 5, 10).rotateX(Math.PI / 2); g.scale(1.6, 1.08, 1).rotateY(a).translate(x - .003 * j, y, z * k - .004); l.push(sw(g, c, dip)); });
    l.push(sw(new THREE.CapsuleGeometry(.0105, .02, 4, 8).rotateZ(Math.PI / 2).translate(-.004, y, -.058), 'tan', dip)); }
  l.push(sw(soft(.06, .116, .1, .026, -.008, 0, .012), 'tan', (x, y, z) => .6 + .4 * sm(-.04, .0, x)), sw(soft(.03, .118, .11, .014, .022, 0, .02), 'dark')); // paume de cuir, dos
  l.push(sw(new THREE.CapsuleGeometry(.0185, .03, 6, 12).rotateX(1.2).rotateY(.35).translate(-.03, .063, -.014), 'main'), sw(new THREE.CapsuleGeometry(.0172, .018, 5, 11).rotateX(1.35).rotateY(.7).translate(-.036, .057, -.056), 'edge'), sw(new THREE.CapsuleGeometry(.016, .022, 5, 10).rotateX(.9).translate(-.016, .06, .03), 'main'));
  [['main', .0385], ['accent', .0], ['main', -.0385]].forEach(([c, y]) => l.push(sw(soft(.03, .0365, .05, .0145, .041, y, .066), c, (px, py) => .55 + .45 * sm(.019, .007, Math.abs(py - y))))); // rouleaux du dos de la main
  const cuff = (a, b, r0, r1, c, off) => sw(surf(36, 10, (u, v) => { const t = -u * TAU, e = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 5)), r = r0 + (r1 - r0) * v + off * e + .004 * sm(.3, 1, Math.sin(t)) * e; return [Math.sin(t) * r * .98, Math.cos(t) * r * 1.06, a + (b - a) * v]; }), c, (x, y, z) => .5 + .5 * sm(0, .012, Math.min(z - a, b - z)));
  l.push(cuff(.066, .1, .049, .056, 'dark', .003), cuff(.094, .142, .055, .067, 'main', .007), cuff(.138, .16, .066, .072, 'edge', .006), sw(new THREE.CylinderGeometry(.064, .05, .07, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, .122), 'dark', () => .5)); // poignet, manchette évasée, doublure
  l.push(sw(soft(.006, .034, .028, .0025, .0745, 0, .118), 'edge'), sw(soft(.007, .02, .006, .002, .0755, 0, .118), 'accent')); // écusson
  for (const y of [.029, 0, -.029]) l.push(...stitch([[.0565, y, .05], [.0585, y, .018], [.063, y, -.006], [.052, y, -.036]], 9, 'dark')); return mergeGeometries(l);
}

// ---------- patin ----------
function skate() {
  const top = curve([[0, .1], [.22, .112], [.42, .138], [.55, .168], [.66, .222], [.86, .236], [1, .205]]), wid = curve([[0, .03], [.12, .048], [.3, .049], [.5, .043], [.75, .04], [1, .03]]), l = [];
  const boot = surf(36, 34, (u, v) => { const t = u * TAU, z = -.148 + .285 * v, h = top(v), c = Math.cos(t), s = Math.sin(t), e = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 9)), y = .058 + (h - .058) * ((c + 1) / 2 * e + (1 - e) * .4), ankle = .006 * g2(y - .15, .025) * g2(v - .68, .09), quarter = -.0025 * g2(v - .36 - (y - .06) * .5, .012), toe = .002 * sm(.2, .17, v); return [Math.sign(s) * (Math.abs(s) ** .85 * wid(v) * e * (1 - .22 * sm(.1, .25, y)) + (ankle + quarter + toe) * Math.abs(s)), y + toe * c, z]; });
  l.push(tint(boot, '#191b1f', (x, y, z) => (z < -.098 ? 1.9 : z > .06 && y < .13 ? 1.5 : 1) * (.55 + .45 * sm(.05, .12, y))));
  l.push(tint(soft(.05, .1, .015, .007).rotateX(-.32).translate(0, .222, .03), '#4a4f58'), tint(soft(.04, .062, .012, .0055).rotateX(.1).translate(0, .212, .121), '#24272d')); // languette, protège-tendon
  for (let i = 0; i < 9; i++) { const v = .29 + i * .039, z = -.148 + .285 * v, y = top(v), w = .02; for (const s of [-1, 1]) l.push(tint(tube([[-s * w, y - .009, z - .004], [0, y + .0022, z + .003], [s * w, y - .009, z + .011]], .0021, 8, 5), '#f4f5f6'), tint(new THREE.TorusGeometry(.0031, .0012, 5, 9).rotateY(Math.PI / 2).rotateZ(s * .5).translate(s * .0275, y - .0145, z + .003), '#b5bdc4')); } // lacets croisés, œillets
  for (const s of [-1, 1]) l.push(tint(tube([[0, .248, .004], [s * .02, .262, -.012], [s * .03, .243, -.03], [s * .012, .24, -.016], [0, .248, .004]], .0022, 14, 5).translate(0, -.043, .026), '#f4f5f6')); // boucle
  const hold = surf(20, 22, (u, v) => { const t = u * TAU, z = -.135 + .265 * v, c = Math.cos(t), s = Math.sin(t), arch = .03 * g2(z - .005, .045), y = .026 + .017 * (c + 1) + arch * sm(.7, -.5, c), w = .0085 + .013 * sm(-.2, 1, c), e = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 8)); return [s * w * e, y, z]; }); l.push(tint(hold, '#dfe4e8', (x, y) => .65 + .35 * sm(.025, .05, y)));
  const st = new THREE.BoxGeometry(.0036, .018, .29, 1, 2, 24), q = st.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + .0125 + 2.3 * Math.max(0, Math.abs(q.getZ(i)) - .09) ** 2); st.computeVertexNormals(); l.push(tint(st, '#a9b4bc')); return mergeGeometries(l);
}

// ---------- casque ----------
const VENT = [.12, .2, .3, .38, .62, .7, .8, .88].flatMap(u => [[u, .513], [u, .423]]);
const shellPt = (u, v, o = 0) => { const t = u * TAU, f = -Math.cos(t), sx = Math.sin(t), th = v * 1.95, y = Math.cos(th), r0 = Math.sin(th); let hole = 0; for (const [a, b] of VENT) hole = Math.max(hole, sm(1.25, .8, Math.max(Math.abs(u - a) / .0125, Math.abs(v - b) / .058)));
  const X = Math.abs(sx * r0), part = f + .22 - .5 * sm(.5, .95, v), back = sm(.025, -.025, part); // deux coques : l'arrière glisse par-dessus l'avant
  const r = .14 + o + .0045 * back * sm(.05, .3, r0) + .006 * sm(.03, .0, Math.abs(X - .24) - .035) * sm(-.05, .45, y) * sm(.1, .3, r0) + .004 * Math.sin(t * 2) ** 2 - .006 * hole + .0035 * sm(.9, .97, v) - .004 * g2(v - .8, .02) * sm(.4, .9, f); const low = v > .8 ? (f > .25 ? 1.62 : f < -.4 ? 1.95 : 1.9) : 9, k = Math.min(th, low); return [sx * Math.sin(k) * r * .95, Math.cos(k) * r * (.99 - .05 * sm(.5, 1, y)), -f * Math.sin(k) * r * 1.15]; };
function helmet() {
  const plain = g => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .5, .3); return g; }, l = [tint(surf(84, 42, (u, v) => shellPt(u, v)))];
  const brim = []; for (let i = 0; i < 40; i++) brim.push(new THREE.Vector3(...shellPt(i / 40, 1, -.001))); l.push(plain(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(brim, true), 80, .0032, 7, true), '#1b1e24'))); // jonc du bord
  l.push(plain(tint(surf(40, 8, (u, v) => shellPt(u, .62 + .36 * v, -.012)), '#15171b'))); // mousse intérieure
  for (const s of [-1, 1]) { const ring = new THREE.TorusGeometry(.027, .0042, 7, 26); ring.scale(.85, 1.15, 1).rotateY(Math.PI / 2).translate(s * .126, -.054, .012); l.push(plain(tint(ring, '#1b1e24')), plain(tint(soft(.007, .034, .03, .003, s * .133, -.016, -.008), '#e8ebee'))); for (const [y, z] of [[-.008, -.016], [-.024, .0]]) l.push(plain(tint(new THREE.CylinderGeometry(.0042, .0042, .004, 10).rotateZ(Math.PI / 2).translate(s * .1375, y, z), '#8f989f'))); } return mergeGeometries(l); // cache-oreilles, attaches, vis
}
/** Visière : vraie demi-coquille transparente, coins arrondis, bord poli et vis. */
function visor() {
  const P = (x, v) => { const a = x * 1.32, top = .016, bot = -.084 + .05 * sm(.55, 1, Math.abs(x)) ** 1.5 + .007 * g2(x, .16), y = bot + (top - bot) * v, r = 1 - .05 * (1 - v); return [Math.sin(a) * .1435 * r, y, -Math.cos(a) * .17 * r]; };
  const g = new THREE.PlaneGeometry(2, 1, 36, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...P(p.getX(i), p.getY(i) + .5)); g.computeVertexNormals(); const l = [tint(g, '#d5ebf4')], e = []; for (let i = 0; i <= 30; i++) e.push(P(1 - i / 15, 0)); l.push(tint(tube(e, .0014, 60, 5), '#5f7783')); for (const s of [-1, 1]) l.push(tint(new THREE.SphereGeometry(.0048, 10, 6).translate(...P(s * .86, .86)), '#3a4046')); return mergeGeometries(l);
}

// ---------- tête ----------
/** Surface du visage. X, y : position normalisée ; renvoie le point et ses repères. */
function skull(u, v) {
  const tu = u + .8 * Math.sin(TAU * u) / TAU, tv = v + .6 * Math.sin(TAU * v) / TAU, t = tu * TAU, th = (1 - tv) * Math.PI, y = Math.cos(th), r = Math.sin(th), sx = Math.sin(t), f = -Math.cos(t), X = sx * r, A = Math.abs(X), j = sm(.1, -.9, y), fr = Math.max(0, f); let x = X * .099 * (1 - .2 * j + .07 * g2(y + .5, .2)), z = -f * r * .113 * (1 - .05 * j), d = 0;
  d += .011 * g2(y + .02, .2) * g2(X, .065) + .025 * g2(y + .2, .1) * g2(X, .085) + .012 * g2(y + .235, .05) * g2(A - .1, .05) - .006 * g2(y + .3, .035) * g2(A - .055, .03); // arête, bout, ailes, narines
  const e = ((A - .37) / .15) ** 2 + ((y - .03 - .02 * (A - .37) / .15) / .047) ** 2; d += -.011 * g2(y - .05, .12) * g2(A - .35, .17) - .012 * sm(1.1, .7, e) + .003 * g2(y - .105, .03) * g2(A - .37, .15) + .0042 * Math.exp(-(((e - 1.45) / .5) ** 2)) + .0016 * g2(y - .14, .018) * g2(A - .37, .15); // orbite, ouverture, paupières
  d += .0075 * g2(y - .2, .075) * sm(.75, .3, A) * sm(.02, .14, A) + .006 * g2(y + .14, .15) * g2(A - .62, .17) - .0055 * g2(y + .48, .17) * g2(A - .58, .15); // arcades, pommettes, joues
  const mw = sm(.3, .2, A); d += mw * (.0065 * g2(y + .475, .045) * (1 - .35 * g2(X, .04)) + .0078 * g2(y + .59, .05) - .0065 * g2(y + .53, .016)) - .0025 * g2(y + .4, .05) * g2(X, .03) - .003 * g2(A - .31, .03) * g2(y + .53, .04) - .004 * g2(y + .69, .04) * sm(.35, .1, A) + .012 * g2(y + .86, .16) * sm(.5, .1, A) - .0025 * g2(A - .3 - (-.25 - y) * .35, .03) * g2(y + .38, .13); // lèvres, philtrum, menton, sillons
  z -= d * fr; return { p: [x, y * .135 - .045, z], X, A, y, f, sx, tu, tv };
}
const HU = 72, HV = 62;
function head() {
  const g = surf(HU, HV, (u, v) => skull(u, v).p), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, u + .8 * Math.sin(TAU * u) / TAU, v + .6 * Math.sin(TAU * v) / TAU); }
  const l = [tint(g)], flat = (g, c) => { const q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, .15, .2); return tint(g, c); };
  const neck = surf(28, 10, (u, v) => { const a = u * TAU, s = Math.sin(a), c = Math.cos(a), r = .062 + .014 * sm(.45, 0, v) + .005 * g2(Math.abs(s) - .55, .2) * sm(0, -.5, c) + .004 * g2(v - .55, .15) * g2(s, .15) * sm(0, -1, c); return [s * r, -.215 + v * .13, .018 + c * r]; }); l.push(flat(neck, '#c9b8b2'));
  for (const s of [-1, 1]) { const ear = surf(16, 10, (u, v) => { const a = u * TAU, k = Math.sin(v * Math.PI / 2), x = Math.cos(a) * .019 * k * (Math.sin(a) < 0 ? .8 : 1), y = Math.sin(a) * .031 * k; return [s * (.0965 + .012 * (1 - .4 * v) - .006 * g2(v - .55, .16) + .005 * g2(v - .85, .12)), y - .052, x + .012]; }); l.push(flat(ear, '#f0d8d0')); } return mergeGeometries(l);
}
/** Poils : coque posée sur la peau là où zone(k) est positive, enfoncée dessous ailleurs pour un bord net. */
function fur(zone, thick) {
  const keep = [], g = surf(HU, HV, (u, v) => { const k = skull(u, v), a = Math.min(1, zone(k)), n = noise(k.X * 26, k.y * 15, k.f * 26), o = a > .02 ? -.0016 + (thick * (.55 + .7 * n) + .0016) * sm(0, .5, a) : -.004, c = new THREE.Vector3(k.p[0], k.p[1] + .045, k.p[2] * .9).normalize(); keep.push(a); return [k.p[0] + c.x * o, k.p[1] + c.y * o, k.p[2] + c.z * o]; }), id = []; for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)); if (t.some(k => keep[k] > .02)) id.push(...t); } g.setIndex(id);
  const c = tint(g), a = c.attributes.color; for (let i = 0; i < a.count; i++) { const s = .5 + .5 * hash(i * .37, i * .11, 2); a.setXYZ(i, s, s, s); } return c;
}
const hair = () => mergeGeometries([fur(k => sm(.25, -.05, k.f) * sm(-.62, -.45, k.y) * sm(.35, .2, k.y), .011), fur(k => k.f > 0 ? sm(.042, .012, Math.abs(k.y - .2 - .05 * Math.sin((k.A - .18) * 6))) * sm(.13, .2, k.A) * sm(.66, .5, k.A) : 0, .0022)]);
const beard = () => fur(k => { if (k.f < -.25) return 0; const jaw = sm(-.34, -.5, k.y + .5 * Math.max(0, k.A - .35) * -1) * sm(.2, .34, Math.max(k.A, -k.y - .32)), burn = sm(.84, .93, Math.abs(k.sx)) * sm(.1, 0, k.y) * sm(-.2, 0, k.f), stache = sm(.062, .03, Math.abs(k.y + .398 + .25 * Math.max(0, k.A - .15))) * sm(.36, .28, k.A), lip = sm(.29, .22, k.A) * sm(-.655, -.625, k.y) * sm(-.425, -.455, k.y); return Math.max(stache, Math.max(jaw, burn) * (1 - lip) * sm(-1, -.95, k.y)); }, .006);
/** Yeux humides et jugulaire. */
function eyes() {
  const l = []; for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(.0132, 22, 30).rotateX(-Math.PI / 2), p = e.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const a = Math.acos(Math.max(-1, Math.min(1, -p.getZ(i) / .0132))), t = Math.atan2(p.getY(i), p.getX(i)), k = a < .2 ? [.004, .004, .006] : a < .5 ? [.075, .1, .1].map(x => x * (.55 + .6 * hash(Math.round(t * 9), 1, 1)) * (a > .43 ? .3 : 1)) : [.5, .46, .44].map((x, q) => x * (1 - .35 * sm(.6, 1.1, a) * (q ? 1 : .6)) * (p.getY(i) > .005 ? .6 : 1)); c.set(k, i * 3); } e.setAttribute('color', new THREE.BufferAttribute(c, 3)); e.rotateY(s * -.05); e.translate(s * .0366, -.041, -.0893); l.push(e);
    l.push(tint(tube([[s * .124, -.035, -.02], [s * .108, -.1, -.03], [s * .07, -.16, -.045], [0, -.186, -.06]], .0032, 16, 6), '#14161a')); } l.push(tint(soft(.05, .012, .026, .005, 0, -.187, -.064), '#1a1d22')); return mergeGeometries(l);
}
const faceTex = () => paint(2048, 1024, (g, w, h) => { // blanc = peau
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const X = w / 2, Y = v => (1 - v) * h, S = (x, y, a, b, c) => { g.save(); g.translate(x, y); g.scale(a, b); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, c); r.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (let i = 0; i < 2600; i++) { const a = Math.random() * .06; g.fillStyle = Math.random() < .6 ? `rgba(190,80,60,${a})` : `rgba(90,60,50,${a * .8})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 16, 0, 7); g.fill(); }
  S(X, Y(.26), 330, 170, 'rgba(70,60,62,.34)'); S(X, Y(.43), 90, 70, 'rgba(215,85,65,.2)'); for (const s of [-1, 1]) { S(X + s * 200, Y(.44), 130, 90, 'rgba(215,80,62,.2)'); S(X + s * 122, Y(.505), 92, 52, 'rgba(95,40,45,.42)'); S(X + s * 118, Y(.47), 74, 24, 'rgba(90,50,80,.25)'); S(X + s * 18, Y(.404), 14, 9, 'rgba(50,10,10,.9)'); g.strokeStyle = 'rgba(25,12,10,.85)'; g.lineWidth = 7; g.beginPath(); g.ellipse(X + s * 122, Y(.507), 52, 21, 0, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); S(X + s * 122, Y(.507), 50, 20, 'rgba(160,60,60,.5)'); }
  for (let i = 0; i < 9000; i++) { const x = X + (Math.random() - .5) * 720, y = Y(.13 + Math.random() * .25); if (Math.abs(x - X) < 95 && y > Y(.355) && y < Y(.29)) continue; g.fillStyle = `rgba(40,28,26,${Math.random() * .22})`; g.fillRect(x, y, 1.5, 3); } // barbe naissante
  g.fillStyle = 'rgba(158,84,76,.5)'; g.beginPath(); g.moveTo(X - 86, Y(.322)); g.quadraticCurveTo(X - 40, Y(.352), X, Y(.343)); g.quadraticCurveTo(X + 40, Y(.352), X + 86, Y(.322)); g.quadraticCurveTo(X + 40, Y(.279), X, Y(.279)); g.quadraticCurveTo(X - 40, Y(.279), X - 86, Y(.322)); g.fill(); g.strokeStyle = 'rgba(70,22,24,.9)'; g.lineWidth = 5; g.beginPath(); g.moveTo(X - 86, Y(.322)); g.quadraticCurveTo(X, Y(.319), X + 86, Y(.322)); g.stroke();
  for (const v of [.66, .69]) { g.strokeStyle = 'rgba(120,60,50,.14)'; g.lineWidth = 5; g.beginPath(); g.moveTo(X - 130, Y(v)); g.quadraticCurveTo(X, Y(v + .012), X + 130, Y(v)); g.stroke(); }
});

// ---------- gardien ----------
/** Coque du masque au point normalisé (X, y), devant ou derrière. */
function maskPt(X, y, front, f, o = 0) {
  const jaw = sm(-.15, -1, y), w = .146 + o + .0035 * g2(y - .34, .08) * front - .004 * g2(Math.abs(X) - .8, .035) * sm(-.7, -.2, y) * front + (front ? 0 : .004);
  return [X * w * (1 - (front ? .3 : .16) * jaw), y * .168 + .004, -f * ((front ? .166 : .15) + o + .007 * g2(y - .36, .1) * front * sm(.75, .3, Math.abs(X))) - .034 * sm(-.35, -.85, y) * Math.max(0, f) * front];
}
const onMask = (X, y, o) => maskPt(X, y, 1, Math.sqrt(Math.max(0, 1 - y * y - X * X)), o);
const EYE = (X, y) => (Math.abs(X / (.6 - .12 * sm(-.3, -.75, y))) ** 2.6 + Math.abs((y + .2) / .47) ** 2.6) ** (1 / 2.6);
const rimPts = (o, k = 1) => { const l = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 1; for (let n = 0; n < 18; n++) { const m = (lo + hi) / 2; EYE(c * m, -.2 + s * m) < k ? lo = m : hi = m; } l.push(onMask(c * lo, -.2 + s * lo, o)); } return l; };
function mask() {
  const pos = [], g = surf(76, 60, (u, v) => { const t = u * TAU, th = (1 - v) * Math.PI, y = Math.cos(th), r = Math.sin(th), f = -Math.cos(t), X = Math.sin(t) * r, front = f > -.12 ? 1 : 0; pos.push((f > 0 && EYE(X, y) < 1) || y < -.94 || (f < .15 && y < -.55 - .3 * sm(-.3, .15, f)) ? 0 : 1); return maskPt(X, y, front, f * r, .0015 * g2(f + .07, .03)); }), id = []; for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)); if (t.some(k => pos[k])) id.push(...t); } g.setIndex(id);
  const dark = g => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .5, .36); return g; }, l = [tint(g)];
  l.push(dark(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts(.0005).map(p => new THREE.Vector3(...p)), true), 90, .0052, 8, true), '#22262c')));
  for (const s of [-1, 1]) { for (const [X, y] of [[.66, .42], [.74, .3]]) { const q = onMask(s * X, y, .001); l.push(dark(tint(new THREE.SphereGeometry(.0085, 12, 8).scale(1.5, .7, .6).rotateY(-s * .8).translate(...q), '#15181c'))); } for (const y of [-.3, .1]) l.push(dark(tint(new THREE.SphereGeometry(.0055, 10, 6).translate(s * .1475 * Math.sqrt(1 - y * y), y * .168, -.012), '#aab4bb'))); for (const y of [-.05, .38]) { const q = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * 1.5, r = Math.sqrt(1 - y * y); q.push(maskPt(s * Math.sin(a) * r, y - .06 * Math.sin(a), 0, -Math.cos(a) * r, .0005)); } l.push(dark(tint(tube(q, .0032, 20, 6), '#23272d'))); } } // évents, rivets, sangles
  return mergeGeometries(l);
}
/** Grille « œil de chat » : barres soudées qui suivent la coque, espace dégagé devant les yeux. */
function cage() {
  const l = [], bar = (f, a, b, r = .0026) => { const q = []; for (let i = 0; i <= 12; i++) q.push(onMask(...f(a + (b - a) * i / 12), .007)); l.push(tube(q, r, 24, 7)); }, span = y => { let m = 0; while (EYE(m, y) < 1.06) m += .01; return m; };
  for (const y of [.14, .02, -.34, -.45, -.56]) { const w = span(y); bar(t => [t, y - .05 * (t / w) ** 2 * (y > -.1 ? 1 : -.6)], -w, w); } for (const x of [-.36, -.12, .12, .36]) bar(t => [x * (1 - .1 * (t + .2) ** 2), t], .25, -.66 + .1 * Math.abs(x));
  l.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts(.0065, 1.05).map(p => new THREE.Vector3(...p)), true), 80, .003, 7, true)); return mergeGeometries(l.map(g => tint(g)));
}
/** Jambière moderne : face lisse peinte, bord extérieur roulé, trois boudins de genou, cou-de-pied cassé vers l'avant. */
function pad() {
  const f = new THREE.BoxGeometry(.29, .86, .1, 22, 96, 3), p = f.attributes.position, uv = f.attributes.uv, sh = []; for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / .145, y = p.getY(i) / .86 + .5, z = p.getZ(i), k = z < -.049 ? 1 : 0, A = Math.abs(x), knee = sm(.4, .43, y) * sm(.61, .58, y), roll = Math.abs(Math.sin((y - .41) / .19 * Math.PI * 3)) ** .6 * knee, seam = g2(y - .2, .006) + g2(y - .405, .006) + g2(y - .605, .006) + g2(y - .8, .006), edge = g2(A - .86, .09), groove = g2(A - .7, .02);
    const w = .145 * (1 - .13 * sm(.8, 1, y) ** 1.5 - .05 * sm(.16, 0, y)), rd = Math.sqrt(Math.max(0, 1 - sm(.88, 1, A) * .75)) * Math.sqrt(Math.max(.1, 1 - sm(.95, 1, y) * .8));
    uv.setXY(i, .5 - x * .5, .5 + (y - .5) * .96); sh.push((1 - .45 * Math.min(1, seam + groove * .8) * k) * (.62 + .38 * sm(0, .1, y)) * (k ? 1 : .8));
    p.setXYZ(i, x * w, y * .86, (z + .05) * (k ? 1 : 1) - .05 - .035 - k * (.05 * rd - .02 + .016 * roll * (1 - .5 * A * A) + .012 * edge - .008 * groove - .007 * seam + .022 * g2(y - .5, .16)) - .075 * sm(.15, 0, y) * (k ? 1 : .6) + .02 * sm(.8, 1, y)); }
  f.computeVertexNormals(); const c = new Float32Array(sh.length * 3); sh.forEach((v, i) => c.fill(v, i * 3, i * 3 + 3)); f.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const at = (g, c, k) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .02, .02); return tint(g, c, k); }, l = [f]; // (0,02 ; 0,02) : coin blanc de la peinture
  for (const s of [-1, 1]) l.push(at(soft(.04, .74, .11, .018, s * .122, .44, .005), s > 0 ? '#2a2f37' : '#c9ced2', (x, y) => .6 + .4 * sm(0, .2, y))); l.push(at(soft(.17, .18, .07, .03, 0, .46, .055), '#3a4049'), at(soft(.2, .1, .15, .035, 0, .055, -.07), '#dfe3e5', () => .7)); // ailes, coussin du genou, cou-de-pied
  for (const y of [.14, .3, .6, .74]) { l.push(at(tube([[-.13, y, .03], [-.09, y, .075], [0, y, .09], [.09, y, .075], [.13, y, .03]], .009, 16, 6).scale(1, 1, 1), '#1c1f24')); l.push(at(soft(.03, .03, .008, .003, .085, y, .085), '#aab2b9')); } return mergeGeometries(l);
}
/** Mitaine : panier profond, pouce et doigts en deux mâchoires, tissage en T, poignet large. */
export function trapper() {
  const R = a => .15 + .022 * g2(Math.atan2(Math.sin(a - 1.1), Math.cos(a - 1.1)), .5) + .012 * g2(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6)), .7), at = (a, r) => [Math.cos(a) * R(a) * r, Math.sin(a) * R(a) * r * 1.08], l = [];
  const bowl = d => surf(44, 14, (u, v) => { const a = u * TAU, r = Math.max(.001, v), [x, y] = at(a, r); return [x, y, .088 * (1 - r ** 2.4) * (1 + .3 * g2(a - 1.1, .7) * sm(.1, .6, r)) + d]; });
  l.push(sw(bowl(0), 'tan', (x, y) => .3 + .7 * sm(0, .16, Math.hypot(x, y))), sw(bowl(.016), 'main', (x, y) => .6 + .4 * sm(.02, .15, Math.hypot(x, y)))); // creux et dos
  const arc = (a, b, r, c, z) => { const q = []; for (let i = 0; i <= 16; i++) { const t = a + (b - a) * i / 16, [x, y] = at(t, 1); q.push([x, y, z + .01 * Math.sin(t * 2)]); } const g = tube(q, r, 40, 10); l.push(sw(g, c)); for (const e of [0, 16]) l.push(sw(new THREE.SphereGeometry(r, 10, 8).translate(...q[e]), c)); };
  arc(1.42, 4.5, .024, 'pad', .004); arc(-1.5, .72, .025, 'pad', .004); arc(1.5, 4.4, .0085, 'accent', -.02); arc(-1.4, .66, .0085, 'accent', -.021); // mâchoires et liserés
  const T = (a, r, z) => { const [x, y] = at(a, r); return [x, y, z]; }; for (let i = 0; i < 5; i++) { const r = .62 + i * .1, z = .05 * (1 - r ** 2) * 1.3 - .004; l.push(sw(tube([T(.68, r, z), T(1.07, r * 1.02, z + .008), T(1.46, r, z)], .0042, 14, 6), 'lace')); } for (let i = 0; i < 4; i++) { const a = .8 + i * .18; l.push(sw(tube([T(a, .58, .05), T(a + .02, .8, .032), T(a, 1.05, -.004)], .0038, 12, 6), 'lace')); } // panier tressé
  for (let i = 0; i < 16; i++) { const a = 1.7 + i * .17; l.push(sw(new THREE.TorusGeometry(.0262, .0019, 5, 14).rotateX(Math.PI / 2).rotateZ(a).translate(...T(a, 1, .004)), 'lace')); } // lacet enroulé
  l.push(sw(soft(.19, .2, .085, .034, -.025, -.235, .03), 'pad', (x, y) => .6 + .4 * sm(-.13, -.2, y)), sw(soft(.155, .15, .02, .009, -.025, -.24, -.018), 'main'), sw(soft(.195, .024, .09, .01, -.025, -.19, .03), 'dark'), sw(soft(.04, .05, .012, .005, .03, -.27, .077), 'dark')); l.push(...stitch([[-.09, -.18, -.03], [-.09, -.3, -.03], [.04, -.3, -.03], [.04, -.18, -.03]], 34)); return mergeGeometries(l);
}
/** Bouclier : planche légèrement creusée, coins ronds, côté de protection, gant derrière. */
export function blocker() {
  const g = new THREE.BoxGeometry(.21, .385, .045, 16, 28, 2), p = g.attributes.position, uv = g.attributes.uv, sh = []; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const X = Math.abs(x) / .105, Y = Math.abs(y) / .1925, k = z < -.02 ? 1 : 0, c = Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - .075), Math.max(0, Math.abs(y) - .1625)) - .03), q = Math.max(X, Y), e = sm(.86, 1, q), gr = g2(q - .8, .025); if (c) { const ax = Math.abs(x) - .075, ay = Math.abs(y) - .1625, m = .03 / Math.hypot(ax, ay); x = Math.sign(x) * (.075 + ax * m); y = Math.sign(y) * (.1625 + ay * m); }
    uv.setXY(i, .5 - p.getX(i) / .21, .5 + p.getY(i) / .385); sh.push(k ? 1 - .4 * gr : .7); p.setXYZ(i, x, y - .04, z - .085 + k * (.014 * e - .004 * gr + .006) - .03 * sm(.1, .19, y) ** 2 - .05 * x * x * 10 * .2); } g.computeVertexNormals(); const c = new Float32Array(sh.length * 3); sh.forEach((v, i) => c.fill(v, i * 3, i * 3 + 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const at = (g, c, k) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .02, .02); return tint(g, c, k); }, l = [g, at(soft(.03, .24, .08, .014, .095, -.02, -.04), '#e6eaec'), at(soft(.1, .1, .11, .03, 0, 0, .005), '#343941'), at(soft(.09, .07, .1, .024, 0, -.01, .07), '#22262c')];
  for (let i = 0; i < 4; i++) l.push(at(new THREE.CapsuleGeometry(.0125, .03, 5, 10).rotateZ(Math.PI / 2).translate(-.01, .036 - i * .026, -.05), '#a98a63')); l.push(at(new THREE.CapsuleGeometry(.015, .04, 5, 10).rotateX(1.2).translate(-.045, .05, -.01), '#a98a63')); return mergeGeometries(l);
}
/** Bâton de gardien : palette rubanée, et pagaie biseautée posée le long du manche (y = 0 talon, 1 haut). */
const gblade = (blade, LEN) => tint(blade(1.25, -1, LEN, 30, 8));
function paddle() { const at = (g, c, k) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .99, .98); return tint(g, c, k); }, prof = (o, a, b, n) => surf(28, n, (u, v) => { const t = u * TAU, s = Math.sin(t), c = Math.cos(t), y = a + (b - a) * v, w = (.044 - .029 * sm(.9, 1, y)) + o, d = .0245 - .003 * y + o; return [Math.sign(s) * Math.abs(s) ** .4 * w, y, Math.sign(c) * Math.abs(c) ** .5 * d * (1 - .25 * sm(.6, 1, Math.abs(s)))]; }), l = [at(prof(0, -.02, 1, 30), '#ffffff', x => .78 + .22 * sm(.046, .03, Math.abs(x)))]; for (const [a, b, c] of [[.74, .8, '#c4122f'], [.69, .72, '#17336b'], [.2, .25, '#c4122f']]) l.push(at(prof(.0005, a, b, 1), c)); return mergeGeometries(l); }
/** Manche : pans coupés, pommeau de ruban en haut, évasement vers la palette. y = 0 palette, 1 bout. */
const shaft = () => { const g = surf(16, 40, (u, v) => { const t = u * TAU + .39, s = Math.sin(t), c = Math.cos(t), knob = .0055 * sm(.968, .975, v) * sm(1, .992, v), tape = .0011 * sm(.875, .88, v), e = v === 1 || v === 0 ? .02 : 1; return [Math.sign(s) * (Math.abs(s) ** .55 * (.0125 - .003 * sm(.07, 0, v)) + (knob + tape) * Math.abs(s)) * e, v, Math.sign(c) * (Math.abs(c) ** .55 * (.0165 + .006 * sm(.06, 0, v)) + (knob + tape) * Math.abs(c)) * e]; }); return g; };
const shaftTex = () => paint(512, 2048, (g, w, h) => {
  g.fillStyle = '#131519'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 12) for (let x = 0; x < w; x += 12) { g.fillStyle = (x + y) / 12 % 2 ? '#1e2229' : '#111317'; g.fillRect(x, y, 12, 12); } const Y = v => (1 - v) * h; g.fillStyle = '#c4122f'; g.fillRect(0, Y(.6), w, h * .17); g.fillStyle = '#f2f3f4'; g.fillRect(0, Y(.415), w, 16); g.fillRect(0, Y(.62), w, 16);
  for (const x of [w * .2, w * .7]) { g.save(); g.translate(x, Y(.74)); g.rotate(Math.PI / 2); g.scale(1, 1.5); g.fillStyle = '#f2f3f4'; g.font = font(66); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GLACE VIVE', 0, 0); g.restore(); }
  g.fillStyle = '#ecece8'; g.fillRect(0, 0, w, h * .122); g.strokeStyle = 'rgba(70,72,70,.45)'; g.lineWidth = 4; for (let y = -60; y < h * .122; y += 20) { g.beginPath(); g.moveTo(0, y + 30); g.lineTo(w, y); g.stroke(); } });
const tapeTex = (bg, line) => paint(512, 128, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); for (let x = -10; x < w - 20; x += 26) { g.fillStyle = grad(g, x, 0, x + 26, 0, [0, line], [.16, 'rgba(255,255,255,.14)'], [.4, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.14)']); g.beginPath(); g.moveTo(x + 9, 0); g.lineTo(x + 35, 0); g.lineTo(x + 20, h); g.lineTo(x - 6, h); g.fill(); } for (let i = 0; i < 3000; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.14)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });

// peintures d'équipe : deux cases côte à côte
const two = (w, h, f) => { const t = paint(w * 2, h, g => [0, 1].forEach(e => { g.save(); g.beginPath(); g.rect(e * w, 0, w, h); g.clip(); g.translate(e * w, 0); f(g, w, h, e); g.restore(); })); t.repeat.set(.5, 1); return t; }, poly = (g, c, ...q) => { g.fillStyle = c; g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); };
const word = (g, s, x, y, n, c, m) => { g.font = font(n); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y, m); };
const padTex = KIT => two(512, 1536, (g, w, h, e) => { const k = KIT[e], A = e ? k.band : k.base, B = e ? k.helmet : k.band, X = a => a * w, Y = a => a * h; g.fillStyle = k.pad; g.fillRect(0, 0, w, h);
  poly(g, B, [0, 0], [X(1), 0], [X(1), Y(.1)], [X(.5), Y(.17)], [0, Y(.1)]); poly(g, A, [0, Y(.12)], [X(.5), Y(.19)], [X(1), Y(.12)], [X(1), Y(.15)], [X(.5), Y(.22)], [0, Y(.15)]); // pointe de cuisse
  for (const s of [0, 1]) { const q = a => X(s ? 1 - a : a); poly(g, B, [q(0), Y(.24)], [q(.17), Y(.3)], [q(.17), Y(.72)], [q(0), Y(.8)]); poly(g, A, [q(.17), Y(.3)], [q(.225), Y(.32)], [q(.225), Y(.7)], [q(.17), Y(.72)]); }
  poly(g, B, [0, Y(1)], [X(1), Y(1)], [X(1), Y(.9)], [X(.5), Y(.83)], [0, Y(.9)]); poly(g, A, [0, Y(.875)], [X(.5), Y(.805)], [X(1), Y(.875)], [X(1), Y(.845)], [X(.5), Y(.775)], [0, Y(.845)]); word(g, 'GLACE VIVE', X(.5), Y(.305), 78, B, X(.5)); word(g, e ? 'HARFANGS' : 'CARCAJOUS', X(.5), Y(.7), 50, A, X(.46));
  for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(20,20,26,${.1 + Math.random() * .16})`; g.lineWidth = 5 + Math.random() * 14; g.lineCap = 'round'; const x = Math.random() * w, y = h * (.35 + Math.random() * .6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 - Math.random() * 60, y + 24); g.stroke(); } // traces de rondelles
  g.fillStyle = '#ffffff'; g.fillRect(0, h - 64, 26, 64); });
const blockTex = KIT => two(256, 512, (g, w, h, e) => { const k = KIT[e], A = e ? k.band : k.base, B = e ? k.helmet : k.band; g.fillStyle = k.pad; g.fillRect(0, 0, w, h); poly(g, B, [0, 0], [w, 0], [w, h * .16], [0, h * .3]); poly(g, A, [0, h * .33], [w, h * .19], [w, h * .24], [0, h * .38]); poly(g, B, [0, h], [w, h], [w, h * .8], [0, h * .9]); word(g, 'GV', w / 2, h * .58, 130, B); g.strokeStyle = 'rgba(20,20,26,.2)'; g.lineWidth = 8; for (let i = 0; i < 5; i++) { const x = Math.random() * w, y = h * Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20, y + 14); g.stroke(); } g.fillStyle = '#fff'; g.fillRect(0, h - 24, 14, 24); });
const maskTex = (KIT, owl) => two(1024, 512, (g, w, h, e) => { const k = KIT[e], A = e ? k.band : k.base, B = e ? k.helmet : k.band, X = a => a * w, Y = v => (1 - v) * h; g.fillStyle = k.edge; g.fillRect(0, 0, w, h); // avant au centre, v = 0,36 : zone unie pour les pièces rapportées
  for (const s of [0, 1]) { const q = a => X(s ? 1 - a : a); poly(g, B, [q(0), Y(.98)], [q(.2), Y(.9)], [q(.36), Y(.72)], [q(.3), Y(.6)], [q(.39), Y(.52)], [q(.3), Y(.44)], [q(.37), Y(.3)], [q(.26), Y(.12)], [q(0), Y(.1)]); g.strokeStyle = A; g.lineWidth = 17; g.lineJoin = 'miter'; g.beginPath(); [[.2, .9], [.36, .72], [.3, .6], [.39, .52], [.3, .44], [.37, .3], [.26, .12]].forEach(([a, b], i) => i ? g.lineTo(q(a), Y(b)) : g.moveTo(q(a), Y(b))); g.stroke(); }
  for (const u of [.245, .755]) { g.save(); g.translate(X(u), Y(.55)); g.scale(62, 72); e ? owl(g) : drawLogo(g); g.restore(); } poly(g, A, [X(.5) - 120, 0], [X(.5) + 120, 0], [X(.5), Y(.63)]); poly(g, B, [X(.5) - 80, 0], [X(.5) + 80, 0], [X(.5), Y(.68)]); g.fillStyle = '#fff'; g.fillRect(X(.5) - 20, Y(.36) - 20, 40, 40); });

/** Maille de chandail : petits trous réguliers et froissement léger. */
const knit = () => { const r = relief(256, (x, y) => { const a = x / 256 * TAU, b = y / 256 * TAU, o = Math.round(y / 16) % 2 * Math.PI; return .5 + .12 * Math.sin(a * 2 + 1.7 * Math.sin(b)) * Math.cos(b * 3) + .1 * Math.max(0, Math.sin(a * 16 + o)) * Math.abs(Math.sin(b * 8)); }, 2.2); r.repeat.set(7, 5); return r; };
/** Pièces détaillées : { nom: [géométrie, matériau ou null pour garder l'actuel, projette une ombre] } */
export function detailed(cloth, { KIT, owl, blade, LEN, helmetMap }) {
  const n = knit(), M = o => new THREE.MeshStandardMaterial({ roughness: .8, ...o }), pore = relief(128, (x, y) => hash(x * .7, y * .7, 1) * .5 + .5 * noise(x / 4, y / 4, 0), .9); pore.repeat.set(14, 9);
  const team = o => { const m = celled(M({ vertexColors: true, ...o })); m.userData.team = true; return m; }, kit = team({ map: swatches(KIT), roughness: .55 }), tape = M({ map: tapeTex('#24272c', 'rgba(0,0,0,.6)'), roughness: .92 }), gum = M({ map: tapeTex('#f0eee8', 'rgba(90,90,86,.5)'), vertexColors: true, roughness: .7 });
  return {
    torso: [torso(), cloth('torso', n), 1], pants: [pants(), cloth('pants', n), 1], upper: [upper(), cloth('upper', n), 1], fore: [fore(), cloth('fore', n), 1], thigh: [thigh(), cloth('thigh', n), 1], shin: [shin(), cloth('shin', n), 1],
    glove: [glove(), kit, 0], skate: [skate(), null, 0], helmet: [helmet(), M({ map: helmetMap, vertexColors: true, roughness: .2, envMapIntensity: 1.35, side: THREE.DoubleSide }), 1], visor: [visor(), M({ vertexColors: true, transparent: true, opacity: .2, roughness: .03, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }), 0],
    pad: [pad(), team({ map: padTex(KIT), roughness: .38 }), 1], trapper: [trapper(), kit, 1], blocker: [blocker(), team({ map: blockTex(KIT), roughness: .38 }), 1], mask: [mask(), team({ map: maskTex(KIT, owl), roughness: .14, envMapIntensity: 1.4, side: THREE.DoubleSide }), 1], cage: [cage(), null, 0],
    shaft: [shaft(), M({ map: shaftTex(), roughness: .3 }), 1], blade: [blade(1, -1, LEN, 32, 8), tape, 1], gblade: [gblade(blade, LEN), gum, 1], paddle: [paddle(), gum, 1],
    head: [head(), M({ map: faceTex(), normalMap: pore, normalScale: new THREE.Vector2(.25, .25), vertexColors: true, roughness: .5 }), 0], eyes: [eyes(), M({ vertexColors: true, roughness: .07, envMapIntensity: 1.6 }), 0], hair: [hair(), M({ vertexColors: true, roughness: .7 }), 0], beard: [beard(), M({ vertexColors: true, roughness: .78 }), 0]
  };
}
