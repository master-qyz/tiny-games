import './ui/theme.css';
import { App } from './app';
import { keepInvite } from './net/been';
import { takeCarried } from './net/carry';
import { outdated, refresh } from './net/fresh';
import { toast } from './ui/local';
// 代码块取不到：确是服务器换了新版本才刷新；只是一时连不上就留在原页，由各处自行提示或退回后备
addEventListener('vite:preloadError', () => { void outdated().then(o => { if (o) { keepInvite(); refresh(); } }); });
// 字体是单独的文件，先行取来，标题画面出现时就是正字
for (const f of ['16px LHBlack', '16px Smiley', '800 16px Barlow', '900 16px Barlow']) void document.fonts?.load(f, '灵1').catch(() => {});
const boot = document.getElementById('boot')!, msg = document.getElementById('boot-msg')!;
try {
  const carried = await takeCarried();   // 第一次从主屏幕图标打开：取出图标网址里带来的进度
  const app = new App(document.getElementById('gl') as HTMLCanvasElement, document.getElementById('ui')!);
  (window as unknown as { __app: App }).__app = app; boot.style.transition = 'opacity .6s'; boot.style.opacity = '0'; setTimeout(() => boot.remove(), 700); if (carried) setTimeout(() => toast(carried, 'good'), 900);
} catch (e) { console.error(e); msg.textContent = /webgl/i.test(String(e)) ? '你的浏览器无法启用 WebGL，请更换浏览器或开启硬件加速' : '启动失败：' + (e as Error).message; }
