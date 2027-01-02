// 声音的总口。主控只认这一个：构造时拿 Game，头一次触摸里叫 unlock()，每帧画完叫一次 frame()。
// 这一帧海里出了什么事、分镜机报了什么事，都是自己去 Game 里取，不用谁来转发；只读，不改 show。
// 里头三摊：sound.ts 管海上那一套（船、线、鱼、配乐怎么换），audio/around.ts 管身边那一圈（浪墙、岸、街、别人的船），audio/cues.ts 管戏里一件一件的响动。
import type { Camera } from 'three';
import { clamp, smooth } from '../src/core/math';
import { Around, panOf, type Here } from './audio/around';
import { Cues } from './audio/cues';
import type { SeaEvent } from './api';
import { SeaSound, type Desk } from './sound';
import type { Game } from './story/game';
import type { Cue } from './story/types';

export class Audio1 {
  readonly sea = new SeaSound('silence'); private desk: Desk | null = null; private around: Around | null = null; private cues: Cues | null = null; private here: Here = { x: 0, z: 0, rx: 1, rz: 0, cut: true }; private right = { x: 1, z: 0 }; private clock = -1; private shot = -1; private power = true; private t = 0; private early = false;
  constructor(private g: Game) { this.sea.onRest = () => this.around?.rest(); }
  /** 浏览器不许网页自己出声：头一次触摸（按下、抬起都行）里叫。没人碰屏幕之前什么都听不见 */
  unlock() { this.sea.unlock(); }
  mute(v: boolean) { this.sea.mute(v); }
  /** 设置里两条：音乐、音效，各 0..1 */
  volume(music: number, fx: number) { this.sea.volume(music, fx); }
  /** 底鼓 军鼓 高频 旋律，四样这会儿多响：画面跟拍用 */
  bands(): readonly number[] | null { return this.sea.bands(); }
  /** 左手被系统抢走了：两声木响，叫他抬起来再按 */
  nudge() { this.sea.nudge(); }
  /** 额外补一声。Game 里记着的 frame() 自己会取，别再转发，不然响两遍 */
  event(e: SeaEvent) { this.sea.event(e, this.g.sea.s); } cue(c: Cue) { this.cues?.on(c, this.here, [c]); }
  /** 每帧一次，画完以后叫。paused：面板开着、手机竖过来了。规则停着没走的那几帧不会把上一帧的事再响一遍 */
  frame(rdt: number, cam: Camera, paused = false) {
    const g = this.g, S = g.show, sea = this.sea; sea.hold(paused); if (paused) { this.clock = g.clock; return; } const on = sea.live; if (on !== this.desk) { this.around?.dispose(); this.desk = on; this.around = on && new Around(on.core, sea.kit, g); this.cues = on && new Cues(on.core, sea.kit, on); this.here.cut = true; } // 来电、切后台回来，整套可能换了新的，接在上头的也得跟着换
    this.stand(cam); this.set(); const h = this.here; if (g.clock !== this.clock) { this.clock = g.clock; if (!sea.place.land) for (const e of g.sea.ev) sea.event(e, g.sea.s); for (const c of g.cues) this.cues?.on(c, h, g.cues); } if (S.power !== this.power) { this.power = S.power; this.cues?.power(S.power); }
    sea.frame(g.sea.s, rdt, this.right); if (on) this.around!.frame(h, on.core.g.now); if (on && !this.early && (this.t += rdt) > 15) { this.early = true; sea.ahead(); } h.cut = false;
  }
  /** 耳朵在哪：跟船的镜头就在船上；摆好的镜头，看哪儿就在哪儿 */
  private stand(cam: Camera) {
    const g = this.g, c = g.show.cam, h = this.here, b = g.boat, m = cam.matrixWorld.elements, l = Math.hypot(m[0]!, m[2]!) || 1; h.rx = this.right.x = m[0]! / l; h.rz = this.right.z = m[2]! / l; if (g.show.shotN !== this.shot) { this.shot = g.show.shotN; if (!g.show.ease) h.cut = true; }
    if (c.mode === 'sea') { h.x = b.x; h.z = b.z; return; } const o = c.on === 'world' ? null : c.on === 'me' ? b : g.show.props[c.on]; h.x = c.at[0] + (o ? o.x : 0); h.z = c.at[2] + (o ? o.z : 0);
  }
  /** 照 show 摆好：放哪首、音箱多远、马达开没开 */
  private set() {
    const g = this.g, S = g.show, P = this.sea.place, h = this.here, rock = !!g.sea.stand; P.tune = S.music; P.gentle = S.music === 'dawn' && g.hooked?.sp !== 'glim'; /* 小时候那几条小鱼，清早那首接着走；让小银鱼拖着跑起来，才进副歌 */
    P.land = g.still || (S.hull === 'none' && !rock); const shore = P.land && S.hull === 'none' && g.world.depth(h.x, h.z) < 0.4; P.bed = shore ? 0.3 : S.music === 'silence' ? 1.9 /* 没有歌的时候海就是主角，得听得见它 */ : 1; P.gulls = S.hour > 5.5 && S.hour < 18.5 && !S.crowd;
    P.hull = S.hull === 'none' ? 0 : 1; P.motor = S.hull === 'skiff' ? 1 : S.hull === 'oldboat' ? 0.55 * smooth(0.02, 0.25, g.boat.gas) : 0; /* 老爸那条旧木船，停下来就熄火 */ P.big = g.save.gear.motor > 0 ? 1 : 0; P.power = S.power; P.boom = S.boom === null ? null : 1 - Math.pow(clamp((S.boom - 2) / 46), 0.6); /* 说明书里记的是离音箱几米：五十米外只剩鼓，六米（站在礁石上）就差不多整首了 */ P.boomPan = S.boomAt ? panOf(h, S.boomAt[0], S.boomAt[2]) : 0;
  }
}
