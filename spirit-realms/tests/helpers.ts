import { Game, newSave } from '../src/sim/game';
import type { Cmd, SMsg } from '../src/shared/protocol';
import type { Conn, PlayerEnt } from '../src/sim/ents';
export class FakeConn implements Conn {
  msgs: SMsg[] = []; closed = ''; remote = false; busy?: () => boolean;
  constructor(public id: string) {}
  /** 最近一次瞬移的编号：真客户端每条移动都带着它回，否则瞬移后两秒内的移动不算数 */ warp?: number;
  send(m: unknown[]) { for (const x of m as SMsg[]) { this.msgs.push(x); if (x.m === 'move') this.warp = x.warp; } }
  /** 照真客户端的样子发命令 */
  dress(c: Cmd): Cmd { return c.c === 'move' && c.warp === undefined && this.warp !== undefined ? { ...c, warp: this.warp } : c; }
  close(w?: string) { this.closed = w ?? 'closed'; }
  of<M extends SMsg['m']>(m: M) { return this.msgs.filter(x => x.m === m) as Extract<SMsg, { m: M }>[]; }
  clear() { this.msgs = []; }
}
/** 建一局无界面游戏；返回玩家、命令发送函数与推进函数 */
export function boot(n = 1, seed = 42) {
  const game = new Game(newSave('test', '测试', seed), { solo: n === 1, cheats: true }); const conns: FakeConn[] = [], ps: PlayerEnt[] = [];
  for (let i = 0; i < n; i++) { const c = new FakeConn('c' + i); conns.push(c); game.handle(c, { c: 'join', name: '灵师' + i, pid: 'p' + i, look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); ps.push(game.players.get('p' + i)!); }
  return { game, conns, ps, p: ps[0], conn: conns[0], w: () => game.worldOf(ps[0]), cmd: (c: Cmd, i = 0) => game.handle(conns[i], conns[i].dress(c)), run: (sec: number) => { for (let i = 0; i < Math.round(sec * 20); i++) game.tick(); } };
}
