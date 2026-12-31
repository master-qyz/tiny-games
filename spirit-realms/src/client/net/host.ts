/** 单机模拟宿主：Worker 与主线程共用。固定步长推进，落后过多时丢弃积压。 */
import type { UltStyle } from '../../shared/data/ult-styles';
import { attachTrial } from './attach-trial';
import { trialGame, switchStyle } from './trial';
import { Game } from '../../sim/game';
import type { Cmd, SMsg } from '../../shared/protocol';
import type { GameSave } from '../../shared/types';
import { DT } from '../../shared/constants';
export type HostIn = { t: 'style'; choice?: UltStyle } | { t: 'start'; save: GameSave | null; mode?: 'attach' } | { t: 'cmd'; c: Cmd } | { t: 'pause'; on: boolean } | { t: 'stop' };
export type HostOut = { t: 'ready' } | { t: 'msgs'; ms: SMsg[] } | { t: 'save'; save: GameSave } | { t: 'err'; e: string } | { t: 'bye' };
export class SimHost {
  private game?: Game; private timer?: ReturnType<typeof setInterval>; private acc = 0; private last = 0; private paused = false; private errText = ''; private errAt = 0;
  private conn = { id: 'local', remote: false, send: (ms: unknown[]) => this.out({ t: 'msgs', ms: ms as SMsg[] }), close: () => {} };
  constructor(private out: (o: HostOut) => void) {}
  recv(m: HostIn) {
    try {
      if (m.t === 'start') {
        this.game = m.mode === 'attach' ? attachTrial() : m.save === null ? trialGame() : new Game(m.save, { solo: true, cheats: true, onSave: s => this.out({ t: 'save', save: s }) }); this.last = performance.now(); this.timer = setInterval(() => this.step(), 1000 * DT / 2);
      } else if (m.t === 'cmd') this.game?.handle(this.conn, m.c);
      else if (m.t === 'style' && this.game && !this.game.opts.attach) switchStyle(this.game, m.choice);
      else if (m.t === 'pause') { this.paused = m.on; this.last = performance.now(); }
      else if (m.t === 'stop') { clearInterval(this.timer); this.game?.saveNow(); this.game = undefined; }
    } catch (e) { this.out({ t: 'err', e: String((e as Error).stack ?? e) }); }
    if (m.t === 'stop') this.out({ t: 'bye' });
  }
  private step() {
    const n = performance.now(); if (this.paused || !this.game) { this.last = n; return; }
    this.acc = Math.min(this.acc + (n - this.last) / 1000, DT * 6); this.last = n;
    while (this.acc >= DT) { this.acc -= DT; try { this.game.tick(); } catch (e) { this.fault(e); } }
  }
  /** 同一处逐帧报错只每 10 秒转发一次：世界照常推进，不必每秒刷二十条 */
  private fault(e: unknown) { const t = String((e as Error).stack ?? e), n = performance.now(); if (t === this.errText && n - this.errAt < 1e4) return; this.errText = t; this.errAt = n; this.out({ t: 'err', e: t }); }
}
