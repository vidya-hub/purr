import fs from 'node:fs';
export function load() {
  const e = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(new URL('../dist/cat.wasm', import.meta.url))), {}).exports; e.__wasm_call_ctors?.();
  const al = (n) => { const p = e.blood_alloc(n * 4, 16) >>> 0; if (!p) throw Error('memory'); return p; }, f = (p, n) => new Float32Array(e.memory.buffer, p, n), u = (p, n) => new Uint32Array(e.memory.buffer, p, n);
  const sn = e.g_cat_size() >>> 0, s = al(sn); f(s, sn).fill(NaN); const solids = e.g_cat_shape(s, sn) >>> 0, out = al(4);
  const mesh = (part, h, x, y, z, nx, ny, nz) => { const N = nx * ny * nz, g = al(N), id = al(N), VN = 200000 * 20, IN = 1200000, v = al(VN), ix = al(IN); const n = e.g_mesh(s, sn, solids, part, h, x, y, z, nx, ny, nz, g, N, id, N, v, VN, ix, IN, out, 1) >>> 0; return { n, vn: u(out, 1)[0], v, ix, VN, IN }; };
  return { e, al, f, u, s, sn, solids, mesh };
}
let bad = 0;
export const ok = (name, good, note = '') => { console.log(good ? 'ok  ' : 'FAIL', name, note); if (!good) bad++; };
export const done = () => process.exit(bad ? 1 : 0);
