/**
 * 存档文字，以及把进度带进主屏幕应用。
 * iPhone / iPad 上，从主屏幕图标打开的网页和浏览器是两份互不相通的存储，直接打开会从头开始。
 * 办法：玩家看“添加到主屏幕”的说明时，把身份、去过的房间与最近的存档挂在网址 # 后面（不会发给服务器），图标记住的就是这个网址；图标第一次打开时取出来用。之后再打开，网址里的旧存档不会盖掉新进度。
 */
import type { GameSave } from '../../shared/types';
import type { Identity } from '../app';
import { fromHome } from '../screen';
import { been, type Been } from './been';
import { getLocal, getSave, listSaves, putSave, setLocal } from './saves';

const MAGIC = 'SR1.', gunzip = (b: Uint8Array<ArrayBuffer>) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text(), bytes = (t: string) => Uint8Array.from(atob(t), c => c.charCodeAt(0));
/** gzip + base64；没有压缩接口或迟迟不出结果时抛错 */
const zip = (o: unknown) => Promise.race([(async () => { const b = new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t); })(), new Promise<string>((_, no) => setTimeout(() => no(new Error('slow')), 6000))]);
/** 导出为文字；压不了就直接给原文，导入两种都认 */
export async function pack(s: GameSave) { try { return MAGIC + await zip(s); } catch { return JSON.stringify(s); } }
const check = (s: GameSave): GameSave => { if (s?.v !== 1 || typeof s.seed !== 'number' || !s.players || !Array.isArray(s.worlds)) throw new Error('bad'); return { ...s, name: String(s.name ?? '导入的存档').slice(0, 20) }; };
export async function unpack(t: string): Promise<GameSave> { t = t.trim(); return check(JSON.parse(t.startsWith(MAGIC) ? await gunzip(bytes(t.slice(MAGIC.length).replace(/\s/g, ''))) : t) as GameSave); }
/** 粘贴来的是不是一份（可能残缺的）存档 */
export const looksSave = (t: string) => t.trim().startsWith(MAGIC) || t.trim().startsWith('{');

const TAG = '#carry='; /** 普通存档两三万字；再大图标未必记得住 */ const LIMIT = 120e3;
interface Load { id: Identity; been: Been[]; save?: GameSave }
export async function packCarry(l: Load) { return (await zip(l)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); }
export async function readCarried(t: string): Promise<Load> {
  const l = JSON.parse(await gunzip(bytes(t.replaceAll('-', '+').replaceAll('_', '/')))) as Load; if (!/^[0-9a-f]{32}$/.test(l?.id?.token) || !Array.isArray(l.been)) throw new Error('bad'); let save: GameSave | undefined; try { save = l.save && check(l.save); } catch { /* 存档残了，身份照用 */ } return { ...l, save };
}
const put = (hash: string) => { try { history.replaceState(null, '', location.pathname + location.search + hash); return true; } catch { return false; } };
/** 挂到网址上。返回带上了哪份存档；save 为 null 表示有存档却太大、没带上，undefined 表示本来就没有 */
export async function carry(id: Identity): Promise<{ ok: boolean; save?: string | null }> {
  const l = document.querySelector<HTMLLinkElement>('link[rel=manifest]'); if (l) l.href = l.href.replace('manifest.webmanifest', 'home.webmanifest');   // 这份清单没写 start_url，图标才会记住当前网址
  try {
    const m = (await listSaves())[0], save = m && await getSave(m.id), full = await packCarry({ id, been: been(), save }); if (full.length <= LIMIT) return { ok: put(TAG + full), save: save?.name }; return { ok: put(TAG + await packCarry({ id, been: been() })), save: null };
  } catch { return { ok: false }; }
}
/** 不再需要：网址里有身份码，不能一直挂着，免得玩家把地址复制给别人 */
export const dropCarry = () => { if (location.hash.startsWith(TAG)) put(''); };
/** 启动时取出网址里带来的进度并把网址清干净。只认从主屏幕图标打开、且这边还是全新的情形；返回给玩家看的话 */
export async function takeCarried(): Promise<string> {
  if (!location.hash.startsWith(TAG)) return ''; const t = location.hash.slice(TAG.length); put(''); if (!fromHome() || getLocal('id', { token: '' }).token) return '';
  try { const l = await readCarried(t); setLocal('id', l.id); setLocal('been', l.been); const s = l.save; if (s && !(await listSaves()).length) { await putSave(s); setLocal('last', { id: s.id }); } return s ? `「${s.name}」和联机身份都带过来了。` : '联机身份和去过的房间都带过来了。'; } catch { return ''; }
}
