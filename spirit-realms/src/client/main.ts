import './ui/theme.css';
import { App } from './app';
import { refresh } from './net/fresh';
// 服务器更新后旧页面取不到旧代码块：刷新即可
addEventListener('vite:preloadError', e => { if (refresh()) e.preventDefault(); });
const boot = document.getElementById('boot')!, msg = document.getElementById('boot-msg')!;
try {
  const app = new App(document.getElementById('gl') as HTMLCanvasElement, document.getElementById('ui')!);
  (window as unknown as { __app: App }).__app = app; boot.style.transition = 'opacity .6s'; boot.style.opacity = '0'; setTimeout(() => boot.remove(), 700);
} catch (e) { console.error(e); msg.textContent = /webgl/i.test(String(e)) ? '你的浏览器无法启用 WebGL，请更换浏览器或开启硬件加速' : '启动失败：' + (e as Error).message; }
