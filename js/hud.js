// Affichage dans le casque : menu au regard, messages, repères au sol, vignette.
import * as THREE from 'three';
const F = (s, w = 700) => `${w} ${s}px "Barlow Condensed", Impact, sans-serif`;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [c, c.getContext('2d'), t]; };

export class Hud {
  constructor(scene, camera) {
    this.camera = camera;
    [this.mc, this.mg, this.mt] = mk(1024, 1024);
    this.menu = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: this.mt, transparent: true, depthTest: false })); this.menu.renderOrder = 20; this.menu.visible = false; scene.add(this.menu);
    const fs = new THREE.Shape([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(p => new THREE.Vector2(...p))); fs.holes.push(new THREE.Path([[-.485, -.43], [-.485, .43], [.485, .43], [.485, -.43]].map(p => new THREE.Vector2(...p)))); this.frame = new THREE.Mesh(new THREE.ShapeGeometry(fs), new THREE.MeshBasicMaterial({ color: '#ff9d00', depthTest: false, transparent: true })); this.frame.renderOrder = 21; this.frame.visible = false; this.menu.add(this.frame);
    this.dotM = new THREE.Mesh(new THREE.RingGeometry(.012, .02, 24), new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false, transparent: true })); this.dotM.renderOrder = 22; this.dotM.visible = false; scene.add(this.dotM);
    [this.tc, this.tg, this.tt] = mk(1024, 320);
    this.toast = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .8125), new THREE.MeshBasicMaterial({ map: this.tt, transparent: true, depthTest: false })); this.toast.renderOrder = 19; this.toast.visible = false; scene.add(this.toast); this.tl = 0;
    const flat = (g, o) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })); g.rotateX(-Math.PI / 2); m.position.y = .012; m.renderOrder = 2; m.visible = false; scene.add(m); return m; };
    this.ring = flat(new THREE.RingGeometry(.1, .115, 40), { color: '#0a4da2', opacity: .8 }); this.dot = flat(new THREE.CircleGeometry(.035, 20), { color: '#c4122f', opacity: .9 });
    const s = new THREE.Shape([[0, .16], [.1, -.08], [0, -.02], [-.1, -.08]].map(p => new THREE.Vector2(...p))); this.arrow = flat(new THREE.ShapeGeometry(s), { color: '#12233f', opacity: .85 });
    const vg = new THREE.RingGeometry(.34, 1.6, 40, 5), col = [], p = vg.attributes.position; for (let i = 0; i < p.count; i++) col.push(0, 0, 0, Math.min(1, Math.max(0, (Math.hypot(p.getX(i), p.getY(i)) - .34) / .45))); vg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    this.vig = new THREE.Mesh(vg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, opacity: 0 })); this.vig.position.z = -.45; this.vig.renderOrder = 30; this.vig.visible = false; camera.add(this.vig); this.ray = new THREE.Raycaster();
  }
  msg(a, b, d = 2) { this.tl = d; const g = this.tg; g.clearRect(0, 0, 1024, 320); g.fillStyle = 'rgba(8,14,24,.82)'; g.beginPath(); g.roundRect(20, 20, 984, b ? 280 : 190, 26); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = F(118, 800); g.fillText(a, 512, 118, 930); if (b) { g.font = F(58, 600); g.fillStyle = '#bfe3f4'; g.fillText(b, 512, 232, 930); } this.tt.needsUpdate = true; this.place = true; }
  /** rows : [{label, opts:[{id,text,on}]}], big : [{id,text,primary}] */
  setMenu(title, sub, rows, big) {
    const key = JSON.stringify([title, sub, rows, big]); if (key === this.mk) return; this.mk = key; this.hot = []; const g = this.mg; g.clearRect(0, 0, 1024, 1024); g.fillStyle = 'rgba(244,249,252,.97)'; g.beginPath(); g.roundRect(0, 0, 1024, 1024, 34); g.fill(); g.fillStyle = '#c4122f'; g.beginPath(); g.roundRect(0, 0, 1024, 150, [34, 34, 0, 0]); g.fill();
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = F(88, 800); g.fillText(title, 44, 80, 560); g.textAlign = 'right'; g.font = F(40, 600); g.fillText(sub || '', 980, 82, 400);
    let y = 172; const btn = (id, t, x, y, w, h, on, prim) => { g.fillStyle = prim ? '#c4122f' : on ? '#12233f' : '#d9e7ef'; g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill(); g.fillStyle = prim || on ? '#fff' : '#12233f'; g.textAlign = 'center'; g.font = F(prim ? 60 : 42, 700); g.fillText(t, x + w / 2, y + h / 2 + 2, w - 20); this.hot.push({ id, x, y, w, h }); };
    for (const r of rows) { g.textAlign = 'left'; g.font = F(40, 600); g.fillStyle = '#12233f'; g.fillText(r.label, 44, y + 40, 210); const w = (724 - (r.opts.length - 1) * 12) / r.opts.length; r.opts.forEach((o, i) => btn(o.id, o.text, 256 + i * (w + 12), y, w, 80, o.on)); y += 94; }
    const n = big.length, bw = (936 - (n - 1) * 14) / n; big.forEach((b, i) => btn(b.id, b.text, 44 + i * (bw + 14), 884, bw, 110, false, b.primary)); this.mt.needsUpdate = true;
  }
  openMenu(head, yaw) { this.menu.visible = true; this.menu.position.set(head.x - Math.sin(yaw) * 1.9, head.y - .05, head.z - Math.cos(yaw) * 1.9); this.menu.rotation.set(0, yaw, 0); this.dwell = 0; this.lock = .8; this.focus = null; this.hov = null; }
  closeMenu() { this.menu.visible = this.dotM.visible = false; }
  pick(o, d) {
    this.ray.set(o, d); const h = this.ray.intersectObject(this.menu)[0]; if (!h) return null;
    const x = h.uv.x * 1024, y = (1 - h.uv.y) * 1024; return { h, b: this.hot.find(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) };
  }
  outline(b) { this.frame.visible = !!b; if (b) { this.frame.position.set((b.x + b.w / 2) / 1024 * 1.7 - .85, .85 - (b.y + b.h / 2) / 1024 * 1.7, .004); this.frame.scale.set((b.w + 14) / 1024 * 1.7, (b.h + 14) / 1024 * 1.7, 1); } }
  /** Joystick : passe au bouton voisin dans la direction voulue. */
  move(dx, dy) {
    const c = this.hot.find(b => b.id === this.focus); if (!c) { this.focus = this.hot.at(-1)?.id; return; } let best = null, bs = 1e9; const mid = b => [b.x + b.w / 2, b.y + b.h / 2], [cx, cy] = mid(c);
    for (const b of this.hot) { const [x, y] = mid(b), f = (x - cx) * dx + (y - cy) * dy, l = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx); if (f < 8 || (dx && l > 30)) continue; const s = f * 3 + l; if (s < bs) { bs = s; best = b; } } if (best) this.focus = best.id;
  }
  /** rays : [{o,d,click}] pointeurs des manettes. ok : bouton A/X. eyes : regard actif (1,1 s). Renvoie l'id choisi. */
  choose(dt, o, d, rays, nav, ok, eyes) {
    if (!this.menu.visible) return null; this.menu.updateMatrixWorld(); this.lock = Math.max(0, this.lock - dt); let id = null, over = null, any = false;
    for (const r of rays) { const p = this.pick(r.o, r.d); r.len = p ? p.h.distance : 3; if (!p) { any ||= r.click; continue; } if (p.b && (!over || r.click)) over = p.b; if (r.click) id = p.b?.id || id; }
    if (nav) this.move(...nav); else if (over && over.id !== this.hov) this.focus = over.id; this.hov = over?.id;
    if (!id && this.focus && (ok || (any && !over))) id = this.focus;
    const g = eyes ? this.pick(o, d) : null; this.dotM.visible = !!g;
    if (g) { this.dotM.position.copy(g.h.point); this.dotM.quaternion.copy(this.menu.quaternion); if (g.b?.id !== this.cur) { this.cur = g.b?.id; this.dwell = 0; } if (g.b && !this.lock) { this.dwell += dt; if (this.dwell > 1.1) { id ||= g.b.id; this.dwell = -.6; } } this.dotM.scale.setScalar(1 + 1.6 * Math.max(0, this.dwell / 1.1)); } else this.dwell = 0;
    this.outline(this.hot.find(b => b.id === this.focus)); return this.lock ? null : id;
  }
  update(dt, head, yaw, xr) {
    if (this.tl > 0) { this.tl -= dt; if (this.place) { this.toast.visible = true; this.place = false; this.toast.position.set(head.x - Math.sin(yaw) * 4, head.y + .75, head.z - Math.cos(yaw) * 4); } else { const k = 1 - Math.exp(-dt * 3); this.toast.position.x += (head.x - Math.sin(yaw) * 4 - this.toast.position.x) * k; this.toast.position.z += (head.z - Math.cos(yaw) * 4 - this.toast.position.z) * k; } this.toast.rotation.y = Math.atan2(head.x - this.toast.position.x, head.z - this.toast.position.z); this.toast.material.opacity = Math.min(1, this.tl * 3); if (this.tl <= 0) this.toast.visible = false; }
    if (!xr) this.toast.visible = false;
  }
}
