// The host. Blood (cat.wasm) owns the cat's shape, fur, behaviour and shaders.
// This file uploads what Blood computes, issues the draw calls and passes input in.
const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), canvas = $('c');
const stop = (m) => { $('load').classList.remove('gone'); $('status').textContent = m; throw new Error(m); };
const paint = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
const reply = await fetch('cat.wasm'); if (!reply.ok) stop('Could not download the cat. Reload to try again.');
const code = await reply.arrayBuffer(), e = (await WebAssembly.instantiate(code, {})).instance.exports; e.__wasm_call_ctors?.();
const raw = (n) => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) stop('Not enough memory for the cat.'); return p; };
const f32 = (p, n) => new Float32Array(e.memory.buffer, p, n), u32 = (p, n) => new Uint32Array(e.memory.buffer, p, n), u8 = (p, n) => new Uint8Array(e.memory.buffer, p, n);

// Browsers refuse 3D for many reasons: ask twice, then say why and what to do.
async function graphics(keep) {
  const o = { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: keep }; let why = '';
  canvas.addEventListener('webglcontextcreationerror', (ev) => { why = ev.statusMessage || why; });
  let g = canvas.getContext('webgl2', { ...o, powerPreference: 'high-performance' });
  if (!g) { await new Promise((r) => setTimeout(r, 600)); g = canvas.getContext('webgl2', o); }
  if (!g) stop('This browser could not start 3D graphics.\n\n' + (/Android|iPhone|iPad|Mobile/.test(navigator.userAgent) ? 'Close other tabs and apps, reload, and check that the browser is up to date.' : 'In Chrome or Edge, open Settings, then System. Turn on graphics acceleration and relaunch the browser. If it is already on, quit the browser fully and open it again. If that does not help, update the graphics driver.') + (why ? '\n\nThe browser said: ' + why.slice(0, 700) : ''));
  return g;
}
const gl = await graphics(Q.has('keep'));
if (!gl.getExtension('EXT_color_buffer_float')) stop('This graphics chip cannot render high dynamic range colour.');
canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); $('load').classList.remove('gone'); $('status').textContent = 'The graphics context was lost. Reload to continue.'; });
const phone = matchMedia('(pointer: coarse)').matches, T2 = gl.TEXTURE_2D;

// ---- Programs
const text = raw(65536), P = [];
for (let id = 0; ; id++) {
  const g = gl.createProgram(), sh = []; let more = true;
  for (const half of [0, 1]) { const n = e.g_shader(id, half, text, 65536) >>> 0; if (!n) { more = false; break; } const s = gl.createShader(half ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, new TextDecoder().decode(u8(text, n))); gl.compileShader(s); gl.attachShader(g, s); sh.push(s); }
  if (!more) break; gl.linkProgram(g); P.push({ g, sh, u: {} });
}
await paint();
const UNIT = { uHair: 0, uShadow: 1, uGround: 2, uA: 3, uB: 4 };
P.forEach((p, id) => {
  if (!gl.getProgramParameter(p.g, gl.LINK_STATUS)) { console.error(id, p.sh.map((s) => gl.getShaderInfoLog(s)).join('\n'), gl.getProgramInfoLog(p.g)); stop(`Shader ${id} failed to compile.`); }
  gl.useProgram(p.g); const b = gl.getUniformBlockIndex(p.g, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p.g, b, 0);
  for (let i = 0, n = gl.getProgramParameter(p.g, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p.g, i), l = gl.getUniformLocation(p.g, a.name); if (!l) continue; p.u[a.name] = l; if (a.name in UNIT) gl.uniform1i(l, UNIT[a.name]); }
});

// ---- The cat: skin, hair roots, whiskers, eyes, floor shade
const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(T2, t); };
const tex = (fmt, w, h, f = gl.NEAREST) => { const t = gl.createTexture(); bind(9, t); gl.texStorage2D(T2, 1, fmt, w, h); for (const s of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T2, s, f); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T2, s, gl.CLAMP_TO_EDGE); return t; };
const buf = (target, data, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
const vao = (fn) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); fn(); gl.bindVertexArray(null); return v; };
const attr = (i, n, stride, at) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, at); };
const shapeN = e.g_cat_size() >>> 0, shape = raw(shapeN * 4), solids = e.g_cat_shape(shape, shapeN) >>> 0, small = raw(16);
const WANT = +Q.get('hairs') || (phone ? 120000 : 300000), ROWS = Math.ceil(WANT / 512) + 1, hairT = tex(gl.RGBA32F, 2048, ROWS), hairs = raw(ROWS * 2048 * 16); f32(hairs, ROWS * 8192).fill(0);
const born = performance.now(), meshes = []; let hairN = 0, patches = 0, mouth;
{
  // Two meshes: the body, and a finer head. Hairs are shared out by how much fur each needs.
  const boxes = [[0, 0.30, -8.4, -0.4, -17.2, 72, 92, 104], [1, phone ? 0.135 : 0.115, -7.4, 18.1, -1.2, phone ? 110 : 130, phone ? 122 : 142, phone ? 104 : 122]], made = [];
  boxes[0][5] = 72; boxes[0][5] = Math.ceil(21.4 / 0.30);
  for (const [part, h, x, y, z, nx, ny, nz] of boxes) {
    const N = nx * ny * nz, g = raw(N * 4), id = raw(N * 4), VN = 200000 * 20, IN = 1200000, v = raw(VN * 4), ix = raw(IN * 4);
    const n = e.g_mesh(shape, shapeN, solids, part, h, x, y, z, nx, ny, nz, g, N, id, N, v, VN, ix, IN, small, 1) >>> 0, vn = u32(small, 1)[0]; if (!n) stop('The cat did not fit.');
    e.blood_free(g, N * 4); e.blood_free(id, N * 4); made.push({ v, ix, n, vn, VN, IN }); await paint();
    meshes.push({ n, a: vao(() => { buf(gl.ARRAY_BUFFER, f32(v, vn * 20)); buf(gl.ELEMENT_ARRAY_BUFFER, u32(ix, n)); attr(0, 3, 80, 0); attr(1, 3, 80, 12); attr(2, 4, 80, 36); attr(3, 4, 80, 52); attr(4, 4, 80, 64); }) });
  }
  const small_ = (VN, IN, fn) => { const v = raw(VN * 80), ix = raw(IN * 4), n = fn(v, VN * 20, ix, IN) >>> 0, vn = u32(ix, n).reduce((m, i) => Math.max(m, i), 0) + 1; const a = vao(() => { buf(gl.ARRAY_BUFFER, f32(v, vn * 20)); buf(gl.ELEMENT_ARRAY_BUFFER, u32(ix, n)); attr(0, 3, 80, 0); attr(1, 3, 80, 12); attr(2, 4, 80, 36); attr(3, 4, 80, 52); attr(4, 4, 80, 64); }); e.blood_free(v, VN * 80); e.blood_free(ix, IN * 4); return { n, a }; };
  meshes.push(small_(1920, 11520, (v, a, ix, b) => e.g_rims(v, a, ix, b)), small_(1600, 9400, (v, a, ix, b) => e.g_lips(shape, shapeN, solids, v, a, ix, b))); mouth = [small_(6200, 36000, (v, a, ix, b) => e.g_mouth(v, a, ix, b)), small_(3400, 19600, (v, a, ix, b) => e.g_lining(shape, shapeN, solids, v, a, ix, b))];
  // One pool, shuffled together, so any first part of it is an even coat.
  const all = made.reduce((s, m) => s + m.vn, 0), v = raw(all * 80), n = made[0].n + made[1].n, ix = raw(n * 4); let a = 0, b = 0;
  for (const m of made) { f32(v, all * 20).set(f32(m.v, m.vn * 20), a * 20); const o = u32(ix, n), s = u32(m.ix, m.n); for (let i = 0; i < m.n; i++) o[b + i] = s[i] + a; a += m.vn; b += m.n; e.blood_free(m.v, m.VN * 4); e.blood_free(m.ix, m.IN * 4); }
  const loose = raw(ROWS * 2048 * 16); hairN = e.g_hairs(v, all * 20, ix, n, WANT, 9, loose, (ROWS - 1) * 8192) >>> 0; e.blood_free(v, all * 80); e.blood_free(ix, n * 4); hairN -= hairN % 64;
  const t = raw(hairN * 16); e.g_sort(loose, hairN * 16, hairN, t, hairN * 4, hairs + 4096, hairN * 16); e.blood_free(t, hairN * 16); e.blood_free(loose, ROWS * 2048 * 16);
  patches = raw(hairN / 64 * 48); e.g_patches(hairs + 4096, hairN * 16, hairN, patches, hairN / 64 * 12);
}
const whiskN = e.g_whiskers(shape, shapeN, solids, hairs, 1024) >>> 0; // the first 64 places
bind(0, hairT); gl.texSubImage2D(T2, 0, 0, 0, 2048, ROWS, gl.RGBA, gl.FLOAT, f32(hairs, ROWS * 8192)); e.blood_free(hairs, ROWS * 2048 * 16);
let eyeN = 0; const eye = vao(() => { const v = raw(8000 * 4), ix = raw(16000 * 4), n = e.g_eye(v, 8000, ix, 16000) >>> 0; eyeN = n; buf(gl.ARRAY_BUFFER, f32(v, 41 * 56 * 3)); buf(gl.ELEMENT_ARRAY_BUFFER, u32(ix, n)); attr(0, 3, 12, 0); });
{ const n = 128, p = raw(n * n); e.g_ground(shape, shapeN, solids, n, p, n * n); const t = tex(gl.R8, n, n, gl.LINEAR); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(T2, 0, 0, 0, n, n, gl.RED, gl.UNSIGNED_BYTE, u8(p, n * n)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); bind(2, t); }
const madeIn = performance.now() - born, none = vao(() => {});
const strands = (segs, count) => { const ix = []; for (let h = 0; h < count; h++) for (let s = 0; s < segs; s++) { const a = (h * (segs + 1) + s) * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } return { segs, n: ix.length, a: vao(() => buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix))) }; };
const MOST = +Q.get('most') || (phone ? 4800 : 9600), picked = raw(MOST * 16), wanted = raw(hairN / 64 * 4), pickInfo = raw(16), pickB = buf(gl.ARRAY_BUFFER, MOST * 16, gl.DYNAMIC_DRAW); // 64 hairs each
const near = strands(phone ? 5 : 6, 64), cheap = strands(3, 64), whisk = strands(18, 64);

gl.bindVertexArray(near.a); gl.bindBuffer(gl.ARRAY_BUFFER, pickB); attr(7, 4, 16, 0); gl.vertexAttribDivisor(7, 1); gl.bindVertexArray(null);

// ---- Targets
const SH = phone ? 1024 : 2048, shT = tex(gl.DEPTH_COMPONENT24, SH, SH), shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T2, shT, 0); gl.drawBuffers([gl.NONE]); bind(1, shT);
const FN = e.g_frame_size() >>> 0, frame = raw(FN * 4), lifeN = e.g_life_size() >>> 0, life = raw(lifeN * 4), inp = raw(64), ubo = gl.createBuffer(); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo); gl.bufferData(gl.UNIFORM_BUFFER, FN * 4, gl.DYNAMIC_DRAW);
e.g_life_init(life, lifeN, solids);
let R = null; const kill = [], SAMPLES = Math.min(4, Math.max(0, ...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)));
function targets(w, h) {
  if (R && R.w === w && R.h === h) return; kill.splice(0).forEach((f) => f());
  const T = (fmt, w, h, f) => { const t = tex(fmt, w, h, f); kill.push(() => gl.deleteTexture(t)); return t; }, F = (t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (t) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, t, 0); kill.push(() => gl.deleteFramebuffer(f)); return f; };
  const ms = F(); for (const [at, fmt] of [[gl.COLOR_ATTACHMENT0, gl.RGBA16F], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); kill.push(() => gl.deleteRenderbuffer(r)); }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) stop('This graphics driver rejected the frame buffer.');
  const c = T(gl.RGBA16F, w, h, gl.LINEAR), down = [], up = []; let a = w, b = h;
  for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); const t = T(gl.R11F_G11F_B10F, a, b, gl.LINEAR); down.push({ t, f: F(t), w: a, h: b }); if (i < 4) { const q = T(gl.R11F_G11F_B10F, a, b, gl.LINEAR); up.push({ t: q, f: F(q), w: a, h: b }); } }
  const out = T(gl.RGBA8, w, h); R = { w, h, ms, c, cf: F(c), out, of: F(out), down, up };
}

// ---- Drawing
const use = (i) => { gl.useProgram(P[i].g); return P[i].u; };
const fill = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
let look = Math.max(0, ['tabby', 'ginger', 'silver', 'black', 'white'].indexOf(Q.get('coat'))), show = { fur: Q.get('fur') !== '0' };
const skin = () => { for (const m of meshes) { gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); } };
const fur = (u, kit, n, first = 64, wide = 1) => { gl.uniform1i(u.uSeg, kit.segs); gl.uniform1f(u.uFirst, first); if (u.uWide) gl.uniform1f(u.uWide, wide); gl.bindVertexArray(kit.a); gl.drawElementsInstanced(gl.TRIANGLES, kit.n, gl.UNSIGNED_SHORT, 0, n); };
let drawn = 0;
function render(w, h, share, W = w, H = h) { // draws at w by h, then fills a W by H canvas
  targets(w, h); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  e.g_frame(life, lifeN, look, w, h, frame, FN); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f32(frame, FN));
  const lots = e.g_pick(life, lifeN, patches, hairN / 64 * 12, hairN / 64, Math.floor(MOST * share), h, picked, MOST * 4, pickInfo, 4, wanted, hairN / 64) >>> 0; drawn = lots * 64;
  gl.bindBuffer(gl.ARRAY_BUFFER, pickB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f32(picked, lots * 4));
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  bind(1, null); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT); use(2); skin(); if (show.fur) fur(use(4), cheap, Math.floor(hairN / 64)); bind(1, shT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, R.ms); gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); use(0); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
  use(1); skin(); if (f32(life, lifeN)[51] + f32(life, lifeN)[52] > 0.004) for (const q of mouth) { gl.bindVertexArray(q.a); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0); } use(6); gl.bindVertexArray(eye); gl.drawElementsInstanced(gl.TRIANGLES, eyeN, gl.UNSIGNED_INT, 0, 2);
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); if (show.fur) fur(use(3), near, lots, 64, f32(pickInfo, 1)[0]); fur(use(5), whisk, 1, 0); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.cf); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  gl.disable(gl.DEPTH_TEST);
  { const u = use(7); let from = R.c; R.down.forEach((d, i) => { gl.uniform1f(u.uFirst, i ? 0 : 1); bind(3, from); fill(d.f, d.w, d.h); from = d.t; }); }
  { use(8); let from = R.down[4].t; for (let i = 3; i >= 0; i--) { bind(3, R.down[i].t); bind(4, from); fill(R.up[i].f, R.up[i].w, R.up[i].h); from = R.up[i].t; } }
  use(9); bind(3, R.c); bind(4, R.up[0].t); const big = W !== w || H !== h; fill(big ? R.of : null, w, h);
  if (big) { const u = use(10); bind(3, R.out); gl.uniform2f(u.uOut, W, H); fill(null, W, H); }
}

// ---- Input
const at = { x: 0, y: 0, on: 0, pet: 0, dx: 0, dy: 0, zoom: 0, view: -1 }, fingers = new Map(); let orbit = false, pinch = 0;
const air = { x: 0, z: 0 }; let breath = -1, jaw = 0;
const ndc = (ev) => [ev.clientX / canvas.clientWidth * 2 - 1, 1 - ev.clientY / canvas.clientHeight * 2];
const pack = (dt) => f32(inp, 16).set([at.x, at.y, at.on, at.pet, at.dx, at.dy, at.zoom, +$('light').value, at.view, canvas.width / canvas.height, air.x, air.z, breath, jaw, 0, 0]);
const touched = () => { const b = f32(life, lifeN), k = b.slice(); f32(inp, 16).set([at.x, at.y, 1, 1, 0, 0, 0, 0.5, -1, canvas.width / canvas.height, air.x, air.z, breath, 0, 0, 0]); const p = b[29]; e.g_live(life, lifeN, shape, shapeN, inp, 16, 0.016); const hit = f32(life, lifeN)[29] > p; f32(life, lifeN).set(k); return hit; };
canvas.addEventListener('pointerdown', (ev) => { canvas.setPointerCapture(ev.pointerId); fingers.set(ev.pointerId, [ev.clientX, ev.clientY]); [at.x, at.y] = ndc(ev); at.on = 1; pinch = 0; orbit = ev.button === 2 || fingers.size > 1 || !touched(); at.pet = orbit ? 0 : 1; $('hint').classList.add('gone'); wake(); });
canvas.addEventListener('pointermove', (ev) => {
  const o = fingers.get(ev.pointerId); if (!o || fingers.size === 1) [at.x, at.y] = ndc(ev); at.on = 1; if (!o) return;
  const dx = ev.clientX - o[0], dy = ev.clientY - o[1]; o[0] = ev.clientX; o[1] = ev.clientY; const s = 1 / canvas.clientHeight / fingers.size; if (orbit) { at.dx += dx * s; at.dy += dy * s; }
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) at.zoom += Math.log(pinch / d); pinch = d; }
});
const lift = (ev) => { fingers.delete(ev.pointerId); pinch = 0; at.pet = 0; if (ev.pointerType !== 'mouse') at.on = 0; };
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, lift); canvas.addEventListener('pointerleave', () => { if (!fingers.size) at.on = 0; });
addEventListener('blur', () => { fingers.clear(); at.pet = 0; at.on = 0; }); canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); at.zoom += Math.max(-0.3, Math.min(0.3, ev.deltaY * 0.0014)); }, { passive: false });
const press = (id, i) => [...$(id).children].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
$('menu').onclick = () => { const o = document.body.classList.toggle('open'); $('menu').textContent = o ? 'Close' : 'Menu'; $('menu').setAttribute('aria-expanded', o); };
[...$('views').children].forEach((b, i) => (b.onclick = () => { at.view = i; press('views', i); })); [...$('coats').children].forEach((b, i) => (b.onclick = () => { look = i; press('coats', i); })); press('views', 1); press('coats', look);
$('yawn').onclick = () => { jaw = 1; $('teeth').setAttribute('aria-pressed', false); }; $('teeth').onclick = () => { jaw = jaw === 2 ? 0 : 2; $('teeth').setAttribute('aria-pressed', jaw === 2); };
if (Q.has('light')) $('light').value = Q.get('light'); if (Q.has('view')) at.view = +Q.get('view');

// ---- Wind. The dial is seen from above, with up as away from you, and stays put in the room as you walk round.
const breeze = (x, y) => { const l = Math.hypot(x, y), s = l > 1 ? 1 / l : l < 0.08 ? 0 : 1, a = f32(life, lifeN)[1], c = Math.cos(a), n = Math.sin(a); x *= s; y *= s; air.x = c * x - n * y; air.z = -n * x - c * y; dial(); };
let shownAt = ''; function dial() {
  const a = f32(life, lifeN)[1], c = Math.cos(a), n = Math.sin(a), x = air.x * c - air.z * n, y = -air.x * n - air.z * c, l = Math.hypot(x, y), key = x.toFixed(2) + y.toFixed(2); if (key === shownAt) return; shownAt = key;
  $('arrow').setAttribute('transform', `rotate(${Math.atan2(x, y) * 180 / Math.PI})`); $('arrow').style.display = l ? '' : 'none'; $('shaft').setAttribute('d', `M0 0V${-l * 42}`); $('tip').setAttribute('transform', `translate(0 ${-l * 42})`);
  const force = l ? ['Light breeze', 'Breeze', 'Strong wind'][Math.min(2, Math.floor(l * 3))] : 'Still air', way = ['away from you', 'away and right', 'to the right', 'towards you and right', 'towards you', 'towards you and left', 'to the left', 'away and left'][Math.round(Math.atan2(x, y) / Math.PI * 4 + 8) % 8];
  $('windsay').textContent = force; $('wind').setAttribute('aria-valuenow', Math.round(l * 100)); $('wind').setAttribute('aria-valuetext', l ? `${force}, ${way}` : force); return [x, y];
}
{
  const pad = $('wind'), at = (ev) => { const b = pad.getBoundingClientRect(); breeze((ev.clientX - b.left - b.width / 2) / (b.width * 0.42), -(ev.clientY - b.top - b.height / 2) / (b.height * 0.42)); }; let held = null;
  pad.addEventListener('pointerdown', (ev) => { ev.preventDefault(); pad.focus({ preventScroll: true }); held = ev.pointerId; pad.setPointerCapture(held); at(ev); }); pad.addEventListener('pointermove', (ev) => { if (ev.pointerId === held) at(ev); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, () => (held = null));
  pad.addEventListener('keydown', (ev) => { const d = { ArrowUp: [0, 0.15], ArrowDown: [0, -0.15], ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0] }[ev.key]; if (!d) return; ev.preventDefault(); const a = f32(life, lifeN)[1], c = Math.cos(a), n = Math.sin(a); breeze(air.x * c - air.z * n + d[0], -air.x * n - air.z * c + d[1]); });
  $('calm').onclick = () => breeze(0, 0); const [x, y] = (Q.get('wind') ?? '0.3,0.05').split(',').map(Number); breeze(x || 0, y || 0);
}

// ---- Sound: a real cat, one whole breath at a time. See README for where the recording comes from.
// Each breath runs [start, turn, end] in seconds. The softer, slower half is taken as out and the stronger as in.
const BREATHS = [[0.416, 1.064, 1.902], [1.902, 2.496, 2.95], [4.549, 5.213, 6.0], [6.0, 6.624, 7.23], [7.23, 7.794, 8.46], [8.46, 9.268, 10.03]], LAP = 0.03;
let audio, tape, volume, loud = true, ready = 0, breaths = [], last = [[], []], half = 0, on = false, off = 0; const played = [];
async function wake() { // a tap or key starts it, and wakes it again if the browser put it to sleep
  if (audio) { if (audio.state !== 'running') audio.resume(); return; } if (!loud) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    audio = new AudioContext(); audio.resume(); volume = audio.createGain(); volume.gain.value = 0; volume.connect(audio.destination);
    const r = await fetch('purr.mp3'); if (!r.ok) throw new Error('purr.mp3 is missing'); const b = await audio.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0), k = b.sampleRate;
    // Browsers trim MP3 starts differently, so settle each turn on the quietest moment nearby.
    const quiet = (t) => { let best = t, low = 1e9; for (let c = t - 0.06; c <= t + 0.06; c += 0.004) { let s = 0; for (let i = Math.floor((c - 0.025) * k); i < (c + 0.025) * k; i++) s += (d[i] ?? 0) ** 2; if (s < low) { low = s; best = c; } } return Math.min(Math.max(0, best), b.duration); };
    breaths = BREATHS.map((v) => v.map(quiet)); tape = b;
  } catch (err) { console.warn('No sound:', err.message); }
}
// The purr follows the hand. It carries on through the short gaps between strokes, then fades and stops within two seconds.
// Breaths out and in are drawn separately, so no pair comes round often, and each is a little faster or slower, louder or softer.
// Tells the cat where in the breath its chest should be: 0 to 0.5 out, 0.5 to 1 in, or -1 when silent.
function purr(hand, calm) {
  if (!tape || audio.state !== 'running') return -1; const now = audio.currentTime, was = on; on = loud && (hand > 0.35 || (on && hand > 0.12));
  if (on) { volume.gain.setTargetAtTime((0.55 + 0.45 * Math.min(1, calm)) * $('volume').value ** 2, now, was ? 0.12 : 0.45); off = 0; } else if (was) { volume.gain.setTargetAtTime(0, now, 0.22); off = now + 1.1; }
  if (off && now > off) { for (const v of played) { try { v.src.stop(); } catch { /* already over */ } v.end = Math.min(v.end, now); } off = 0; ready = 0; half = 0; }
  while (on && ready < now + 0.15) {
    let i; do i = Math.floor(Math.random() * breaths.length); while (last[half].includes(i)); last[half] = [i, ...last[half]].slice(0, 2); // never one of the last two
    const [a, z] = breaths[i].slice(half, half + 2), rate = 0.975 + Math.random() * 0.05, t = Math.max(ready, now + 0.03), long = (z - a) / rate, src = audio.createBufferSource(), g = audio.createGain(), loudness = 0.84 + Math.random() * 0.16;
    src.buffer = tape; src.playbackRate.value = rate; src.connect(g).connect(volume); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loudness, t + LAP); g.gain.setValueAtTime(loudness, t + long); g.gain.linearRampToValueAtTime(0, t + long + LAP);
    src.start(t, a, z - a + LAP * rate); ready = t + long; played.push({ i, half, t, end: ready, src }); half = 1 - half; if (played.length > 40) played.shift();
  }
  const b = played.findLast((v) => v.t <= now && now < v.end); if (!b) return -1;
  return 0.5 * b.half + 0.5 * (now - b.t) / (b.end - b.t);
}
for (const n of ['pointerup', 'click', 'keydown']) addEventListener(n, wake);
$('sound').onclick = () => { loud = !loud; $('sound').textContent = loud ? 'Purring on' : 'Purring off'; $('sound').setAttribute('aria-pressed', loud); };

// ---- Size and speed. The canvas always has the screen's own pixels, or the browser would blur it.
let exact = null; try { new ResizeObserver(([r]) => { const b = r.devicePixelContentBoxSize?.[0]; exact = b ? [b.inlineSize, b.blockSize] : null; }).observe(canvas, { box: 'device-pixel-content-box' }); } catch { /* use the page size */ }
const density = () => Math.min(devicePixelRatio || 1, 4), full = () => { const r = devicePixelRatio || 1, page = [canvas.clientWidth * r, canvas.clientHeight * r], good = exact && exact.every((v, i) => Math.abs(v - page[i]) < 2); return (good ? exact : page).map((v) => Math.max(2, Math.round(v * density() / r))); };
// Each level: how many pixels for each page pixel, and what share of the hairs. Fewer hairs are each a little wider.
const LEVELS = phone ? [[3, 0.72], [2.5, 0.65], [2, 0.55], [1.7, 0.45], [1.5, 0.36], [1.25, 0.28]].filter(([d], i) => i > 1 || d <= density()) : [[1, 1], [1, 0.72], [0.83, 0.7], [0.7, 0.62], [0.58, 0.55], [0.5, 0.45]].map(([k, share]) => [Math.max(Math.min(density(), 1.5), density() * k), share]);
// Picks how much to draw. It steps down until the frame rate holds, two at a time when far off. Screens
// only show whole frames, so one step may change nothing: judge the whole way down, not each step. If even
// the last level is no faster, something else sets the pace (such as a battery saver), so go back up.
function pacer(levels, at, slow) {
  let sum = 0, n = 0, skip = 40, calm = 0, need = 3, up = false, stuck = false, from = null;
  const go = (to) => { at = to; skip = 12; calm = 0; };
  return { levels, get at() { return at; }, get now() { return levels[at]; }, feed(ms) {
    if (skip > 0) return void skip--; sum += ms; if (++n < 12 || sum < 600) return; const avg = sum / n; sum = n = 0;
    if (up) { up = false; if (avg > slow) { need *= 4; return go(at + 1); } }
    if (avg > slow) { calm = 0; if (stuck) return; from ??= { at, avg };
      if (at < levels.length - 1) go(Math.min(levels.length - 1, at + (avg > slow * 1.6 ? 2 : 1))); else if (avg > from.avg * 0.9) { stuck = true; go(from.at); }
    } else { from = null; if (avg < 17.6 && at > 0 && ++calm >= need) { up = true; go(at - 1); } }
  } };
}
const fixed = Q.has('level'), pace = pacer(LEVELS, Math.min(LEVELS.length - 1, fixed ? +Q.get('level') : phone ? LEVELS.length - 4 : 0), phone ? 20 : 24);

// ---- Loop
const tick = (dt, w, h) => { const [W, H] = w ? [w, h] : full(), [d, share] = pace.now, k = w ? 1 : Math.min(1, d / density()); w = Math.max(2, Math.round(W * k)); h = Math.max(2, Math.round(H * k)); pack(); f32(inp, 16)[9] = w / h; e.g_live(life, lifeN, shape, shapeN, inp, 16, dt); at.dx = at.dy = at.zoom = 0; at.view = -1; if (jaw === 1) jaw = 0; const s = f32(life, lifeN); breath = purr(s[29], s[25]); if (document.body.classList.contains('open')) dial(); render(w, h, share, W, H); };
let then = 0; const loop = (now) => { requestAnimationFrame(loop); const dt = Math.min(0.1, (now - (then || now)) / 1000); if (!fixed && then && dt < 0.1 && !document.hidden) pace.feed(now - then); then = now; tick(dt); };
window.app = { e, gl, tick, at, show, sound: () => ({ audio, tape, volume, played, breaths, breath }), life: () => f32(life, lifeN), info: () => ({ level: pace.now, at: pace.at, levels: LEVELS.length, drawn, wide: [...f32(pickInfo, 2)], hairN, whiskN, solids, madeIn, verts: meshes.map((m) => m.n / 3), SAMPLES, err: gl.getError() }), gpu: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)), coat: (i) => (look = i), wind: breeze, air, jaw: (v) => (jaw = v) };
tick(0.016); $('load').classList.add('gone'); setTimeout(() => $('hint').classList.add('gone'), 9000);
if (!Q.has('manual')) requestAnimationFrame(loop);
