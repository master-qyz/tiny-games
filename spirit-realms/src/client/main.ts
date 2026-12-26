import './ui/theme.css';
import { App } from './app';
import { keepInvite } from './net/been';
import { outdated, refresh } from './net/fresh';
// 代码块取不到：确是服务器换了新版本才刷新；只是一时连不上就留在原页，由各处自行提示或退回后备
addEventListener('vite:preloadError', () => { void outdated().then(o => { if (o) { keepInvite(); refresh(); } }); });
const boot = document.getElementById('boot')!, msg = document.getElementById('boot-msg')!;
try {
  const app = new App(document.getElementById('gl') as HTMLCanvasElement, document.getElementById('ui')!);
  (window as unknown as { __app: App }).__app = app; boot.style.transition = 'opacity .6s'; boot.style.opacity = '0'; setTimeout(() => boot.remove(), 700);
} catch (e) { console.error(e); msg.textContent = /webgl/i.test(String(e)) ? '你的浏览器无法启用 WebGL，请更换浏览器或开启硬件加速' : '启动失败：' + (e as Error).message; }
