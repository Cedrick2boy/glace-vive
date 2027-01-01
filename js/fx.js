// Effets vivants : neige des patins, traces sur la glace, marques de rondelle, confettis et faisceaux. Tout est calculé par la carte graphique ; on n'écrit qu'à la naissance.
import * as THREE from 'three';
import { RINK, rinkSDF } from './physics.js';
import { U, paint, patch } from './gfx.js';

const N = 2400, rnd = (a, b) => a + Math.random() * (b - a), CONF = ['#e01838', '#ffffff', '#1f4fa8', '#ffd24a'].map(c => new THREE.Color(c)), SNOW = new THREE.Color(1.5, 1.6, 1.7), MIST = new THREE.Color(1.25, 1.35, 1.45);
const n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();

export class Fx {
  constructor(renderer, scene, rink) {
    this.r = renderer; this.rink = rink; this.level = 3; this.t = 0; this.st = []; this.group = new THREE.Group(); scene.add(this.group);
    // particules
    const g = this.pg = new THREE.BufferGeometry(); this.at = ['aP', 'aV', 'aC'].map(k => { const a = new THREE.BufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); for (let i = 0; i < N; i++) this.at[0].setXYZW(i, 0, -9, 0, -99); this.head = 0; this.from = -1; this.count = 0;
    this.pu = { uT: { value: 0 }, uH: { value: 800 }, uDim: U.uDim };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.pu, transparent: true, depthWrite: false, vertexShader: `attribute vec4 aP, aV, aC; uniform float uT, uH; varying vec4 vC; varying float vK, vR;
      void main() { float a = uT - aP.w, life = abs(aV.w), f = a / life; vK = step(aV.w, 0.); if (a < 0. || f >= 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
        vec3 p = aP.xyz; if (vK < .5) { p += aV.xyz * (1. - exp(-2.6 * a)) / 2.6; p.y -= 2.9 * a * a; } else { float b = min(a, aP.y / 1.15); p += vec3(aV.x * b + .22 * sin(b * 2.3 + aP.x * 9.), -1.15 * b, aV.z * b + .22 * cos(b * 1.9 + aP.z * 9.)); } p.y = max(p.y, .012); vR = a * 5. + aP.x * 20.;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float px = aC.w * (1. + (1. - vK) * f * 1.6) * projectionMatrix[1][1] * uH * .5 / max(.05, -mv.z); gl_PointSize = clamp(px, 1.5, 128.); vC = vec4(aC.rgb, (1. - f * f) * (vK > .5 ? 1. : aC.w > .07 ? .1 : .85) * min(1., px) * smoothstep(.15, .5, -mv.z)); }`,
      fragmentShader: `uniform float uDim; varying vec4 vC; varying float vK, vR; void main() { vec2 c = gl_PointCoord - .5; float a; float l = 1.; if (vK > .5) { float w = abs(cos(vR)); a = step(abs(c.x), .46) * step(abs(c.y), .06 + .32 * w); l = .55 + .5 * w; } else a = smoothstep(.5, .08, length(c)); if (a * vC.a < .01) discard; gl_FragColor = vec4(vC.rgb * l * (.45 + .6 * uDim), a * vC.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); this.points.frustumCulled = false; this.points.renderOrder = 7; this.group.add(this.points);
    // traces : dessinées par lots dans une texture qui couvre toute la patinoire
    this.seg = 0; this.cap = 480; const tg = this.tg = new THREE.BufferGeometry(), idx = []; this.tp = new THREE.BufferAttribute(new Float32Array(this.cap * 12), 3); this.tp.setUsage(THREE.DynamicDrawUsage); tg.setAttribute('position', this.tp); for (let i = 0; i < this.cap; i++) { const k = i * 4; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } tg.setIndex(idx);
    const tm = new THREE.Mesh(tg, new THREE.ShaderMaterial({ vertexShader: 'varying float vI; void main() { vI = position.z; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying float vI; void main() { gl_FragColor = vec4(vI, 0., 0., 1.); }', depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); tm.frustumCulled = false; this.ts = new THREE.Scene(); this.ts.add(tm); this.tc = new THREE.Camera(); this.wait = 0; this.target(1024);
    // marques de rondelle sur les bandes et la vitre
    const mark = paint(64, 64, (x, w) => { for (let i = 0; i < 26; i++) { const a = Math.random() * 7, l = 6 + Math.random() * 18; x.strokeStyle = `rgba(16,17,21,${.12 + Math.random() * .3})`; x.lineWidth = 2 + Math.random() * 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(32 - Math.cos(a) * 4, 32 - Math.sin(a) * 3); x.lineTo(32 + Math.cos(a) * l, 32 + Math.sin(a) * l * .6); x.stroke(); } }, { aniso: 4 });
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: mark, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide }), 48); this.marks.frustumCulled = false; this.marks.renderOrder = 6; this.mk = 0; this.clearMarks(); this.group.add(this.marks);
    // faisceaux des projecteurs de spectacle
    const cone = new THREE.CylinderGeometry(.16, 3.1, 1, 28, 1, true); cone.translate(0, -.5, 0); const cp = cone.attributes.position, cc = new Float32Array(cp.count * 3); for (let i = 0; i < cp.count; i++) cc.fill(cp.getY(i) > -.5 ? 1 : .06, i * 3, i * 3 + 3); cone.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    this.beams = ['#ff4058', '#5a92ff'].map(c => { const m = new THREE.Mesh(cone, patch(new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 'faisceau', { vp: 'varying float vB;', vs: { '#include <project_vertex>': 'vB = abs(dot(normalize(normalMatrix * vec3(normal.x, 0., normal.z)), normalize(mvPosition.xyz)));' }, fp: 'varying float vB;', fs: { '#include <color_fragment>': 'diffuseColor.rgb *= vB * vB * vB;' } })); m.userData.c = new THREE.Color(c); m.visible = false; m.renderOrder = 4; m.frustumCulled = false; this.group.add(m); return m; });
  }
  target(w) { if (this.rt?.width === w) return; this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, w * 2, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter }); U.uTrail.value = this.rt.texture; this.wipe = true; }
  quality(level) { this.level = level; this.target(level > 3 ? 2048 : 1024); U.uUltra.value = level > 3 ? 1 : 0; U.uTr.value = level > 1 ? 1 : 0; }
  clearMarks() { M.makeScale(0, 0, 0); for (let i = 0; i < 48; i++) this.marks.setMatrixAt(i, M); this.marks.instanceMatrix.needsUpdate = true; }
  /** La surfaceuse passe : glace et bandes propres. */
  resurface() { this.wipe = true; this.seg = 0; this.clearMarks(); this.st.length = 0; }
  emit(x, y, z, vx, vy, vz, life, size, c = SNOW, late = 0) { const i = this.head, [P, V, C] = this.at; P.setXYZW(i, x, y, z, this.t + late); V.setXYZW(i, vx, vy, vz, life); C.setXYZW(i, c.r, c.g, c.b, size); this.head = (i + 1) % N; this.count++; }
  spray(x, y, z, vx, vz, k, r = .6, h = 1.6) { const m = this.level > 3 ? 1 : this.level > 1 ? .55 : .25, c = Math.floor(k * m + Math.random()); for (let i = 0; i < c; i++) { const e = Math.random(); this.emit(x + rnd(-.08, .08), y, z + rnd(-.08, .08), vx * rnd(.35, 1.15) + rnd(-r, r), rnd(.25, 1) * h * (.5 + e), vz * rnd(.35, 1.15) + rnd(-r, r), rnd(.3, .8), rnd(.008, .026) * (e > .85 ? 2.2 : 1)); } if (this.level > 1) for (let i = 0; i < c * .22; i++) this.emit(x, y + .03, z, vx * rnd(.3, .9) + rnd(-r, r) * .6, rnd(.1, .6) * h, vz * rnd(.3, .9) + rnd(-r, r) * .6, rnd(.35, .75), rnd(.1, .2), MIST); }
  /** Événements sonores du jeu, réutilisés pour l'image. */
  event(name, p, k = 1) {
    if (!p) return; if (name === 'net') this.rink.netHit(p, k);
    else if (name === 'stick' && k > 7 && p.y < .07) this.spray(p.x, .02, p.z, 0, 0, Math.min(26, k * 1.6), 1.3, 1);
    else if ((name === 'board' || name === 'glass') && k > 3) {
      const d = rinkSDF(p.x, p.z, n), glass = p.y > 1.07, o = -d + (glass ? .044 : -.006); q.setFromUnitVectors(v.set(0, 0, 1), s.copy(n).negate()); if (Math.abs(n.z) > .999) q.setFromAxisAngle(up, n.z > 0 ? Math.PI : 0); const w = Math.min(.24, .07 + k * .006); M.compose(v.set(p.x + n.x * o, Math.max(.06, p.y), p.z + n.z * o), q, s.set(w, w, 1)); this.marks.setMatrixAt(this.mk++ % 48, M); this.marks.instanceMatrix.needsUpdate = true; if (p.y < .1) this.spray(p.x, .03, p.z, -n.x * 2, -n.z * 2, Math.min(18, k), .9, 1);
    }
  }
  line(x0, z0, x1, z1, w, i) { if (this.seg >= this.cap) return; const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, a = -dz / l * w / 2, b = dx / l * w / 2, P = this.tp, k = this.seg++ * 4, X = RINK.hw, Zz = RINK.hl; P.setXYZ(k, (x0 + a) / X, (z0 + b) / Zz, i); P.setXYZ(k + 1, (x0 - a) / X, (z0 - b) / Zz, i); P.setXYZ(k + 2, (x1 + a) / X, (z1 + b) / Zz, i); P.setXYZ(k + 3, (x1 - a) / X, (z1 - b) / Zz, i); }
  flush() {
    const r = this.r, old = r.getRenderTarget(), xr = r.xr.enabled, ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.xr.enabled = false; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt);
    if (this.wipe) { const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 1); r.clear(true, false, false); r.setClearColor(c, a); this.wipe = false; }
    if (this.seg) { this.tp.addUpdateRange(0, this.seg * 12); this.tp.needsUpdate = true; this.tg.setDrawRange(0, this.seg * 6); r.render(this.ts, this.tc); this.seg = 0; } r.setRenderTarget(old); r.xr.enabled = xr; r.autoClear = ac; r.shadowMap.autoUpdate = sh;
  }
  /** o : { lamp, excite, eye, h } ; h : hauteur de l'image en pixels */
  update(t, dt, players, o) {
    this.t = this.pu.uT.value = t; this.pu.uH.value = o.h; const on = this.level > 1;
    if (dt > 0) players.forEach((p, i) => {
      const a = this.st[i] ??= { p: null, vx: 0, vz: 0, d: 0, f: [[0, 0], [0, 0]], last: [0, 0] }, sp = Math.hypot(p.vel.x, p.vel.z), fresh = a.p !== p || Math.hypot(p.pos.x - a.x, p.pos.z - a.z) > 1; const s0 = Math.hypot(a.vx, a.vz), dec = (s0 - sp) / dt, cross = Math.abs(a.vx * p.vel.z - a.vz * p.vel.x) / (s0 || 1) / dt; a.p = p; a.x = p.pos.x; a.z = p.pos.z; a.vx = p.vel.x; a.vz = p.vel.z;
      const hard = !fresh && s0 > 1.6 && dec < 40 ? Math.max(dec > 4.5 ? dec / 7 : 0, cross > 6.2 && sp > 3.5 ? cross / 12 : 0) : 0; a.d += (Math.min(2.4, hard) - a.d) * Math.min(1, dt * 20); const skid = a.d > .25;
      for (let j = 0; j < 2; j++) {
        const A = p.caps[j].A, L = a.f[j]; if (fresh) { L[0] = A.x; L[1] = A.z; continue; } const ux = s0 ? p.vel.x / (sp || 1) : 0, uz = s0 ? p.vel.z / (sp || 1) : 0;
        if (skid) this.spray(A.x + ux * .12, .02, A.z + uz * .12, ux * (1 + sp * .55), uz * (1 + sp * .55), a.d * 420 * dt * Math.min(1, s0 / 4), .7, .7 + Math.min(1.5, s0 * .28));
        const dx = A.x - L[0], dz = A.z - L[1], l = Math.hypot(dx, dz); if (A.y > .085 && !p.goalie) { if (a.last[j] < .085 && sp > 3) this.spray(A.x, .02, A.z, -ux * 1.2, -uz * 1.2, 5, .5, .6); L[0] = A.x; L[1] = A.z; } else if (l > (skid ? .05 : .22)) { if (on) this.line(L[0], L[1], A.x, A.z, skid && !p.goalie ? .16 : .024, skid ? rnd(.25, .5) : rnd(.35, .75)); L[0] = A.x; L[1] = A.z; } a.last[j] = A.y;
      }
    });
    // but : confettis, puis faisceaux
    if (o.lamp === -1 && this.lamp !== -1 && o.excite > .9 && on) { const c = this.level > 3 ? 900 : 380; for (let i = 0; i < c; i++) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 11; this.emit(o.eye.x + Math.cos(a) * r, rnd(5, 10.5), o.eye.z + Math.sin(a) * r, rnd(-.3, .3), 0, rnd(-.3, .3), -rnd(8, 13), rnd(.045, .08), CONF[i % 4], rnd(0, 1.2)); } } this.lamp = o.lamp;
    this.beams.forEach((b, i) => { const S = U.uSpot.value[i]; b.visible = S.w > .01 && this.level > 2; if (!b.visible) return; b.position.set(i ? 7 : -7, 11.3, S.y * .5); v.set(S.x, 0, S.y).sub(b.position); const l = v.length(); b.quaternion.setFromUnitVectors(s.set(0, -1, 0), v.divideScalar(l)); b.scale.set(1, l, 1); b.material.color.copy(b.userData.c).multiplyScalar(.16 * S.w); });
    if (this.count) { const c = Math.min(N, this.count), a = (this.head - c + N) % N; for (const k of this.at) { if (a + c <= N) k.addUpdateRange(a * 4, c * 4); else { k.addUpdateRange(a * 4, (N - a) * 4); k.addUpdateRange(0, (a + c - N) * 4); } k.needsUpdate = true; } this.count = 0; }
    if (this.wipe || ((this.wait -= dt) <= 0 && this.seg) || this.seg > this.cap * .8) { this.wait = .18; this.flush(); }
  }
}
