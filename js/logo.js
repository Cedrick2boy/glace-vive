// Écusson des Carcajous : parodie. Le grand C est un carcajou glouton, le H essaie de se sauver.
const RED = '#b80f2a', BLUE = '#17336b', WHITE = '#f7f7f4';
/** Dessine l'écusson centré en 0,0 dans un cercle de rayon 1 (le contexte est déjà mis à l'échelle). */
export function drawLogo(g) {
  g.save(); g.lineJoin = g.lineCap = 'round';
  const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }, poly = (p, c, o) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); if (o) { g.strokeStyle = o; g.lineWidth = .045; g.stroke(); } g.fill(); };
  // oreilles et queue
  for (const [r, c] of [[.25, BLUE], [.2, WHITE], [.16, RED], [.08, '#e8909c']]) { circ(-.52, -.66, r, c); circ(.02, -.8, r, c); }
  for (const [w, c] of [[.3, BLUE], [.22, WHITE], [.15, RED]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-.68, .42); g.quadraticCurveTo(-1, .5, -.86, .84); g.stroke(); }
  // le C, gueule grande ouverte
  const C = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.ellipse(0, 0, .68, .62, 0, .62 - (w - .4) * .5, Math.PI * 2 - .62 + (w - .4) * .5); g.stroke(); };
  C(.56, BLUE); C(.48, WHITE); C(.4, RED);
  // dents
  for (const [x, y, s] of [[.44, -.2, 1], [.58, -.27, 1], [.72, -.34, 1], [.44, .2, -1], [.58, .27, -1], [.72, .34, -1]]) poly([[x - .065, y - .05 * s], [x + .065, y - .09 * s], [x + .01, y + .13 * s]], WHITE, BLUE);
  // museau, oeil gourmand, sourcil
  circ(.72, -.56, .1, '#16181d'); circ(.69, -.59, .03, '#ffffff'); circ(.28, -.6, .15, BLUE); circ(.28, -.6, .125, WHITE); circ(.33, -.57, .06, '#16181d');
  g.strokeStyle = '#16181d'; g.lineWidth = .06; g.lineCap = 'round'; g.beginPath(); g.moveTo(.1, -.78); g.lineTo(.42, -.7); g.stroke();
  // masque clair du carcajou
  g.strokeStyle = '#f0c9a4'; g.lineWidth = .1; g.beginPath(); g.ellipse(0, 0, .68, .62, 0, 2.5, 3.9); g.stroke();
  // le H qui court
  const H = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-.2, -.2); g.lineTo(-.16, .18); g.moveTo(.16, -.2); g.lineTo(.2, .18); g.moveTo(-.18, 0); g.lineTo(.18, 0); g.stroke(); }; H(.2, WHITE); H(.13, BLUE);
  g.strokeStyle = BLUE; g.lineWidth = .045; g.beginPath(); g.moveTo(-.16, .2); g.lineTo(-.26, .31); g.lineTo(-.18, .35); g.moveTo(.2, .2); g.lineTo(.27, .28); g.lineTo(.36, .26); g.stroke();
  for (const x of [-.2, .16]) { circ(x, -.23, .085, BLUE); circ(x, -.23, .068, WHITE); circ(x + .025, -.23, .028, '#16181d'); }
  g.fillStyle = '#7cc6ee'; for (const [x, y] of [[-.02, -.3], [.3, -.14]]) { g.beginPath(); g.ellipse(x, y, .025, .045, .4, 0, 7); g.fill(); }
  g.restore();
}

/** Écusson des Bruyants : parodie. Une roue dont les rayons sont des bananes, et un gros B qui est un ours la bouche pleine. */
export function drawBear(g) {
  const K = '#121315', Y = '#f5b51b', W = '#f7f5ec', BR = '#8a5426', BL = '#d9a566'; g.save(); g.lineJoin = g.lineCap = 'round';
  const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }, el = (x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
  const nana = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); for (const [o, c] of [[.05, K], [0, '#ffd83a']]) { g.fillStyle = g.strokeStyle = c; g.lineWidth = o * 2 + .001; g.beginPath(); g.moveTo(-.3, -.1); g.quadraticCurveTo(0, .2, .3, -.1); g.quadraticCurveTo(0, .02, -.3, -.1); g.fill(); if (o) g.stroke(); } g.fillStyle = '#5c4210'; g.fillRect(.27, -.15, .06, .07); g.restore(); };
  circ(0, 0, .98, W); circ(0, 0, .93, K); circ(0, 0, .86, Y); circ(0, 0, .73, K);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .39; nana(Math.cos(a) * .62, Math.sin(a) * .62, a + .1, .62); }
  // le B : deux ventres, oreilles sur le dessus
  for (const [o, c] of [[.1, K], [.055, W], [0, BR]]) { circ(-.3, -.56, .13 + o, c); circ(.14, -.6, .13 + o, c); g.fillStyle = g.strokeStyle = c; g.lineWidth = o * 2 + .001; g.beginPath(); g.moveTo(-.42, -.5); g.lineTo(.06, -.5); g.bezierCurveTo(.5, -.5, .5, .02, .18, .04); g.bezierCurveTo(.64, .08, .6, .62, .1, .62); g.lineTo(-.42, .62); g.closePath(); g.fill(); if (o) g.stroke(); }
  circ(-.3, -.57, .065, BL); circ(.14, -.61, .065, BL); el(.08, .34, .24, .17, Y); el(.08, .34, .17, .11, BR);
  // museau, yeux, sourcils, joues pleines
  el(.1, -.17, .24, .15, BL); el(.14, -.27, .08, .055, K); g.strokeStyle = K; g.lineWidth = .035; g.beginPath(); g.arc(.1, -.18, .12, .3, 2.7); g.stroke();
  for (const x of [-.14, .2]) { circ(x, -.36, .075, W); circ(x + .025, -.35, .038, K); } g.lineWidth = .05; g.beginPath(); g.moveTo(-.24, -.47); g.lineTo(-.06, -.42); g.moveTo(.13, -.42); g.lineTo(.3, -.48); g.stroke();
  nana(.33, -.06, -.5, .75); circ(.2, .03, .085, K); circ(.2, .03, .06, BR); g.restore();
}
