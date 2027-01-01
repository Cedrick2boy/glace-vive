// Fusion minimale de géométries (position, normale, uv, couleur), pour éviter une dépendance de plus.
import * as THREE from 'three';
export function mergeGeometries(list) {
  const p = [], n = [], u = [], c = [], idx = [], tinted = list.some(g => g.attributes.color), add = (a, b) => { for (let i = 0; i < b.length; i++) a.push(b[i]); };
  for (const g of list) { const o = p.length / 3, k = g.attributes.position.count; if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < k; i++) idx.push(i + o); add(p, g.attributes.position.array); add(n, g.attributes.normal.array); add(u, g.attributes.uv.array); if (tinted) add(c, g.attributes.color?.array || new Float32Array(k * 3).fill(1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); if (tinted) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g;
}
