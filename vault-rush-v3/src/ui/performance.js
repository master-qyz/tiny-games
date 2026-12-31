// 流畅度记录。只在打开时汇总，截图里的数字不会边看边变。
import { BUILD, verText } from '../core/version.js';
import { h, fill } from '../core/util.js';
import { prefs, setPref } from '../core/prefs.js';
import { L } from '../i18n.js';
import './performance.css';

const title = L('流畅度记录', 'Performance log'), names = [L('老街', 'Old Street'), L('银行', 'Heist'), L('撤离', 'Getaway')];
const duration = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2,'0');
const build = `${verText} · ${BUILD}`;
function device() {
  const u = navigator.userAgent, m = u.match(/(CriOS|Edg|Chrome|FxiOS|Firefox|Version)\/([\d.]+)/), ipad = /iPad/.test(u) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
  const os = u.match(/(?:CPU (?:iPhone )?OS |Android |Windows NT )([\d._]+)/)?.[1].replaceAll('_','.') || '';
  return [ipad ? 'iPad' : /Android/.test(u) ? 'Android' : navigator.platform, os, m ? ({ CriOS: 'Chrome', FxiOS: 'Firefox', Edg: 'Edge', Version: 'Safari' }[m[1]] || m[1]) + ' ' + m[2] : u.slice(0,30), /CriOS/.test(u) ? 'WebKit' : ''].filter(Boolean).join(' ');
}
function graph(cv, rows) {
  const c = cv.getContext('2d'), w = cv.width, H = cv.height, span = rows.reduce((a,r)=>a+r.sec,0) || 1;
  const x = t => 68 + t / span * (w - 90), y = n => 18 + (H - 46) * (1 - Math.min(n,60) / 60);
  c.font = 'bold 24px sans-serif'; c.lineWidth = 2;
  for (const n of [60,30,0]) { c.fillStyle = '#f8edd2'; c.fillText(n, 14, y(n)+8); c.fillStyle = '#ffffff38'; c.fillRect(x(0),y(n),x(span)-x(0),2); }
  c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#ffcf59'; c.beginPath(); let t = 0;
  for (const r of rows) { c.lineTo(x(t),y(r.fps)); c.lineTo(x(t+=r.sec),y(r.fps)); } c.stroke(); t = 0;
  for (const r of rows) { if (r.down) { c.beginPath(); c.arc(x(t),y(r.fps),10,0,Math.PI*2); c.fillStyle = '#ff512d'; c.fill(); c.stroke(); } t += r.sec; }
}
function summarize(rows) {
  const laps = new Map();
  for (const r of rows) {
    if (!laps.has(r.lap)) laps.set(r.lap,[]);
    const s = laps.get(r.lap)[r.kind] ||= { sec: 0, n: 0, low: Infinity, cpu: 0, calls: 0, tris: 0 };
    s.sec += r.sec; s.n += r.n; s.low = Math.min(s.low,r.low); s.level = r.level; s.cap = r.cap;
    for (const k of ['cpu','calls','tris']) s[k] += r[k] * r.n;
    for (const k of ['tex','buf','audio']) s[k] = Math.max(s[k] || 0, r[k]);
  }
  return [...laps].reverse();
}
export function logButton(ctx) { return h('button.btn.ghost.perf-open', { type:'button', onclick:()=>openLog(ctx) }, title); }
export function openLog({ ui, game, engine }) {
  const log = game.log, rows = log.read(), laps = summarize(rows), time = duration(log.elapsed), cv = h('canvas',{width:1740,height:230});
  const table = h('table'), tabs = h('div.perf-tabs'), range = h('b'), live = h('button', { type:'button', onclick:()=>{ setPref('fps', !prefs.fps); game.badge.hidden = !prefs.fps; toggle(); } });
  const toggle = () => { live.setAttribute('aria-pressed',String(prefs.fps)); live.textContent = prefs.fps ? L('实时帧数 · 开','Live FPS · On') : L('实时帧数 · 关','Live FPS · Off'); }; toggle();
  let kind = rows.at(-1)?.kind ?? 0, page = 0;
  const more = h('button',{type:'button',onclick:()=>{page++;draw();}},L('更早','Older')), back = h('button',{type:'button',onclick:()=>{page--;draw();}},L('更新','Newer'));
  const draw = () => {
    const count = Math.min(12,Math.max(1, Math.floor((engine.h - (engine.h < 510 ? 262 : 410)) / 30))), wide = engine.w >= 720;
    page = Math.max(0, Math.min(page, Math.ceil(laps.length/count)-1)); const start = page * count;
    more.disabled = start+count >= laps.length; back.disabled = !page; range.textContent = (page + 1) + ' / ' + Math.max(1,Math.ceil(laps.length/count));
    for (const [i,el] of [...tabs.children].entries()) el.setAttribute('aria-pressed',String(i===kind));
    const stats = s => s ? Math.round(s.n / s.sec) + '/' + Math.floor(s.low) : '—';
    const heads = [L('单','Job'), ...(wide ? names : [L('帧数','FPS')]), L('级','Lvl'), L('主线程','CPU'), L('绘制','Draw'), L('面数','Tris'), L('贴图','Tex'), L('缓冲','Buf'), L('音频','Audio'), L('时长','Time')];
    const cell = (tag,v,i) => h(tag + (i === (wide ? kind + 1 : 1) ? '.sel' : ''),String(v));
    fill(table,h('thead',h('tr',heads.map((v,i)=>cell('th',v,i)))),h('tbody',laps.slice(start,start+count).map(([id,l])=>{
      const s = l[kind], detail = s ? [s.level, (s.cpu/s.n).toFixed(1),Math.round(s.calls/s.n),Math.round(s.tris/s.n/1000)+'k',Math.round(s.tex),Math.round(s.buf),s.audio,duration(s.sec)] : Array(8).fill('—');
      return h('tr',[id,...(wide?names.map((_,i)=>stats(l[i])):[stats(s)]),...detail].map((v,i)=>cell('td',v,i)));
    })));
  };
  names.forEach((name,i)=>tabs.append(h('button',{type:'button',onclick:()=>{ kind=i;draw(); }},name)));
  const info = h('div.perf-info',h('b',build),h('span',engine.fastPath ? L('触屏加速','Touch acceleration') : L('标准渲染','Standard rendering')),h('span',device()),h('span',screen.width+' × '+screen.height+' @'+devicePixelRatio+'×'),h('b',time));
  const key = h('div.perf-key',h('span',L('帧数 · 平均 / 最低','FPS · Average / lowest')),h('strong',L('● 降档','● Quality drop')),h('span',L('主线程 ms · 贴图和缓冲 MB · 音频节点','CPU ms · Textures & buffers MB · Audio nodes')));
  graph(cv,rows); draw(); engine.onResize.add(draw);
  const bench = h('button.btn.gold.perf-bench',{type:'button',disabled:game.name!=='street'||!!game.switching,onclick:()=>game.checkup()},L('一键体检（约 90 秒）','Run check (about 90 seconds)'));
  const body = h('div.perf-sheet',bench,info,cv,key,h('div.perf-nav',tabs,live),table,!laps.length&&h('p',L('开始游戏后，这里会记下帧数。','Play to start recording.')),h('div.perf-foot',h('span',L('选场景看明细 · 画质级数越高越精细','Tap a scene for details · Higher level means more detail')),more,range,back));
  ui.modal({ title,cls:'perf-log',body,start:()=>bench.disabled?live:bench,buttons:[{text:L('返回','Back')}],onclose:()=>engine.onResize.delete(draw) });
}
