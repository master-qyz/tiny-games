// 只在申请、释放存储时记账。不读回 GL 状态，不遍历场景，不保留资源。贴图含离屏颜色和深度，缓冲含顶点、索引及多采样。
const bytes = { 0x881a: 8, 0x8814: 16, 0x81a5: 2, 0x8229: 1, 0x822b: 2, 0x822d: 2, 0x8d62: 2, 0x8cad: 8 };
export function gpuBytes(gl, coarse = false) {
  const m = { tex: 0, vertex: 0, index: 0, rb: 0, vaos: 0, rt: 0 }, size = new WeakMap(), targets = new WeakSet(), bound = {}, units = [];
  let unit = 0, rb;
  function count(o, k, n) {
    if (!o) return; const old = size.get(o) || 0;
    m[k] += n - old; if (targets.has(o)) m.rt += n - old; size.set(o, n);
  }
  const wrap = (name, f) => { const fn = gl[name]; gl[name] = function () { f.apply(null, arguments); return fn.apply(gl, arguments); }; };
  const indices = new WeakSet();
  wrap('bindBuffer', (t, o) => { bound[t] = o; });
  wrap('bufferData', (t, a, usage, start, len) => {
    const o = bound[t]; if (!o) return; if (t === gl.ELEMENT_ARRAY_BUFFER) indices.add(o);
    count(o, indices.has(o) ? 'index' : 'vertex', typeof a === 'number' ? a : len ? len * a.BYTES_PER_ELEMENT : a?.byteLength || 0);
  });
  wrap('deleteBuffer', o => count(o, indices.has(o) ? 'index' : 'vertex', 0));
  wrap('activeTexture', v => { unit = v - gl.TEXTURE0; });
  wrap('bindTexture', (t, o) => { if (t === gl.TEXTURE_2D) units[unit] = o; });
  if (coarse) {
    // 骨骼和批次的数据纹理反复更新，three 每次会重设同样的采样参数。
    const params = new WeakMap(), set = gl.texParameteri.bind(gl);
    gl.texParameteri = (t, k, v) => {
      const o = units[unit];
      if (o && t === gl.TEXTURE_2D && (k === gl.TEXTURE_MIN_FILTER || k === gl.TEXTURE_MAG_FILTER || k === gl.TEXTURE_WRAP_S || k === gl.TEXTURE_WRAP_T)) {
        let a = params.get(o); if (!a) { a = {}; params.set(o, a); }
        if (a[k] === v) return; a[k] = v;
      }
      set(t, k, v);
    };
  }
  wrap('texStorage2D', (t, n, f, w, h) => {
    if (t !== gl.TEXTURE_2D) return; let px = 0;
    for (let i = 0; i < n; i++) px += Math.max(1,w >> i) * Math.max(1,h >> i);
    count(units[unit], 'tex', px * (bytes[f] || 4));
  });
  wrap('texImage2D', (t, i, f, w, h, src) => { if (!i && t === gl.TEXTURE_2D) count(units[unit], 'tex', (src?.width || w) * (src?.height || h) * (bytes[f] || 4)); });
  wrap('framebufferTexture2D', (t, a, b, o) => { if (o && !targets.has(o)) { targets.add(o); m.rt += size.get(o) || 0; } });
  wrap('deleteTexture', o => count(o, 'tex', 0));
  wrap('bindRenderbuffer', (t, o) => { rb = o; });
  wrap('renderbufferStorage', (t, f, w, h) => count(rb, 'rb', w * h * (bytes[f] || 4)));
  wrap('renderbufferStorageMultisample', (t, n, f, w, h) => count(rb, 'rb', w * h * Math.max(1,n) * (bytes[f] || 4)));
  wrap('deleteRenderbuffer', o => count(o, 'rb', 0));
  wrap('createVertexArray', () => m.vaos++); wrap('deleteVertexArray', o => { if (o) m.vaos--; });
  gl.canvas.addEventListener('webglcontextlost', () => { for (const k in m) m[k] = 0; unit = units.length = 0; for (const k in bound) delete bound[k]; rb = null; });
  return m;
}
