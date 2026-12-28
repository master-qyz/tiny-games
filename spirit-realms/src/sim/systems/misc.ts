/** 聊天、表情、标记、队伍面板、引导进度、调试命令 */
import { cleanLook } from '../../shared/avatar';
import type { System } from '../world';
import type { Game } from '../game';
import { svc } from '../services';
import { alive, every } from './progress/priv';
import { runCheat } from './progress/cheats';

const clean = (s: string) => s.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
const PINGS = ['go', 'enemy', 'loot', 'help', 'mine'];
const r1 = (v: number) => Math.round(v * 10) / 10;
/** 队伍面板：全房间在线成员（跨世界）；身处秘境而不同队者只报「realm」，不泄露位置 */
// 只有入队、换装才带外观，避免每秒重发整套部件。
function party(g: Game, looks = false) {
  const on = [...g.players.values()].filter(p => p.conn);
  for (const v of on) g.send(v, { m: 'party', p: on.map(p => { const hide = !!p.realm && p !== v && p.realm.squad !== v.realm?.squad; return { id: p.id, look: looks ? p.save.look : undefined, pid: p.pid, name: p.name, lv: p.save.lv, hp: Math.round(Math.max(0, Math.min(1, p.hp / p.stats.maxHp)) * 100) / 100, world: hide ? 'realm' : p.save.world, x: hide ? 0 : r1(p.x), z: hide ? 0 : r1(p.z), downed: (p.downed !== undefined && !p.fell) || undefined }; }) });
}
const last = new WeakMap<Game, number>();
export const miscSystem: System = {
  id: 'misc',
  register(g) {
    g.on('setLook', (p, c, w) => {
      if (!g.opts.solo && !every(p, 'setLook', 1)) return svc.toast(p, '换装太快了，请稍后再试', 'bad');
      p.save.look = cleanLook(c.look);
      g.dirty(p, 'profile'); w.touch(p); party(g, true);
    });
    g.on('chat', (p, c, w) => {
      const text = clean(c.text).slice(0, 200); if (!text) return; if (text[0] === '/') return runCheat(w, p, text);
      if (!every(p, 'chat', 0.6)) return svc.toast(p, '说得太快了', 'bad'); g.all({ m: 'chat', from: p.name, text });
    });
    g.on('emote', (p, c, w) => { const e = clean(c.id).slice(0, 16); if (e && alive(p) && every(p, 'emote', 0.8)) w.fx({ f: 'emote', id: p.id, e }, p.x, p.z); });
    g.on('ping3d', (p, c, w) => {
      if (!every(p, 'ping', 0.5) || Math.hypot(c.x - p.x, c.z - p.z) > 250) return; const kind = PINGS.includes(c.kind) ? c.kind : 'go';
      for (const o of w.players.values()) if (o.conn && (!p.realm || o.realm?.squad === p.realm.squad)) w.fx({ f: 'mark', x: c.x, y: c.y, z: c.z, kind, by: p.name }, NaN, NaN, o.id);
    });
    g.on('tutorial', (p, c) => { const s = Math.max(0, Math.min(999, c.step)); if (s > p.save.tutorial) { p.save.tutorial = s; g.dirty(p, 'profile'); } });
    g.on('cheat', (p, c, w) => runCheat(w, p, c.cmd));
    notices(g);
  },
  tick(w) { const g = w.game, t = Math.floor(g.save.played); if (last.get(g) !== t) { last.set(g, t); party(g); } },
};
/** 进出提示与即时刷新 */
function notices(g: Game) {
  const say = (text: string) => { if (!g.opts.solo) g.all({ m: 'chat', from: '系统', text, sys: true }); };
  g.bus.on('join', ({ p }) => { say(`${p.name} 来到了灵幻万界`); party(g, true); });
  g.bus.on('leave', ({ p }) => { say(`${p.name} 离开了`); last.delete(g); });
}
