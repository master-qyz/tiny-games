/**
 * 特效开销计量：注入页面后挂在 window.__fxm。陈列页(dev/fx.html)与正式页面通用，只碰渲染器和场景，不依赖打包后的类名。
 *   fill(engine)   过绘制：把特效材质换成固定小值累加，画完读回像素。返回 { avg 平均叠加层数, max, cover 覆盖屏幕比, by 各批次平均层数, top 各批次单像素最多层数 }
 *   gpu(engine,n)  画一帧要多久：含/不含特效各画 n 次并等显卡做完，取中位(毫秒)。软件渲染下它就是填充率的直接体现
 *   counts(engine) 特效的 draw call、实例数、三角形
 *   gl             着色器编译/链接、纹理与缓冲上传的次数和字节（需在页面脚本运行前调用 hookGl）
 */
export const hookGl = () => {
  const P = WebGL2RenderingContext.prototype, G = window.__gl = { link: 0, links: [], tex: 0, texBytes: 0, buf: 0, bufBytes: 0, sub: 0, subBytes: 0, at: '', mute: false, /** 上传按尺寸归类 */ by: {}, main: null }, note = (w, h) => { const k = `${w}x${h}`; G.by[k] = (G.by[k] ?? 0) + 1; }, wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { if ((G.main ??= this) === this) f.apply(this, a); return o.apply(this, a); }; };   // 只记最先建的主画布，头像用的小画布另有一个上下文
  const size = (d, l) => l ? l * (d?.BYTES_PER_ELEMENT ?? 1) : d?.byteLength ?? (typeof d === 'number' ? d : 0);
  wrap('linkProgram', function (p) { const src = (this.getAttachedShaders(p) ?? []).map(s => this.getShaderSource(s) ?? ''), g = k => new RegExp(`#define ${k} (\\S*)`).exec(src[1] ?? '')?.[1] ?? ''; let h = 0; for (const c of src.join('')) h = (h * 31 + c.charCodeAt(0)) | 0; if (g('SHADER_NAME') === 'meter' || G.mute) return; G.link++; G.links.push({ n: `${g('SHADER_TYPE')}:${g('SHADER_NAME')}#${(h >>> 0).toString(36)}`, at: G.at, t: performance.now() }); });
  wrap('texImage2D', (...a) => { G.tex++; const w = a.length > 6 ? a[3] : a[5]?.width ?? 0, h = a.length > 6 ? a[4] : a[5]?.height ?? 0; if (a.length > 6 && !a[8]) return; G.texBytes += w * h * 4; note(w, h); }); wrap('texSubImage2D', (...a) => { G.tex++; const w = a.length > 7 ? a[4] : a[6]?.width ?? 0, h = a.length > 7 ? a[5] : a[6]?.height ?? 0; G.texBytes += w * h * 4; note(w, h); });
  wrap('bufferData', (t, d) => { G.buf++; G.bufBytes += size(d); }); wrap('bufferSubData', (t, o, d, s, l) => { G.sub++; G.subBytes += size(d, l); });
};
export const install = () => {
  if (window.__fxm) return; const isFx = m => m.name.startsWith('fx-'), clones = new WeakMap(), key = n => n.replace(/^fx-(foe-)?/, (_, f) => f ? '敌·' : '我·').replace(/^(我·|敌·)(?!particles|sprites|decals|rings|ribbons|slash|shell|text).+/, '$1shapes').replace(/shell-.*/, 'shells');
  const counting = m => { let c = clones.get(m); if (!c) { c = new m.constructor({ name: 'meter', vertexShader: m.vertexShader, fragmentShader: 'void main(){gl_FragColor=vec4(1./255.,1./255.,1./255.,1.);}', transparent: true, depthTest: m.depthTest, depthWrite: m.depthWrite, side: m.side, forceSinglePass: true, blending: 5, blendSrc: 201, blendDst: 201, blendEquation: 100, toneMapped: false }); clones.set(m, c); } c.uniforms = m.uniforms; return c; };
  const list = s => { const l = []; s.traverse(o => { if (o.isMesh && isFx(o)) l.push(o); }); return l; }, shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const median = l => [...l].sort((a, b) => a - b)[l.length >> 1];
  /** 用一组可见的特效网格画一遍计数，返回总叠加 */
  const pass = (e, fx, on) => {
    const r = e.renderer, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, mats = fx.map(m => m.material), vis = fx.map(m => m.visible); fx.forEach(m => { m.visible = m.visible && on(m); if (m.visible) m.material = counting(m.material); });
    const cc = r.getClearColor(mats[0].uniforms.uFog?.value.clone() ?? {}), ca = r.getClearAlpha(); r.setClearColor(0, 1); r.clearColor(); r.render(e.scene, e.camera); r.setClearColor(cc, ca); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    fx.forEach((m, i) => { m.material = mats[i]; m.visible = vis[i]; }); let s = 0, mx = 0, c = 0; for (let i = 0; i < px.length; i += 4) { const v = px[i]; s += v; if (v > mx) mx = v; if (v) c++; } const n = W * H; return { avg: s / n, max: mx, cover: c / n };
  };
  /**
   * 先照常画出场景取得深度，再只画特效：用图层挑，不动 visible——物件批次会在绘制途中自己改显隐，藏不住。
   * 高画质的正式画面画进辉光用的浮点缓冲，这里直接画到画布，输出编码不同，着色器得另编一套；那是计量自己的，不记在游戏账上(mute)
   */
  const withDepth = (e, f) => {
    const r = e.renderer, s = e.scene, L = e.camera.layers, mask = L.mask, fx = list(s).filter(shown), ac = r.autoClear, ar = r.info.autoReset, sm = r.shadowMap.autoUpdate, bg = s.background; r.setRenderTarget(null); r.shadowMap.autoUpdate = false; r.autoClear = true; const G = window.__gl; if (G) G.mute = e.quality === 'high';
    fx.forEach(m => (m.visible = false)); r.render(s, e.camera); fx.forEach(m => { m.visible = true; m.layers.enable(31); }); s.background = null; r.autoClear = false; L.set(31);
    try { return f(fx); } finally { if (G) G.mute = false; L.mask = mask; fx.forEach(m => m.layers.disable(31)); s.background = bg; r.autoClear = ac; r.info.autoReset = ar; r.shadowMap.autoUpdate = sm; }
  };
  window.__fxm = {
    key, fill(e, detail = true) { return withDepth(e, fx => { if (!fx.length) return { avg: 0, max: 0, cover: 0, by: {} }; const t = pass(e, fx, () => true), by = {}, top = {}; if (detail) for (const k of new Set(fx.map(m => key(m.name)))) { const a = pass(e, fx, m => key(m.name) === k); if (a.avg > 0.0005) { by[k] = +a.avg.toFixed(3); top[k] = a.max; } } return { avg: +t.avg.toFixed(3), max: t.max, cover: +t.cover.toFixed(3), by, top }; }); },
    gpu(e, n = 5) { const r = e.renderer, gl = r.getContext(), b = new Uint8Array(4), fx = list(e.scene).filter(shown), one = () => { const t = performance.now(); e.render(1e-4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return performance.now() - t; }, A = [], B = []; one(); for (let i = 0; i < n; i++) { A.push(one()); fx.forEach(m => (m.visible = false)); B.push(one()); fx.forEach(m => (m.visible = true)); } return { all: +median(A).toFixed(1), bare: +median(B).toFixed(1), fx: +(median(A) - median(B)).toFixed(1) }; },
    /** 只画某一类特效各要多久，用来看哪种着色器贵 */
    cost(e, n = 3) { const r = e.renderer, gl = r.getContext(), b = new Uint8Array(4); return withDepth(e, fx => { const o = {}, run = on => { const l = []; for (let i = 0; i < n + 1; i++) { fx.forEach(m => (m.visible = on(m))); const t = performance.now(); r.render(e.scene, e.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); if (i) l.push(performance.now() - t); } return median(l); }, base = run(() => false); for (const k of new Set(fx.map(m => key(m.name)))) o[k] = +(run(m => key(m.name) === k) - base).toFixed(1); fx.forEach(m => (m.visible = true)); return o; }); },
    counts(e) { let calls = 0, inst = 0, tris = 0; for (const m of list(e.scene)) { if (!shown(m)) continue; const g = m.geometry, n = g.isInstancedBufferGeometry ? Math.min(g.instanceCount, 1e6) : 1, t = Math.min(g.index?.count ?? g.attributes.position.count, g.drawRange.count) / 3; if (!n || !t) continue; calls++; inst += n; tris += t * n; } return { calls, inst, tris: Math.round(tris) }; },
  };
};
