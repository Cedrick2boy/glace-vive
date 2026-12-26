// Aréna : glace, bandes, baies vitrées, buts, gradins, éclairage et tableau de pointage.
import * as THREE from 'three';
import { RINK, NET, PUCK } from './physics.js';

const tex = (c, aniso = 8) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const RED = '#c4122f', BLUE = '#0a4da2';

function outline(inset = 0, seg = 14) {
  const { hw, hl, r } = RINK, pts = [], R = r - inset;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]])
    for (let i = 0; i <= seg; i++) {
      const a = (a0 + 90 * i / seg) * Math.PI / 180;
      pts.push(new THREE.Vector2(sx * (hw - r) + Math.cos(a) * R, sz * (hl - r) + Math.sin(a) * R));
    }
  return pts;
}

function iceTexture() {
  const S = 34, W = Math.round(RINK.hw * 2 * S), H = Math.round(RINK.hl * 2 * S), [c, g] = canvas(W, H);
  g.fillStyle = '#dceaf2'; g.fillRect(0, 0, W, H);
  g.translate(W / 2, H / 2); g.scale(S, S);
  // nuances de glace et traces de patins
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '170,200,220'},.05)`; g.beginPath(); g.ellipse((Math.random() - .5) * 26, (Math.random() - .5) * 61, 1 + Math.random() * 3, .5 + Math.random() * 2, Math.random() * 3, 0, 7); g.fill(); }
  const hline = (z, w, col) => { g.fillStyle = col; g.fillRect(-RINK.hw, z - w / 2, RINK.hw * 2, w); };
  hline(0, .3, RED); for (let x = -12.6; x < 13; x += .8) { g.fillStyle = '#f4f8fb'; g.fillRect(x, -.05, .3, .1); }
  hline(RINK.blue + .15, .3, BLUE); hline(-RINK.blue - .15, .3, BLUE);
  hline(RINK.goal, .06, RED); hline(-RINK.goal, .06, RED);
  g.lineWidth = .055;
  const circle = (x, z, r, col) => { g.strokeStyle = col; g.beginPath(); g.arc(x, z, r, 0, 7); g.stroke(); };
  const dot = (x, z, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); };
  circle(0, 0, 4.57, BLUE); dot(0, 0, .16, BLUE);
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const x = sx * 6.7, z = sz * 21; dot(x, sz * 6.1, .3, RED); dot(x, z, .3, RED); circle(x, z, 4.57, RED);
      g.fillStyle = RED;
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) { g.fillRect(x + dx * .35 - (dx < 0 ? .9 : 0), z + dz * .3 - .025, .9, .05); g.fillRect(x + dx * .35 - .025, z + dz * .3 - (dz < 0 ? 1.1 : 0), .05, 1.1); }
      for (const dz of [-.85, .85]) for (const dx of [-1, 1]) g.fillRect(x + dx * 4.85 - .3, z + dz - .025, .6, .05);
    }
    // territoire du gardien
    g.fillStyle = 'rgba(96,170,220,.55)'; g.strokeStyle = RED; g.beginPath();
    const a = Math.acos(1.22 / 1.83); g.moveTo(-1.22, sz * RINK.goal);
    g.arc(0, sz * RINK.goal, 1.83, sz > 0 ? Math.PI + a : Math.PI - a, sz > 0 ? -a : a, sz < 0); g.lineTo(1.22, sz * RINK.goal); g.fill(); g.stroke();
  }
  // logo central
  g.save(); g.fillStyle = RED; g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fill(); g.fillStyle = '#f4f8fb'; g.beginPath(); g.arc(0, 0, 2.35, 0, 7); g.fill();
  g.fillStyle = '#12233f'; g.beginPath(); g.moveTo(-1.7, .9); g.lineTo(-.55, -1.3); g.lineTo(0, -.3); g.lineTo(.55, -1.3); g.lineTo(1.7, .9); g.lineTo(.8, .9); g.lineTo(0, 1.6); g.lineTo(-.8, .9); g.fill();
  g.fillStyle = RED; g.fillRect(-.9, .15, .6, .16); g.fillRect(.3, .15, .6, .16); g.restore();
  g.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const x = (Math.random() - .5) * 26, z = (Math.random() - .5) * 61, a = Math.random() * 7, l = .4 + Math.random() * 2.4;
    g.strokeStyle = `rgba(${Math.random() < .55 ? '255,255,255' : '120,150,175'},${.12 + Math.random() * .2})`; g.lineWidth = .008 + Math.random() * .016;
    g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + Math.random() * .4, z + Math.sin(a) * l / 2, x + Math.cos(a) * l, z + Math.sin(a) * l); g.stroke();
  }
  return tex(c, 16);
}

function wall(pts, y0, y1, uRep) {
  const p = [], uv = [], idx = []; let L = 0; const n = pts.length;
  for (let i = 0; i <= n; i++) {
    const a = pts[i % n]; if (i) L += a.distanceTo(pts[i - 1]);
    p.push(a.x, y0, a.y, a.x, y1, a.y); uv.push(L / uRep, 0, L / uRep, 1);
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function boardsTexture() {
  const [c, g] = canvas(4096, 256);
  g.fillStyle = '#f3f5f6'; g.fillRect(0, 0, 4096, 256);
  const ads = [['CARCAJOUS', RED, '#fff'], ['Poutine du Rang 4', '#fff', '#3a2414'], ['GLACE VIVE', '#12233f', '#fff'], ['Aiguisage Tremblay', '#ffd21f', '#111'], ['Boréal Radio', '#0a4da2', '#fff'], ['Garage du Nord', '#fff', RED], ['Café La Mise au jeu', '#1c5c4a', '#fff'], ['HARFANGS', '#fff', '#12233f']];
  ads.forEach(([s, bg, fg], i) => { const x = i * 512; g.fillStyle = bg; g.fillRect(x + 14, 26, 484, 168); g.fillStyle = fg; g.font = '800 62px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x + 256, 112, 450); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 3, 256); });
  g.fillStyle = '#f2c417'; g.fillRect(0, 206, 4096, 50);
  g.fillStyle = 'rgba(20,20,30,.16)'; for (let i = 0; i < 260; i++) g.fillRect(Math.random() * 4096, 20 + Math.random() * 180, 4 + Math.random() * 40, 2);
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; return t;
}

function netMesh(mat) {
  const p = [], idx = [], { hw, h, d } = NET, q = (a, b, c2, d2, nu, nv) => {
    const base = p.length / 3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv; for (let k = 0; k < 3; k++) p.push((a[k] * (1 - u) + b[k] * u) * (1 - v) + (d2[k] * (1 - u) + c2[k] * u) * v); }
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const o = base + i * (nv + 1) + j; if (i < nu) idx.push(o, o + nv + 1); if (j < nv) idx.push(o, o + 1); }
  };
  q([-hw, h, .5], [hw, h, .5], [hw, 0, d], [-hw, 0, d], 36, 26); q([-hw, h, 0], [hw, h, 0], [hw, h, .5], [-hw, h, .5], 36, 10);
  for (const s of [-1, 1]) q([s * hw, h, 0], [s * hw, h, .5], [s * hw, 0, d], [s * hw, 0, 0], 18, 24);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); return new THREE.LineSegments(g, mat);
}

function envMap(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color('#20262e');
  const m = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  for (let i = -3; i <= 3; i++) for (const x of [-7, 0, 7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, .2, 1.4), m('#fff6e8', 14)); b.position.set(x, 9, i * 4); s.add(b); }
  const f = new THREE.Mesh(new THREE.BoxGeometry(60, .1, 60), m('#cfe0ea', .75)); f.position.y = -5; s.add(f);
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, .04); pm.dispose(); return rt.texture;
}

export class Rink {
  constructor(renderer, scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.scene = scene; scene.environment = envMap(renderer); scene.environmentIntensity = .55;
    const add = (g, m, parent = this.group) => { const o = new THREE.Mesh(g, m); parent.add(o); return o; };
    const std = o => new THREE.MeshStandardMaterial(o);
    scene.add(new THREE.HemisphereLight('#f4faff', '#b9cbd6', 1.35));
    const sun = new THREE.DirectionalLight('#fff4e2', 1.7); sun.position.set(6, 20, 9); scene.add(sun);

    // glace
    const shape = new THREE.Shape(outline().map(p => new THREE.Vector2(p.x, -p.y)));
    const ig = new THREE.ShapeGeometry(shape); ig.rotateX(-Math.PI / 2);
    const uv = ig.attributes.uv, ps = ig.attributes.position;
    for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i) / (RINK.hw * 2) + .5, .5 - ps.getZ(i) / (RINK.hl * 2));
    this.ice = add(ig, std({ map: iceTexture(), roughness: .13, metalness: 0, envMapIntensity: 1.5 }));
    // bandes
    const pts = outline(), out = outline(-.12);
    add(wall(pts, 0, 1.07, 22), std({ map: boardsTexture(), roughness: .45, side: THREE.DoubleSide }));
    add(wall(out, 0, 1.07, 22), std({ color: '#26303c', side: THREE.DoubleSide }));
    const cap = []; const ci = []; pts.forEach((p, i) => { cap.push(p.x, 1.07, p.y, out[i].x, 1.07, out[i].y); const a = i * 2, b = ((i + 1) % pts.length) * 2; ci.push(a, a + 1, b, b, a + 1, b + 1); });
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)); cg.setIndex(ci); cg.computeVertexNormals(); add(cg, std({ color: RED, roughness: .5, side: THREE.DoubleSide }));
    const glass = add(wall(outline(-.05), 1.07, RINK.glass, 2.4), new THREE.MeshBasicMaterial({ color: '#cfe6ef', transparent: true, opacity: .075, side: THREE.DoubleSide, depthWrite: false })); glass.renderOrder = 5;
    const posts = [], gp = outline(-.05); let acc = 0;
    gp.forEach((p, i) => { const q = gp[(i + 1) % gp.length], l = p.distanceTo(q), n = Math.max(1, Math.round(l / 2.4)); acc += l; if (l < 1.4 && i % 3) return; for (let k = 0; k < n; k++) posts.push(p.clone().lerp(q, k / n)); });
    const pi = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, RINK.glass - 1.07, .035), std({ color: '#9fb0ba', metalness: .7, roughness: .35 }), posts.length), M = new THREE.Matrix4();
    posts.forEach((p, i) => pi.setMatrixAt(i, M.makeTranslation(p.x, (RINK.glass + 1.07) / 2, p.y))); this.group.add(pi);

    // buts
    const red = std({ color: '#d5122d', roughness: .35, metalness: .2 }), nm = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .7 });
    this.goals = [1, -1].map(s => {
      const g = new THREE.Group(); g.position.z = s * RINK.goal; if (s < 0) g.rotation.y = Math.PI; this.group.add(g);
      const tube = (a, b, r = NET.post) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = add(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 12), red, g); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); };
      const w = NET.hw + NET.post, h = NET.h + NET.post;
      tube([-w, 0, 0], [-w, h, 0]); tube([w, 0, 0], [w, h, 0]); tube([-w, h, 0], [w, h, 0]);
      for (const x of [-w, w]) { tube([x, .03, 0], [x, .03, .75], .02); tube([x, h, 0], [x, h, .5], .02); tube([x, h, .5], [x, .03, .95], .02); }
      tube([-w, .03, .95], [w, .03, .95], .025); tube([-w, h, .5], [w, h, .5], .02);
      g.add(netMesh(nm));
      const lamp = add(new THREE.SphereGeometry(.16, 16, 10), new THREE.MeshBasicMaterial({ color: '#4a0b12' })); lamp.position.set(0, 2.95, s * (RINK.hl + .1));
      return { lamp: lamp.material };
    });
    this.stands(std);
    this.board(std);
    // rondelle, avec moletage
    const pg = new THREE.CylinderGeometry(PUCK.r, PUCK.r, PUCK.h, 28);
    this.puck = new THREE.Mesh(pg, std({ color: '#0b0c0e', roughness: .55 })); scene.add(this.puck);
    const [sc, sg] = canvas(64, 64), gr = sg.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(10,25,45,.55)'); gr.addColorStop(1, 'rgba(10,25,45,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
    this.shadowTex = tex(sc, 1);
  }

  stands(std) {
    const steps = 9, pos = [], g = this.group, geo = new THREE.BufferGeometry(), p = [], idx = [];
    const ring = (o, y) => { const b = p.length / 3, pts = outline(-o); pts.forEach(q => p.push(q.x, y, q.y)); return [b, pts.length, pts]; };
    let prev = ring(1.6, 0);
    for (let s = 0; s < steps; s++) {
      const y = .9 + s * .52, o = 1.6 + s * .95; const a = ring(o, y), b = ring(o + .95, y);
      for (const [f, t] of [[prev, a], [a, b]]) for (let i = 0; i < a[1]; i++) { const j = (i + 1) % a[1]; idx.push(f[0] + i, t[0] + i, f[0] + j, f[0] + j, t[0] + i, t[0] + j); }
      prev = b;
      const mid = outline(-(o + .45));
      for (let i = 0; i < mid.length; i++) { const A = mid[i], B = mid[(i + 1) % mid.length], n = Math.max(1, Math.floor(A.distanceTo(B) / .72)); for (let k = 0; k < n; k++) if (Math.random() < .8) { const q = A.clone().lerp(B, (k + .3 * Math.random()) / n); pos.push([q.x, y, q.y]); } }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#39434f', side: THREE.DoubleSide })));
    // foule : buste + tête, deux maillages instanciés seulement
    const body = new THREE.CapsuleGeometry(.17, .26, 1, 6), head = new THREE.SphereGeometry(.12, 6, 4);
    body.scale(1.15, 1, .72); const cols = [RED, RED, '#f0f2f4', '#12233f', '#5a6470', '#a7282f', '#c9b18a', '#2b2f38'], skin = ['#e8b797', '#c98d68', '#8d5a3c', '#f0c9ac'];
    this.crowd = [[body, .36, cols], [head, .8, skin]].map(([ge, dy, pal]) => { const m = new THREE.InstancedMesh(ge, new THREE.MeshLambertMaterial(), pos.length); const M = new THREE.Matrix4(), C = new THREE.Color(); pos.forEach((q, i) => { m.setMatrixAt(i, M.makeTranslation(q[0], q[1] + dy, q[2])); m.setColorAt(i, C.set(pal[Math.floor(Math.random() * pal.length)]).multiplyScalar(.75)); }); g.add(m); return m; });
    this.crowdUniform = { value: new THREE.Vector2() };
    for (const m of this.crowd) m.material.onBeforeCompile = s => { s.uniforms.uC = this.crowdUniform; s.vertexShader = 'uniform vec2 uC;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3][0]*3.7+instanceMatrix[3][2]*5.3;transformed.y+=(.015+.2*uC.y)*abs(sin(uC.x*(2.+5.*uC.y)+ph));\n#endif'); };
    // toit, poutres et rampes de lumière
    const roof = new THREE.Mesh(new THREE.BoxGeometry(56, .4, 92), new THREE.MeshBasicMaterial({ color: '#25313d', side: THREE.BackSide })); roof.scale.y = 34; roof.position.y = 6.5; g.add(roof);
    const beam = new THREE.InstancedMesh(new THREE.BoxGeometry(54, .35, .3), new THREE.MeshLambertMaterial({ color: '#6d7f8e' }), 11), lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, .12, .7), new THREE.MeshBasicMaterial({ color: '#fffaf0' }), 44), M = new THREE.Matrix4(); let k = 0;
    for (let i = 0; i < 11; i++) { beam.setMatrixAt(i, M.makeTranslation(0, 12.2, -35 + i * 7)); for (const x of [-11, -4.6, 4.6, 11]) lights.setMatrixAt(k++, M.makeTranslation(x, 11.6, -35 + i * 7)); }
    g.add(beam, lights);
    const bt = [[RED, '#fff', 'CHAMPIONS 1998'], ['#12233f', '#fff', 'COUPE DU NORD'], ['#fff', RED, 'CARCAJOUS 9']];
    for (let i = 0; i < 6; i++) { const [c, x] = canvas(128, 256), d = bt[i % 3]; x.fillStyle = d[0]; x.fillRect(0, 0, 128, 256); x.fillStyle = d[1]; x.textAlign = 'center'; x.font = '800 30px "Barlow Condensed", Impact, sans-serif'; d[2].split(' ').forEach((w, j) => x.fillText(w, 64, 110 + j * 42, 116)); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.DoubleSide })); m.position.set((i % 2 ? 1 : -1) * 8, 9.9, -18 + Math.floor(i / 2) * 18); g.add(m); }
  }

  board(std) {
    const [c, g] = canvas(1024, 512); this.bc = c; this.bg = g; this.bt = tex(c, 4); this.jumbo = new THREE.Group(); this.jumbo.position.set(0, 8.3, 0); this.group.add(this.jumbo);
    const box = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3, 5.4), std({ color: '#141a21', roughness: .6 })); this.jumbo.add(box);
    const m = new THREE.MeshBasicMaterial({ map: this.bt });
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), m); p.rotation.y = i * Math.PI / 2; p.position.set(Math.sin(i * Math.PI / 2) * 2.72, 0, Math.cos(i * Math.PI / 2) * 2.72); this.jumbo.add(p); }
    // deux écrans de bout de patinoire, face au joueur
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), m); p.position.set(0, 7.6, s * 38); if (s > 0) p.rotation.y = Math.PI; this.group.add(p); }
  }
  score(home, away, clock, period, line) {
    const key = [home, away, clock, period, line].join('|'); if (key === this.key) return; this.key = key;
    const g = this.bg; g.fillStyle = '#080c12'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = RED; g.fillRect(0, 0, 340, 380); g.fillStyle = '#1b3a6b'; g.fillRect(684, 0, 340, 380);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; const f = (s, w = 800) => g.font = `${w} ${s}px "Barlow Condensed", Impact, sans-serif`;
    f(54); g.fillText('CARCAJOUS', 170, 52, 320); g.fillText('HARFANGS', 854, 52, 320); f(260); g.fillText(home, 170, 228); g.fillText(away, 854, 228);
    f(128); g.fillText(clock, 512, 150, 330); f(58, 600); g.fillStyle = '#ffd21f'; g.fillText(period, 512, 268, 320);
    g.fillStyle = '#fff'; f(62, 600); g.fillText(line || '', 512, 448, 980); this.bt.needsUpdate = true;
  }
  update(t, excite, lamp) {
    this.crowdUniform.value.set(t, excite);
    this.goals.forEach((g, i) => g.lamp.color.set((lamp === (i ? -1 : 1)) && Math.sin(t * 14) > -.3 ? '#ff1c36' : '#4a0b12'));
  }
}
