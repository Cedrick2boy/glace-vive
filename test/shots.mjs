// Essai à l'écran : captures et simulation accélérée. node test/shots.mjs <dossier>
import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
const out = process.argv[2] || '.', b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1280, height: 760 } });
p.on('pageerror', e => console.log('ERREUR', e.message, e.stack?.split('\n')[1])); p.on('console', m => m.type() === 'error' && console.log('console', m.text()));
await p.goto('http://localhost:8080/'); await p.waitForSelector('body.ready', { timeout: 60000 }); await p.waitForTimeout(4000); await p.screenshot({ path: out + '/home.png' });
for (const role of (process.argv[3] || 'att,def,gar').split(',')) for (const mode of ['match', 'drill']) { await p.evaluate(([r, m]) => { const g = window.__gv; Object.assign(g.opt, { role: r, mode: m, size: 5 }); g.choose('go'); }, [role, mode]); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}/${role}-${mode}.png` }); }
console.log(await p.evaluate(() => { const i = __gv.renderer.info.render; return JSON.stringify({ appels: i.calls, tris: i.triangles }); })); await b.close();
