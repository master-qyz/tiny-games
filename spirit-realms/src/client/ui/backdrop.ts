/** 标题画面的手绘青绿山水：世界模块未提供实景时的背景。分层山峦预渲染，云雾与飞鸟逐帧。 */
import { Rng } from '../../shared/math';
export function paintBackdrop(cv: HTMLCanvasElement): () => void {
  const c = cv.getContext('2d')!; let raf = 0, W = 0, H = 0, layers: { cv: HTMLCanvasElement; d: number }[] = [], mist: { x: number; y: number; w: number; h: number; v: number; a: number }[] = [], puff: HTMLCanvasElement, sky: CanvasGradient, mx = 0, tx = 0, last = 0;
  const ridge = (r: Rng, w: number, base: number, amp: number) => { const p = Array.from({ length: 6 }, (_, i) => ({ f: (1.1 + i * 1.7) / w * 6.28, a: amp / (1 + i * 1.15), o: r.range(0, 6.28) })); return (x: number) => { let v = 0; for (const q of p) v += Math.abs(Math.sin(x * q.f * 0.5 + q.o)) ** 1.6 * q.a; return base - v; }; };
  const build = () => {
    const dpr = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); const r = new Rng(41); layers = [];
    sky = c.createLinearGradient(0, 0, 0, H); for (const [k, s] of [[0, '#2f6f78'], [0.3, '#6fae9f'], [0.52, '#cfdcae'], [0.66, '#f2dca6'], [1, '#e6c48e']] as const) sky.addColorStop(k, s);
    const L: [number, number, string, string, number][] = [[0.6, 0.13, '#8fc3b0', '#d3dcb0', 0.12], [0.7, 0.19, '#4f9a8c', '#a3cba4', 0.25], [0.8, 0.17, '#2b7a72', '#6fb08f', 0.45], [0.92, 0.17, '#1a565a', '#3f8a76', 0.7], [1.04, 0.13, '#0f3539', '#1f5a53', 1]];
    L.forEach(([b, a, top, bot, d], li) => {
      const l = document.createElement('canvas'), w = W * 1.12; l.width = w * dpr; l.height = H * dpr; const x = l.getContext('2d')!; x.scale(dpr, dpr); const f = ridge(r, w, H * b, H * a), g = x.createLinearGradient(0, H * (b - a), 0, H * b * 1.02); g.addColorStop(0, top); g.addColorStop(1, bot);
      x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= w; i += 3) x.lineTo(i, f(i)); x.lineTo(w, H); x.closePath(); x.fillStyle = g; x.fill(); x.save(); x.clip();
      for (let n = 1; n < 5; n++) { const o = n * H * a * 0.13; x.globalAlpha = 0.1; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= w; i += 6) x.lineTo(i, f(i + n * 9) + o + Math.sin(i * 0.011 * n + li) * 16); x.lineTo(w, H); x.closePath(); x.fillStyle = n % 2 ? '#0d3b40' : bot; x.fill(); } x.globalAlpha = 1;   // 晕染
      x.restore(); if (li >= 2) for (let i = 0; i < w; i += r.range(4, li === 4 ? 13 : 9)) if (r.next() < 0.7) { const y = f(i) + 3, h = r.range(5, 11) * (0.6 + li * 0.42); x.fillStyle = li === 4 ? '#0a282c' : li === 3 ? '#154a4d' : '#256c65'; x.beginPath(); x.moveTo(i, y - h); x.lineTo(i + h * 0.3, y); x.lineTo(i - h * 0.3, y); x.fill(); }   // 松
      layers.push({ cv: l, d });
    });
    puff = document.createElement('canvas'); puff.width = 256; puff.height = 64; const p = puff.getContext('2d')!; for (let i = 0; i < 26; i++) { const x = r.range(40, 216), y = r.range(24, 42), q = r.range(12, 30), g = p.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, '#fff8e636'); g.addColorStop(1, '#fff8e600'); p.fillStyle = g; p.fillRect(0, 0, 256, 64); }
    mist = Array.from({ length: 15 }, (_, i) => ({ x: r.range(-0.2, 1.1) * W, y: H * r.range(0.4, 0.92), w: W * r.range(0.4, 0.9), h: H * r.range(0.07, 0.17), v: r.range(3, 11), a: r.range(0.35, 0.85) * (i % 2 ? 1 : 0.7) })).sort((a, b) => a.y - b.y);
  };
  const draw = (t: number) => {
    raf = requestAnimationFrame(draw); if (t - last < 30) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; mx += (tx - mx) * Math.min(1, dt * 2.5); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    const sx = W * 0.72 - mx * 8, sy = H * 0.3, sr = Math.min(W, H) * 0.085, g = c.createRadialGradient(sx, sy, sr, sx, sy, sr * 6); g.addColorStop(0, '#fff3c88c'); g.addColorStop(1, '#fff3c800'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.beginPath(); c.arc(sx, sy, sr, 0, 6.2832); c.fillStyle = '#fbe9bb'; c.fill();
    let m = 0; layers.forEach((l, i) => { c.drawImage(l.cv, -W * 0.06 - mx * l.d * 26, 0, W * 1.12, H); const to = Math.round((i + 1) / layers.length * mist.length); for (; m < to && i < 4; m++) { const q = mist[m]; q.x += q.v * dt; if (q.x > W * 1.15) q.x = -q.w; c.globalAlpha = q.a; c.drawImage(puff, q.x - mx * l.d * 30, q.y, q.w, q.h); c.globalAlpha = 1; } });
    c.strokeStyle = '#17474acc'; c.lineWidth = 1.6; c.lineCap = 'round'; for (let i = 0; i < 7; i++) { const u = ((t / 52000 + i * 0.013) % 1), x = W * (1.05 - u * 1.2) + i * 21, y = H * (0.24 + Math.sin(u * 9 + i) * 0.018) + Math.abs(i - 3) * 9, f = Math.sin(t / 170 + i * 1.3) * 4; c.beginPath(); c.moveTo(x - 8, y - f); c.quadraticCurveTo(x - 3, y - 4, x, y); c.quadraticCurveTo(x + 3, y - 4, x + 8, y - f); c.stroke(); }
  };
  const mv = (e: PointerEvent) => { tx = (e.clientX / innerWidth - 0.5) * 2; }; build(); addEventListener('resize', build); addEventListener('pointermove', mv); raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', build); removeEventListener('pointermove', mv); layers = []; };
}
