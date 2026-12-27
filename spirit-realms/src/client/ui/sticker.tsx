import { useEffect, useState } from 'preact/hooks';

type Edges = { size?: number; /** 白边、内描边宽度，CSS 像素 */ border?: number; stroke?: number };
const cache = new Map<string, Promise<string>>();
// 仅在首次遇到图形时处理。裁去透明留白，再沿轮廓分两层扩张，缩放时保留抗锯齿。
async function outline(src: string, n: number, white: number, ink: number) {
  const img = new Image(); img.src = src; await img.decode();
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
  const c = canvas.getContext('2d')!, scale = n / Math.max(img.width, img.height);
  c.drawImage(img, 0, 0, img.width * scale, img.height * scale);
  const pixels = c.getImageData(0, 0, n, n).data;
  let x = n, y = n, r = 0, b = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (pixels[(j * n + i) * 4 + 3] > 60) {
    x = Math.min(x, i); y = Math.min(y, j); r = Math.max(r, i + 1); b = Math.max(b, j + 1);
  }
  if (r <= x) return src;
  const pad = white + ink + 1, k = (n - 2 * pad) / Math.max(r - x, b - y);
  const art = document.createElement('canvas'); art.width = art.height = n;
  art.getContext('2d')!.drawImage(img, (n - (r + x) * k) / 2, (n - (b + y) * k) / 2, img.width * scale * k, img.height * scale * k);
  c.clearRect(0, 0, n, n);
  for (const [radius, color] of [[white + ink, '#fff'], [ink, '#17153b']] as const) {
    if (!radius) continue;
    const layer = document.createElement('canvas'); layer.width = layer.height = n;
    const g = layer.getContext('2d')!, steps = Math.max(12, Math.ceil(radius * 3));
    for (let i = 0; i < steps; i++) {
      const a = i * Math.PI * 2 / steps;
      g.drawImage(art, Math.cos(a) * radius, Math.sin(a) * radius);
    }
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, n, n);
    c.drawImage(layer, 0, 0);
  }
  c.drawImage(art, 0, 0);
  return canvas.toDataURL();
}
export function Sticker({ src, size = 48, border = size * .044, stroke = size * .014, alt = '', class: cls = '' }: Edges & { src: string; alt?: string; class?: string }) {
  const n = size > 110 ? 320 : 128, px = (v: number) => Math.max(0, Math.min(n / 6, Math.round(v * n / size)));
  const w = px(border), d = px(stroke), [pic, set] = useState('');
  useEffect(() => {
    let alive = true; set('');
    const key = n + '/' + w + '/' + d + (src.length > 400 ? src.length + src.slice(-80) : src);   // 长图只记尾部校验码，键不占内存
    if (!cache.has(key)) {
      if (cache.size >= 512) cache.delete(cache.keys().next().value!);
      cache.set(key, outline(src, n, w, d).catch(() => src));
    }
    cache.get(key)!.then(url => { if (alive) set(url); });
    return () => { alive = false; };
  }, [src, n, w, d]);
  return <img class={'sticker ' + cls} width={size} height={size} src={pic || src} alt={alt} draggable={false} />;
}
