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
