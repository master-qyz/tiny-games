/** 联机失败的说法：把底层原因翻成玩家看得懂、知道下一步怎么办的话。 */
import { signal } from '@preact/signals';

/** 断开前所在（或想进）的房间，标题页据此给出「重新加入」；pw 仅留在内存里 */
export interface Lost { server: string; code: string; name: string; pw?: string; /** 口令不对，需要重新输入 */ ask: boolean }
export const lost = signal<Lost | null>(null);

const AWAY = '暂时连不上服务器，它可能正在重启，稍等片刻就好。若服务器地址是自己填的，请核对地址和端口。';
const TABLE: [RegExp, string][] = [
  [/需要口令/, '这个房间设了口令，输入后即可进入。'],
  [/来过这个房间的人太多/, '来过这个房间的人太多，已不再接收新面孔。'],
  [/无法存盘/, '服务器此刻存不了盘，开不了新房间。请过一会儿再试。'],
  [/密码错误/, '口令不对，向房主确认后再试一次。'],
  [/尝试过多/, '口令错得太多，服务器断开了连接。稍等一会儿再试。'],
  [/房间不存在/, '服务器上没有这个房间。请核对房间码，或确认填的是同一台服务器。'],
  [/连接超时|没有回应/, '服务器迟迟没有回应。确认它还在运行、与你在同一网络，再试一次。'],
  [/无法连接服务器/, AWAY],
  [/网络过慢/, '网络太慢，跟不上同伴，已被断开。进度都在服务器上，可以重新加入。'],
  [/人数已满/, '这台服务器此刻的人数已到上限，请过一会儿再来。'],
  [/同一网络的连接过多/, '你所在的网络连到这台服务器的人太多了，关掉多余的页面再试。'],
  [/正在更新/, '服务器正在更新，马上就好。进度都已保存。'],
  [/开设房间过于频繁/, '开房太勤了，请过几分钟再开。也可以先加入已有的房间。'],
  [/(请求|连接)过于频繁/, '连得太勤了，请等一分钟再试。'],
  [/存档已满/, '这台服务器存不下更多房间了，请加入已有的房间，或换一台服务器。'],
  [/正忙/, '服务器正忙，请稍等片刻再试。'],
  [/许久没有进入/, '在门口停留太久，已被断开，请重新加入。'],
  [/过于频繁/, '发送的操作太密集，被服务器断开。进度都在服务器上，可以重新加入。'],
  [/连接已断开/, '与服务器的连接断了。进度都在服务器上，网络恢复后可以重新加入。'],
  [/房间已满$/, '这台服务器开的房间已经到上限，请加入已有房间，或换一台服务器。'],
  [/存档过大/, '这份存档太大，服务器收不下。可以先以全新的天地开设。'],
  [/存档格式|存档无法载入/, '服务器读不了这份存档，两边的版本可能不同。'],
];
export const netText = (why: string) => TABLE.find(([r]) => r.test(why))?.[1] ?? why;
/** 重新加入也无济于事的情形 */
export const canRetry = (why: string) => !!why && !/房间不存在/.test(why);

/** 地址本身就不可能连上时直接说明；没有问题返回空串 */
export function badAddress(base: string): string {
  let u: URL; try { u = new URL(base); } catch { return '地址写法不对。应像 http://192.168.1.8:8787 这样，带上端口。'; }
  const self = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
  if (location.protocol === 'https:' && u.protocol === 'http:' && !self) return '本页是 https 网页，浏览器不允许它连接 http 服务器。请直接用浏览器打开服务器的地址来玩。';
  return '';
}
/** 请求发不出去时，尽量说清是哪一种 */
export function fetchFail(e: unknown, base: string): string {
  const bad = badAddress(base); if (bad) return bad; if ((e as Error)?.name === 'TimeoutError') return '服务器迟迟没有回应。确认它还在运行、与你在同一网络，再试一次。'; if (navigator.onLine === false) return '当前没有网络。';
  let framed = false; try { framed = self !== top; } catch { framed = true; }
  return framed ? '连不上服务器。游戏正嵌在别的网页里，那个网页可能不允许对外连接；请直接用浏览器打开服务器的地址来玩。' : AWAY;
}
