// 注入页面，在 three 之前统计真实的 GL 调用、着色器编译、贴图与渲染缓冲占用。由 tools/perf.mjs 使用
(() => { const G = (globalThis.__gl = { link: 0, fb: 0, rb: 0, tex: 0, texB: 0, rbB: 0, log: [], texMap: new Map(), rbMap: new Map(), draws: 0 });
  const P = WebGL2RenderingContext.prototype, bind = new WeakMap(); let curRB = null; const curTex = {}; let unit = 0;
  const W = (n, f) => { const o = P[n]; P[n] = function (...a) { return f.call(this, o, a); }; };
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x81A6: 4, 0x81A5: 2, 0x88F0: 4, 0x8CAC: 4, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822E: 4, 0x8C3A: 4, 0x1908: 4, 0x8D62: 2 };
  const bpp = (f) => BPP[f] || 4;
  W('linkProgram', function (o, a) { G.link++; return o.apply(this, a); });
  W('createFramebuffer', function (o, a) { G.fb++; return o.apply(this, a); }); W('deleteFramebuffer', function (o, a) { if (a[0]) G.fb--; return o.apply(this, a); });
  W('createRenderbuffer', function (o, a) { G.rb++; return o.apply(this, a); }); W('deleteRenderbuffer', function (o, a) { if (a[0]) { G.rb--; const s = G.rbMap.get(a[0]); if (s) { G.rbB -= s; G.rbMap.delete(a[0]); } } return o.apply(this, a); });
  W('bindRenderbuffer', function (o, a) { curRB = a[1]; return o.apply(this, a); });
  const rbs = (s, f, w, h) => { const b = Math.max(1, s) * bpp(f) * w * h, p = G.rbMap.get(curRB) || 0; G.rbB += b - p; G.rbMap.set(curRB, b); };
  W('renderbufferStorage', function (o, a) { rbs(1, a[1], a[2], a[3]); return o.apply(this, a); }); W('renderbufferStorageMultisample', function (o, a) { rbs(a[1], a[2], a[3], a[4]); return o.apply(this, a); });
  W('activeTexture', function (o, a) { unit = a[0]; return o.apply(this, a); }); W('bindTexture', function (o, a) { curTex[unit + ':' + a[0]] = a[1]; return o.apply(this, a); });
  W('createTexture', function (o, a) { G.tex++; return o.apply(this, a); }); W('deleteTexture', function (o, a) { if (a[0]) { G.tex--; const m = G.texMap.get(a[0]); if (m) { G.texB -= m.b; G.texMap.delete(a[0]); } } return o.apply(this, a); });
  const tt = (t) => (t >= 0x8515 && t <= 0x851A ? 0x8513 : t), add = (t, b, k, w, h) => { const x = curTex[unit + ':' + tt(t)]; if (!x) return; const m = G.texMap.get(x) || { b: 0, p: {}, w, h }; if (m.p[k]) { m.b -= m.p[k]; G.texB -= m.p[k]; } m.p[k] = b; m.b += b; m.w = Math.max(m.w, w); m.h = Math.max(m.h, h); G.texB += b; G.texMap.set(x, m); };
  W('texStorage2D', function (o, a) { let b = 0; for (let i = 0; i < a[1]; i++) b += Math.max(1, a[3] >> i) * Math.max(1, a[4] >> i) * bpp(a[2]); add(a[0], b * (a[0] === 0x8513 ? 6 : 1), 'st', a[3], a[4]); return o.apply(this, a); });
  W('texImage2D', function (o, a) { if (a.length >= 9) add(a[0], a[3] * a[4] * bpp(a[2]), a[0] + '/' + a[1], a[3], a[4]); else { const s = a[5]; add(a[0], (s?.width || 0) * (s?.height || 0) * bpp(a[2]), a[0] + '/' + a[1], s?.width || 0, s?.height || 0); } return o.apply(this, a); });
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) W(n, function (o, a) { G.draws++; return o.apply(this, a); });
  // 还活着的画布一共多大：贴图释放了，画布可能还被谁拽着（真出过：材质名单只进不出，每打一单多占十几兆）。先回收再数才准
  const cvs = [], ce = Document.prototype.createElement; Document.prototype.createElement = function (n, ...a) { const e = ce.call(this, n, ...a); if (String(n).toLowerCase() === 'canvas') cvs.push(new WeakRef(e)); return e; };
  globalThis.__cvMB = () => { let b = 0; for (let i = cvs.length; i--;) { const c = cvs[i].deref(); if (c) b += c.width * c.height * 4; else cvs.splice(i, 1); } return +(b / 1048576).toFixed(1); };
  // 稳定引用计数（着色器编译也要）
  globalThis.__memo = () => { const E = __vr.engine, i = E.renderer.info; return { geo: i.memory.geometries, tex: i.memory.textures, prog: i.programs.length, fb: G.fb, glTex: G.tex, texMB: +(G.texB / 1048576).toFixed(1), rbMB: +(G.rbB / 1048576).toFixed(1), link: G.link }; };
  globalThis.__frame = (n = 5) => { const E = __vr.engine, r = E.renderer, gl = r.getContext(), S = __vr.cur, px = new Uint8Array(4), ts = []; r.info.autoReset = false; let c = 0, t = 0, d = 0;
    for (let i = 0; i < n; i++) { r.info.reset(); const d0 = G.draws, t0 = performance.now(); E.render(S.scene, S.camera, 0.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - t0); c = Math.max(c, r.info.render.calls); t = Math.max(t, r.info.render.triangles); d = Math.max(d, G.draws - d0); }
    ts.sort((a, b) => a - b); r.info.autoReset = true; return { calls: c, tris: +(t / 1000).toFixed(0), ms: +ts[n >> 1].toFixed(0), min: +ts[0].toFixed(0) }; };
})();
