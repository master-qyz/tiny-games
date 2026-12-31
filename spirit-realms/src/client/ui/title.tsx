/** 标题：贴纸封面、存档、入世（创建角色）、联机大厅、设置与说明。 */
import './title.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import type { App } from '../app';
import { identity, setIdentity } from '../app';
import type { RoomInfo } from '../../shared/protocol';
import type { GameSave } from '../../shared/types';
import { delSave, getLocal, getSave, listSaves, putSave, savesPersist, setLocal, type SaveMeta } from '../net/saves';
import { been, carryText, invite, readCarry, remember, takeInvite } from '../net/been';
import { looksSave, pack, unpack } from '../net/carry';
import { outdated, refresh, takeGoal, takeNews } from '../net/fresh';
import { BeastPic, ItemIcon, Dots, Rays, Page, Btn, confirmAsk, cx, Panel, promptAsk } from './kit';
import { Ico } from './icons';
import { compact, nextKey, net, notice, copyText, portrait, titleView, toast, veil } from './local';
import { badAddress, canRetry, fetchFail, lost, netText } from './neterr';
import { SettingsPanel } from './panels/settings';
import { HelpPanel } from './panels/help';
import { Create, DIFF, uid } from './create';
import { FullBtn } from './full';
import { showcase } from '../render/world/title';
import { getSpecies } from '../../shared/data';
import { ELEMENT_INFO, SLOT_INFO } from '../../shared/data/elements';

type View = 'home' | 'saves' | 'new' | 'online' | 'settings' | 'help' | 'look' | 'tour';
const ago = (t: number) => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '刚刚' : m < 60 ? `${m} 分钟前` : m < 1440 ? `${Math.floor(m / 60)} 小时前` : m < 43200 ? `${Math.floor(m / 1440)} 天前` : new Date(t).toLocaleDateString('zh-CN'); };
const played = (s: number) => s < 3600 ? `${Math.max(1, Math.round(s / 60))} 分钟` : `${(s / 3600).toFixed(1)} 小时`;
/** 载入帷幕：等第一帧世界数据到来 */
async function enter(name: string, title: string, f: () => Promise<void>) {
  veil.value = { name, title, k: nextKey(), busy: true }; notice.value = '';
  try { await f(); } catch (e) { const r = net.peek(); titleView.value = r ? 'online' : 'home'; if (r && attempt) lost.value = { ...attempt, ask: false }; veil.value = null; net.value = null; notice.value = netText((e as Error).message || '进入失败，请再试一次'); if (r) retryNext(); }
}
const play = (app: App, save: GameSave) => { app.audio.unlock(); return enter(save.name, '灵息流转，天地初开', async () => { setLocal('last', { id: save.id }); await app.startLocal(save); }); };
const LOGIN_WAIT = 12000;

const Item = ({ children, sub, onClick, main, icon }: { icon: string; children: ComponentChildren; sub?: ComponentChildren; onClick: () => void; main?: boolean }) => <button class={cx('mi', main && 'main', (icon === 'morph' || icon === 'paw') && 'trial')} onClick={onClick}><Ico id={icon} /><b>{children}</b>{sub && <span>{sub}</span>}</button>;

export function Title({ app }: { app: App }) {
  const [view, go] = useState<View>(titleView.peek()), [saves, setSaves] = useState<SaveMeta[] | null>(null), own = !app.world.showTitle, small = compact.value, tall = portrait.value;
  const reload = () => listSaves().then(l => setSaves(l.sort((a, b) => b.at - a.at)), () => setSaves([])); useEffect(() => { void reload(); app.audio.music('title'); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && view !== 'home') { e.preventDefault(); invite.value = ''; go(view === 'new' ? 'saves' : 'home'); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [view]);
  const lastId = getLocal('last', { id: '' }).id, last = saves?.find(s => s.id === lastId) ?? saves?.[0], resume = async (id: string) => { const s = await getSave(id); if (s) await play(app, s); else toast('存档读取失败', 'bad'); }, click = (v: View) => () => { app.audio.unlock(); app.audio.ui('click'); go(v); }, home = () => { app.audio.ui('close'); go('home'); void reload(); };
  const trial = (direct: boolean) => {
    app.audio.unlock();
    void enter('灵兽小院', direct ? '随便摆，看能碰出什么' : '把会下雨的露光蛾放进井里', async () => {
      await app.startLocal(null, 'attach');
      if (direct) app.send({ c: 'tourSkip' });
    });
  };
  return <div class={cx('title fw on', small && 'small', tall && 'tall', view !== 'home' && 'sub', own && 'own')} onPointerDownCapture={() => { if (performance.now() - dropAt > 3000) stopRetry(); }}>
    {view === 'home' && <>
      <div class="sh-cover"><Dots /><Rays count={24} /><CoverArt own={own} /></div>
      <header><h1 aria-label="灵幻万界" data-name="灵幻万界">灵幻<span>万界</span></h1>
        <p><Ico id="paw" />兽化兵甲　纹改乾坤<Ico id="speed" /></p></header>
    </>}
    {view === 'home' && <nav>
      {last && <Item icon="play" main sub={`${last.name}　第 ${last.day} 日　Lv.${last.lv}`} onClick={() => void resume(last.id)}>继续</Item>}
      <Item icon={last ? 'save' : 'play'} main={!last} onClick={click(saves?.length ? 'saves' : 'new')} sub={saves?.length ? `${saves.length} 份存档` : undefined}>{saves?.length ? '存档' : '开始游戏'}</Item>
      <Item icon="morph" sub="真气回满 · 不存档" onClick={() => { app.audio.unlock(); void enter('试玩变身', '灵阵已备好', () => app.startLocal(null)); }}>试玩变身</Item>
      <Item icon="paw" sub="灵兽的本事 · 不存档" onClick={() => getLocal('tour', { done: false }).done ? go('tour') : trial(false)}>试玩附身</Item>
      <Item icon="party" onClick={click('online')}>联机</Item><Item icon="settings" onClick={click('settings')}>设置</Item><Item icon="book" onClick={click('help')}>玩法与按键</Item>
    </nav>}
    {view === 'tour' && <Panel title="灵兽小院" width={440} onClose={home}>
      <div class="row"><Btn kind="pri" onClick={() => trial(true)}>直接玩</Btn><Btn onClick={() => trial(false)}>再看一遍</Btn></div>
    </Panel>}
    {view === 'home' && !own && <Show />}
    {view === 'home' && <FullBtn app={app} class="fsb" />}
    {notice.value && <div class="notice" role="alert"><span>{notice.value}{retry.value > 0 && <b>　正在自动重连（第 {retry.value} 次）……</b>}</span>{lost.value && <Btn sm onClick={() => { const l = lost.value!; notice.value = ''; if (l.ask) promptAsk(`「${l.name || l.code}」需要口令`, '', v => joinRoom(app, l.server, l.code, v, l.name)); else joinRoom(app, l.server, l.code, l.pw, l.name); }}>{lost.value.ask ? '重输口令' : '重新加入'}</Btn>}<button class="x" aria-label="知道了" onClick={() => { notice.value = ''; lost.value = null; }}><Ico id="close" size={16} /></button></div>}
    {view === 'saves' && <Saves app={app} list={saves ?? []} reload={reload} onNew={click('new')} close={home} resume={resume} />}
    {view === 'new' && <Create app={app} play={play} close={() => go(saves?.length ? 'saves' : 'home')} />}{view === 'look' && <Create app={app} lookOnly close={() => go('online')} />}
    {view === 'online' && <Online app={app} saves={saves ?? []} close={home} onLook={() => go('look')} />}{view === 'settings' && <SettingsPanel app={app} close={home} />}{view === 'help' && <HelpPanel app={app} close={home} />}
  </div>;
}

/** 首帧前先用贴纸占位，演示切换不重建菜单按钮。 */
function CoverArt({ own }: { own: boolean }) { return own || !showcase.value ? <BeastPic sp="leafox" size={450} /> : null; }

/** 背景里那只灵兽是谁、化成了什么 */
function Show() {
  const v = showcase.value, d = v && getSpecies(v.sp); if (!v || !d) return null; const f = d.forms[v.slot];
  return <div key={v.sp + v.slot} class={cx('show', v.done && 'done')} style={{ '--c': ELEMENT_INFO[d.element].color }}><BeastPic sp={v.sp} size={80} /><b>{d.name}</b><i /><span><em>{SLOT_INFO[v.slot].name}</em>{f.name}</span></div>;
}

// ───── 存档 ─────
const fileOf = (text: string, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
function Saves({ app, list, reload, onNew, close, resume }: { app: App; list: SaveMeta[]; reload: () => void; onNew: () => void; close: () => void; resume: (id: string) => Promise<void> }) {
  const [io, setIo] = useState<{ mode: 'out' | 'in'; name: string; text: string; tried?: boolean } | null>(null), [err, setErr] = useState(''), box = useRef<HTMLTextAreaElement>(null), [keep, setKeep] = useState(true), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  useEffect(() => { void savesPersist().then(setKeep); }, []);
  const out = async (m: SaveMeta) => { setIo({ mode: 'out', name: m.name, text: '' }); const s = await getSave(m.id), text = s ? await pack(s) : ''; if (!s) toast('存档读取失败', 'bad'); setIo(o => o?.mode === 'out' && o.name === m.name ? s ? { ...o, text } : null : o); },
    copy = async () => { if (!await copyText(io!.text, `已复制，共 ${io!.text.length} 字`, '浏览器不让复制，请在框里按 Ctrl+C')) { box.current?.focus(); box.current?.select(); } }, imp = async (t: string) => { if (busy) return; setErr(''); setBusy(true); try { const s = await unpack(t); s.id = uid(); await putSave(s); setIo(null); setErr(''); toast(`已导入「${s.name}」`, 'good'); reload(); } catch { setErr(looksSave(t) ? '这份存档不完整，请从头到尾重新复制一次。' : '这不是灵幻万界的存档文字。导出的文字以 SR1. 开头。'); } setBusy(false); };
  const [pick, choose] = useState(''), cur = list.find(x => x.id === pick) ?? list[0];
  if (io) return <Panel class="sh-io" title={io.mode === 'out' ? '导出存档' : '导入存档'} sub={io.mode === 'out' ? io.name : undefined} width={620} onClose={() => { setIo(null); setErr(''); }}><div class="col io">
    <p class="mute">{io.mode === 'out' ? '复制下面整段文字，存到备忘录或发给自己；换设备后点「导入存档」粘贴即可继续。' : '在框里粘贴导出的存档文字，或选择存档文件。'}</p><textarea ref={box} class="input" rows={8} spellcheck={false} placeholder={io.mode === 'in' ? 'SR1.……' : '正在整理存档……'} readOnly={io.mode === 'out'} value={io.text} onFocus={e => io.mode === 'out' && (e.target as HTMLTextAreaElement).select()} onInput={e => { setErr(''); setIo({ ...io, text: (e.target as HTMLTextAreaElement).value }); }} />{err && <p class="bad">{err}</p>}
    <div class="row wrap">{io.mode === 'out' ? <><Btn kind="pri" disabled={!io.text} onClick={() => void copy()}><Ico id="copy" size={16} /> 复制文字</Btn><Btn disabled={!io.text} onClick={() => { try { fileOf(io.text, `灵幻万界-${io.name}.txt`); } catch { /* 沙盒内不可下载 */ } setIo({ ...io, tried: true }); }}><Ico id="download" size={16} /> 存为文件</Btn>{io.tried && <span class="mute">没有弹出下载？当前网页不允许存文件，请改用「复制文字」。</span>}</> : <><Btn kind="pri" disabled={!io.text.trim() || busy} onClick={() => void imp(io.text)}>{busy ? '正在读取……' : '导入'}</Btn><Btn onClick={() => file.current?.click()}><Ico id="upload" size={16} /> 选择文件</Btn><input ref={file} type="file" accept=".txt,.json" hidden onChange={e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void f.text().then(imp); }} /></>}</div></div></Panel>;
  return <Page title="存档" class="sh-page sh-saves" onClose={close}
    left={<><Btn onClick={onNew}><Ico id="plus" />新的旅程</Btn><Btn onClick={() => setIo({ mode: 'in', name: '', text: '' })}><Ico id="upload" />导入存档</Btn></>}
    right={<><div class="sh-art"><Rays /><Dots /><ItemIcon id="worldseed" size={240} /></div>{cur && <><h2>{cur.name}</h2><p class="sh-card">第 {cur.day} 日　Lv.{cur.lv}　已开 {cur.worlds} 界<br />游历 {played(cur.played)}</p></>}</>}
    foot={cur && <><Btn kind="pri" onClick={() => void resume(cur.id)}>继续</Btn><div class="ops"><Btn sm onClick={() => void out(cur)}>导出</Btn><Btn sm onClick={() => promptAsk('存档名称', cur.name, v => { if (v) void getSave(cur.id).then(async g => { if (g) { g.name = v.slice(0, 20); await putSave(g); reload(); } }); })}>改名</Btn><Btn sm kind="red" onClick={() => confirmAsk(`删除「${cur.name}」？此举无法撤回。`, () => void delSave(cur.id).then(reload), '删除')}>删除</Btn></div></>}>
    {!keep && <p class="keep">这个浏览器不让本页保存数据，关掉页面进度就没了。离开前请点「导出」把存档文字复制走。</p>}
    <div class="saves">{list.map(s => <div key={s.id} class="sv"><button class={cx('go sh-row', cur.id === s.id && 'act')} onClick={() => choose(s.id)} onDblClick={() => void resume(s.id)}>
      <ItemIcon id="crystal" size={70} /><span class="grow"><b>{s.name}</b><small>第 {s.day} 日　Lv.{s.lv}　已开 {s.worlds} 界</small></span><small>{ago(s.at)}</small></button></div>)}
      {!list.length && <p class="mute">还没有存档。</p>}</div></Page>;
}



// ───── 联机 ─────
const norm = (s: string) => { s = s.trim().replace(/\/+$/, ''); return s && !/^https?:\/\//.test(s) ? 'http://' + s : s; }, baseOf = (s: string) => norm(s) || (location.protocol.startsWith('http') ? location.origin : 'http://localhost:8787');
/** 房间记录里的服务器标识：本站为空串 */
const siteOf = (s: string) => s.trim() ? baseOf(s) : '';
/** 进入房间；失败或断线后标题页可凭 lost 重来 */
function joinRoom(app: App, server: string, code: string, pw?: string, name = '') {
  app.audio.unlock(); const bad = badAddress(server || baseOf('')); if (bad) { notice.value = bad; return; } app.leave(); lost.value = null;   // 先离开手上的世界：离开时会清掉联机状态，不能等到进房途中
  void enter(name || code, '循着灵息，前往同一片天地', async () => {
    net.value = { server, code, name }; attempt = { server, code, name, pw, ask: false }; if (!server && !__SINGLE__ && await outdated() && refresh({ code, name, ask: !!pw })) return new Promise<void>(() => {}); await app.joinRemote(server, code, pw || undefined); const mine = attempt; setTimeout(() => { if (veil.value?.busy && attempt === mine) { app.leave('服务器没有回应'); veil.value = null; } }, LOGIN_WAIT); });
}
let attempt: import('./neterr').Lost | null = null;
/** 意外断线后自动重进，间隔渐长；玩家在标题上动手，或次数用尽即停。0=未在重试 */
const GAPS = [1200, 3000, 6000, 10000, 15000, 20000], TRIES = 30, retry = signal(0); /** 掉线的时刻：战斗中正连点着的手不算「动手取消」 */ let dropAt = -1e9; let retryApp: App | null = null, retryT: ReturnType<typeof setTimeout> | undefined;
export const stopRetry = () => { clearTimeout(retryT); retry.value = 0; retryApp = null; };
/** 正在自动重连：此时遇上满员也接着试，因为占着名额的多半是自己那条还没清掉的旧连接 */
export const retrying = () => retry.peek() > 0;
/** 掉线（而非被请出、口令不对等）时由界面总装调用；进入世界后 stopRetry 归零 */
export function rejoinSoon(app: App) { if (!retry.peek()) dropAt = performance.now(); retryApp = app; retryNext(); }
function retryNext() {
  const app = retryApp, l = lost.peek(), n = retry.peek(); clearTimeout(retryT); if (!app) return; if (!l || l.ask || n >= TRIES) return stopRetry();
  retry.value = n + 1; retryT = setTimeout(() => { if (lost.peek() === l && !app.playing) joinRoom(app, l.server, l.code, l.pw, l.name); else stopRetry(); }, GAPS[Math.min(n, GAPS.length - 1)]);
}
/** 因服务器更新而刷新过页面：接着去刚才的房间；从邀请链接打开：填好房间码等玩家报上名号 */
export function resumeAfterUpdate(app: App) {
  const g = takeGoal(), to = __SINGLE__ ? '' : takeInvite(); if (!g && to) { setLocal('net', { server: '', code: to }); titleView.value = 'online'; invite.value = to; } if (!g) { if (takeNews()) notice.value = '游戏已更新到新版本，请再点一次。'; return; } titleView.value = 'online'; if (!g.ask) return joinRoom(app, '', g.code, undefined, g.name);
  lost.value = { server: '', code: g.code, name: g.name, ask: true }; notice.value = '游戏已更新到新版本，重输口令即可回到刚才的房间。';
}
/** 离开房间时记下去处；why 为空表示自己离开 */
export const leftRoom = (why: string, was: { code: string; name: string } | null) => { lost.value = why && was && canRetry(why) && attempt ? { ...attempt, code: was.code || attempt.code, name: was.name || attempt.name, ask: /密码错误|尝试过多|需要口令/.test(why) } : null; };
async function api<T>(server: string, body?: unknown, codes: string[] = []): Promise<T> {
  const base = baseOf(server), bad = badAddress(base); if (bad) throw new Error(bad);
  let r: Response; try { r = await fetch(base + '/api/rooms' + (codes.length ? '?codes=' + codes.join() : ''), { signal: AbortSignal.timeout(body ? 35e3 : 9000), ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) }); } catch (e) { throw new Error(fetchFail(e, base)); }
  const t = await r.text(); let j: any; try { j = JSON.parse(t); } catch { /* 网关的报错页 */ } if (r.status >= 502 && typeof j?.error !== 'string') throw new Error(netText('无法连接服务器')); if (!j) throw new Error('这个地址上没有灵幻万界的服务器'); if (!r.ok) throw new Error(netText(j.error ?? '服务器拒绝了请求')); return j as T;
}
function Online({ app, saves, close, onLook }: { app: App; saves: SaveMeta[]; close: () => void; onLook: () => void }) {
  const pref = getLocal('net', { server: '', code: '' }), [server, setServer] = useState(pref.server), [rooms, setRooms] = useState<RoomInfo[] | null>(null), [err, setErr] = useState(''), [miss, setMiss] = useState(''), [busy, setBusy] = useState(false), [code, setCode] = useState(pref.code), [mk, setMk] = useState(false), [mkErr, setMkErr] = useState(''), id = identity(), [name, setName] = useState(id.name || '无名灵师');
  const [f, setF] = useState({ name: '', password: '', difficulty: 2, pvp: false, save: '', open: false }), ask4 = (sv: string) => api<{ rooms: RoomInfo[] }>(sv, undefined, been(siteOf(sv)).map(b => b.code)), load = async (sv = server) => { setBusy(true); setErr(''); try { const r = await ask4(sv); setRooms(r.rooms); } catch (e) { setRooms(null); setErr((e as Error).message); } setBusy(false); };
  /** 面板已经关掉：迟来的结果不能再把人拉走 */ const gone = useRef(false);
  useEffect(() => () => { gone.current = true; }, []); useEffect(() => { if (__SINGLE__ && !pref.server) return; void load(); const t = setInterval(() => { if (!document.hidden) void ask4(srv.current).then(r => { setRooms(r.rooms); setErr(''); }, () => {}); }, 6000); return () => clearInterval(t); }, []); const srv = useRef(server); srv.current = server;
  const join = (c: string, pw?: string, nm = '') => { if (gone.current) return; setIdentity({ ...identity(), name: name.trim().slice(0, 12) || '无名灵师' }); setLocal('net', { server, code: c }); joinRoom(app, siteOf(server), c, pw, nm); };
  const useCode = () => promptAsk('粘贴先前复制的身份码，整段贴进来就行。这个浏览器现在的角色会被换掉，还要用的话先复制它的身份码。', '', v => { const c = readCarry(v); if (!c) return toast('没有认出身份码。它是 32 位的数字与字母，请把当时复制的整段贴进来', 'bad'); setIdentity({ ...identity(), token: c.token }); for (const code of [...c.rooms].reverse()) remember({ server: siteOf(server), code, name: code }); if (c.rooms.length) void load(); toast(c.rooms.length ? '身份已换好，从「去过的」里进房间就能见到那个角色' : '身份已换好，再用房间码进入原来的房间，就能见到那个角色', 'good'); }, 400);
  const ask = (r: RoomInfo) => r.locked ? promptAsk(`「${r.name}」需要口令`, '', v => join(r.code, v, r.name)) : join(r.code, undefined, r.name), byCode = async (to = code) => { const c = to.trim().toUpperCase(); setMiss(''); setBusy(true); try { const r = (await api<{ rooms: RoomInfo[] }>(server, undefined, [c])).rooms.find(x => x.code === c); if (r) ask(r); else setMiss(`这台服务器上没有房间 ${c}，请核对房间码。`); } catch (e) { setMiss((e as Error).message); } setBusy(false); };
  const create = async () => { setBusy(true); setMkErr(''); try { const s = f.save ? await getSave(f.save) : undefined, r = await api<{ code: string }>(server, { name: f.name.trim() || `${name}的小队`, password: f.password, difficulty: f.difficulty, pvp: f.pvp, save: s, token: identity().token, listed: f.open }), nm = f.name.trim() || `${name}的小队`; if (gone.current) { remember({ server: siteOf(server), code: r.code, name: nm }); toast(`房间开好了，房间码 ${r.code}，在「联机」里的「去过的」能找到`, 'good'); } else join(r.code, f.password, nm); } catch (e) { setMkErr((e as Error).message); } setBusy(false); }, start = () => f.open && !f.password && f.save ? confirmAsk('这份存档会开成公开房间，任何陌生人都能进来，也能拆掉建筑、拿走箱子里的东西。确定不设口令吗？', () => void create(), '就这样开') : void create();
  const mine = new Set(been(siteOf(server)).map(b => b.code)), hall = rooms?.filter(r => !mine.has(r.code)), old = rooms?.filter(r => mine.has(r.code)), Room = ({ r }: { r: RoomInfo }) => <button class="rm1 sh-row" onClick={() => ask(r)} disabled={r.players >= r.max}><ItemIcon id={r.locked ? 'realmkey' : 'crystal'} size={52} /><b>{r.name}</b><span>第 {r.day} 日</span><u>{r.code}</u><em class={cx(r.players > 0 && 'live')}>{r.players}/{r.max}</em>{r.locked && <Ico id="lock" size={15} />}</button>;
  return <Page title="联机" class="sh-page online" onClose={() => { invite.value = ''; close(); }}
    chips={<><FullBtn app={app} class="btn sm" /><Btn sm onClick={onLook}>仪容</Btn></>}
    left={<><div class="idn"><p class="mute">联机角色认的是这个浏览器：换浏览器、换设备或清除网站数据，都会变成新角色。先复制身份码存好（会附上去过的房间码），到新地方填入就能找回。</p><Btn sm onClick={() => void copyText(carryText(identity().token, siteOf(server)), '身份码与去过的房间码已复制，请自己存好。别发给别人，谁拿到都能用你的角色')}>复制身份码</Btn><Btn sm onClick={useCode}>填入身份码</Btn></div></>}
    foot={mk && <div class="row sh-host"><Btn onClick={() => { setMk(false); setMkErr(''); }}>返回</Btn><Btn kind="pri" disabled={busy || !rooms} onClick={start}>{busy ? '开设中' : '开设并进入'}</Btn></div>}
    right={<div class="lob" key={String(mk)}>
      {!mk && <div class="sh-art"><Rays /><Dots /><BeastPic sp="mossbun" size={240} /></div>}
      <section>{!mk ? <><h4>凭房间码加入</h4><div class="row"><input class="input codein" value={code} maxLength={5} placeholder="房间码" onInput={e => { setCode((e.target as HTMLInputElement).value.toUpperCase()); setMiss(''); }} onKeyDown={e => { if (e.key === 'Enter' && code.trim().length === 5) void byCode(); }} /><Btn kind="pri" disabled={busy || code.trim().length !== 5} onClick={() => void byCode()}>加入</Btn></div>{miss && !invite.value && <p class="bad">{miss}</p>}<h4>自己开一间</h4><p class="mute">房间存于服务器，成员散去后仍会保留，凭房间码就能回来。太久没人来的可能会被清理。</p><Btn onClick={() => setMk(true)}>开设房间</Btn></>
        : <><h4>开设房间</h4><label class="sh-field"><span>房名</span><input class="input" value={f.name} maxLength={20} placeholder={`${name}的小队`} onInput={e => setF({ ...f, name: (e.target as HTMLInputElement).value })} /></label><label class="sh-field"><span>口令</span><input class="input" value={f.password} maxLength={32} placeholder="可以不设" onInput={e => setF({ ...f, password: (e.target as HTMLInputElement).value })} /></label>
          <div class="sh-field"><span>谁能进</span><div><div class="seg">{([['凭房间码', false], ['公开', true]] as const).map(([n, o]) => <button key={n} class={cx(f.open === o && 'act')} aria-pressed={f.open === o} onClick={() => setF({ ...f, open: o })}>{n}</button>)}</div><p class="mute">{f.open ? '有人在时会列进大厅，陌生人也能进来，并能拆建筑、开箱子。介意就设个口令。' : '不在大厅列出，把房间码或邀请链接发给朋友就能进。'}</p></div></div>
          <label class="sh-field"><span>天地</span><select class="input" value={f.save} onChange={e => setF({ ...f, save: (e.target as HTMLSelectElement).value })}><option value="">全新的天地</option>{saves.map(s => <option key={s.id} value={s.id}>以存档「{s.name}」开设（第 {s.day} 日）</option>)}</select></label>
          {!f.save && <div class="sh-field"><span>难度</span><div class="seg">{DIFF.map(([n], i) => <button key={n} class={cx(f.difficulty === i + 1 && 'act')} aria-pressed={f.difficulty === i + 1} onClick={() => setF({ ...f, difficulty: i + 1 })}>{n}</button>)}</div></div>}<label class="set"><span>允许切磋<em>队友之间可以互相伤害</em></span><button role="switch" aria-checked={f.pvp} class={cx('sw', f.pvp && 'on1')} onClick={() => setF({ ...f, pvp: !f.pvp })}><i /></button></label>{mkErr && <p class="bad" role="alert">{mkErr}</p>}</>}</section>
    </div>}>
    {__SINGLE__ && <div class="tipbox"><h4>这是单文件试玩版</h4><p>它自身不带服务器。想与朋友同游，请在一台电脑上运行服务器版：安装 Node 后在项目目录执行 <code>npm install</code> 与 <code>npm run serve</code>，然后让大家用浏览器打开终端里显示的地址；或在下方填入已有服务器的地址。详见项目 README 的联机一节。</p></div>}
    <div class="srv"><label class="sh-field"><span>名号</span><input class="input" value={name} maxLength={12} onInput={e => setName((e.target as HTMLInputElement).value)} /></label><label class="sh-field grow"><span>服务器地址</span><input class="input" value={server} placeholder={location.protocol.startsWith('http') ? `留空即为本站 ${location.host}` : 'http://192.168.1.8:8787'} onInput={e => setServer((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') void load(); }} /></label><Btn onClick={() => { setLocal('net', { server, code }); void load(); }} disabled={busy}>{busy ? '连接中' : '刷新'}</Btn></div>
    {invite.value && <div class="tipbox inv"><p>朋友邀你前往房间 <b>{invite.value}</b>。填好名号就可以进去了。</p><Btn kind="pri" disabled={busy} onClick={() => void byCode(invite.value)}>加入</Btn>{miss && <p class="bad">{miss}</p>}</div>}
    <section><h4>房间</h4><div class="rooms scroll">{err && <div class="empty"><p>{err}</p><Btn sm onClick={() => void load()}>重试</Btn></div>}{!!old?.length && <><h5>去过的</h5>{old.map(r => <Room key={r.code} r={r} />)}</>}{hall && !err && <>{!!old?.length && <h5>大厅</h5>}{hall.map(r => <Room key={r.code} r={r} />)}{!hall.length && <div class="empty"><p>大厅里此刻没有公开的房间。可以自己开一间，或凭房间码加入朋友的。</p></div>}</>}{!rooms && !err && <div class="empty"><p>{busy ? '正在寻访……' : '填写服务器地址后点「刷新」。'}</p></div>}</div></section>
  </Page>;
}
