// Sons entièrement synthétisés et spatialisés.
export class Sound {
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.out = c.createDynamicsCompressor(); this.out.connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // réverbération d'aréna
    const ir = c.createBuffer(2, c.sampleRate * 1.8, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .22; this.rev.connect(rg).connect(this.out);
    this.crowd = this.loop(420, .5, .05); this.crowd2 = this.loop(1100, .8, .015); this.skate = this.loop(3200, .9, 0);
  }
  loop(freq, q, vol) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.connect(f).connect(g).connect(this.out); s.start(0, Math.random() * 2); return g; }
  listener(p, f) { const l = this.ctx?.listener; if (!l) return; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  at(pos) { const c = this.ctx; if (!pos) return this.out; const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = .7; if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z); p.connect(this.out); p.connect(this.rev); return p; }
  burst(pos, freq, q, dur, vol, type = 'bandpass') { const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(this.at(pos)); s.start(t, Math.random() * 2, dur + .05); }
  tone(pos, freqs, dur, vol, type = 'sine', attack = .001) { const c = this.ctx, t = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + Math.max(attack, type === 'sine' ? attack : dur * .7)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); g.connect(this.at(pos)); for (const f of freqs) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + dur + .05); } }
  /** Son qui glisse d'une hauteur à l'autre ; lp : filtre nasillard (Hz), late : retard (s). */
  glide(pos, a, b, dur, vol, type = 'sine', lp = 0, late = 0) { const c = this.ctx, t = c.currentTime + late, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + dur); let e = o; if (lp) { e = c.createBiquadFilter(); e.type = 'bandpass'; e.frequency.value = lp; e.Q.value = 2.5; o.connect(e); } e.connect(g).connect(this.at(pos)); o.start(t); o.stop(t + dur + .03); }
  play(name, pos, k = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime; this.last ??= {}; if (now - (this.last[name] ?? -1) < .05) return; this.last[name] = now;
    const v = Math.min(1, k / 14);
    switch (name) {
      case 'stick': this.burst(pos, 1500, 1.2, .05, .3 + v * 1.6); this.tone(pos, [310, 655], .07, .12 + v * .7, 'triangle'); break;
      case 'tap': this.burst(pos, 900, 2, .05, .5); this.tone(pos, [240, 520], .06, .3, 'triangle'); break;
      case 'board': this.burst(pos, 160, .8, .28, .5 + v * 3, 'lowpass'); this.burst(pos, 900, 1, .08, v * 1.2); break;
      case 'glass': this.burst(pos, 420, 2, .3, .5 + v * 2); this.tone(pos, [190, 283], .25, v, 'triangle'); break;
      case 'post': this.tone(pos, [1180, 2390, 3730], 1.1, .25 + v * .7); break;
      case 'pad': this.burst(pos, 240, .8, .13, .6 + v * 2.4, 'lowpass'); break;
      case 'glove': this.burst(pos, 700, .7, .09, 1.6); this.burst(pos, 160, .7, .12, 1.6, 'lowpass'); break;
      case 'hit': this.burst(pos, 130, .7, .3, 2.6, 'lowpass'); break;
      case 'ice': this.burst(pos, 1100, 1, .05, .15 + v); break;
      case 'net': this.burst(pos, 2600, .7, .15, .3); break;
      case 'whistle': this.tone(pos, [2820, 2875, 2950], .55, .13, 'square', .01); break;
      case 'horn': this.tone(null, [138, 174, 207, 276], 2.4, .13, 'sawtooth', .05); break;
      case 'quack': this.glide(pos, 520, 330, .16, .3, 'sawtooth', 1100); this.glide(pos, 560, 300, .2, .22, 'sawtooth', 1300, .2); break;
      case 'munch': this.burst(pos, 700, 1.4, .07, .9); this.burst(pos, 1500, 1.2, .05, .5); break;
      case 'slip': this.glide(pos, 420, 1900, .5, .18, 'sine'); this.glide(pos, 1900, 260, .45, .16, 'sine', 0, .5); break;
      case 'boing': this.glide(pos, 150, 420, .28, .25 * k, 'triangle'); break;
      case 'hic': this.glide(pos, 380, 900, .09, .3, 'triangle'); break;
      case 'note': this.tone(null, [k, k * 2.003], .17, .035, 'square', .005); if (this.last.pulse = !this.last.pulse) this.burst(null, 90, .8, .12, .5, 'lowpass'); break;
      case 'stop': { const d = .2 + k * .06; this.burst(pos, 2400, .6, d, .5 + k * .16); this.burst(pos, 5200, .7, d * 1.3, .25 + k * .08); break; }
      case 'stride': this.burst(pos, 3000 + Math.random() * 900, .8, .2, .1 + k * .05); break;
    }
  }
  mood(excite, speed, dt) { if (!this.ctx) return; const a = 1 - Math.exp(-dt * 4), s = (g, v) => g.gain.value += (v - g.gain.value) * a; s(this.crowd, .035 + excite * .3); s(this.crowd2, .01 + excite * .16); s(this.skate, Math.min(.03, speed * .0035)); }
}
