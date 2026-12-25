// The body and coat: whole, even, and every hair rooted on the skin.
import { load, ok, done } from './lib.mjs';
const c = load(), { e, al, f, u } = c, m = c.mesh(1, 0.115, -7.4, 18.1, -1.2, 130, 142, 122), v = f(m.v, m.vn * 20).slice(), ix = u(m.ix, m.n).slice();
ok('the head has a mesh', m.n > 100000, `${m.n / 3} triangles`); ok('all numbers finite', v.every(Number.isFinite)); ok('triangles point at real corners', ix.every((i) => i < m.vn));
let flat = 0; for (let i = 0; i < m.vn; i++) if (Math.abs(Math.hypot(v[i * 20 + 3], v[i * 20 + 4], v[i * 20 + 5]) - 1) > 0.01) flat++; ok('normals have length one', flat === 0, `${flat} bad`);
let l = 0, r = 0; for (let i = 0; i < m.vn; i++) v[i * 20] > 0.2 ? l++ : v[i * 20] < -0.2 && r++; ok('left and right match', Math.abs(l - r) / l < 0.02, `${l} ${r}`);
const N = 20000, h = al(N * 16), got = e.g_hairs(m.v, m.vn * 20, m.ix, m.n, N, 9, h, N * 16) >>> 0, H = f(h, N * 16).slice(0, got * 16); ok('hairs grow', got > N * 0.9, `${got}`); ok('hair numbers finite', H.every(Number.isFinite));
const cell = new Map(), key = (x, y, z) => `${Math.round(x * 2)},${Math.round(y * 2)},${Math.round(z * 2)}`; for (let i = 0; i < m.vn; i++) { const o = i * 20, q = key(v[o], v[o + 1], v[o + 2]); (cell.get(q) ?? cell.set(q, []).get(q)).push(o); }
let off = 0; for (let i = 0; i < got; i += 7) { const [x, y, z] = H.subarray(i * 16); let d = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let g = -1; g < 2; g++) for (const o of cell.get(key(x + a / 2, y + b / 2, z + g / 2)) ?? []) d = Math.min(d, Math.hypot(v[o] - x, v[o + 1] - y, v[o + 2] - z)); if (d > 0.13) off++; } ok('roots sit on the skin', off === 0, `${off} loose`);
const R = al(1920 * 20), RI = al(11520), rn = e.g_rims(R, 1920 * 20, RI, 11520) >>> 0; ok('lid rims are whole', rn === 11520 && f(R, 1920 * 20).every(Number.isFinite)); done();
