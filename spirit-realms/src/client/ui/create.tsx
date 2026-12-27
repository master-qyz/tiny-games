/** 捏脸、换装和入世。编辑期间只改本地草稿，确认后再提交。 */
import './create.css';
import { useRef, useState } from 'preact/hooks';
import { identity, setIdentity, type App } from '../app';
import { putSave } from '../net/saves';
import type { GameSave } from '../../shared/types';
import { avatarOf, cleanAvatar, presets, randomAvatar, slotKeys, slots, type Avatar, type AvatarColors, type AvatarFace, type SlotKey } from '../../shared/avatar';
import { avatarIndex } from '../render/models/human/avatar-index';
import { drawFace, type FaceSpec } from '../render/models/human/avatar-face';
import { changeBody } from '../render/models/human/avatar-load';
import { Btn, Dots, ItemIcon, Num, Page, Rays, SideTab, Sticker, cx } from './kit';
import { Ico } from './icons';
import { compact, toast } from './local';
import { FACE_ZOOM, HumanStage, PiecePhoto, SuitPhoto, type Look } from './stage';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), hashSeed = (t: string) => { if (/^\d{1,9}$/.test(t)) return +t; let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return (h >>> 1) || 1; };
export const DIFF = [['悠闲', '灵兽温和，适合种田赏景'], ['行者', '推荐的游历体验'], ['险途', '敌人更强，配装更要讲究']] as const, NAMES = ['云舒', '折月', '青梧', '长离', '知微', '听澜', '拂衣', '照夜', '南枝', '归鹤'];

const tabs = ['套装', '搭配', '脸', '颜色'] as const;
type Tab = typeof tabs[number];
const labels = { h: '发型', t: '上衣', p: '下装', l: '腿饰', s: '鞋', c: '披肩', g: '护手', w: '腰饰' };
const dyes = { hair: '发色', tip: '发梢', iris: '瞳色', skin: '肤色', main: '主色', sub: '副色', trim: '点缀色' };
type Dye = keyof AvatarColors;
const palette: Record<Dye, string> = {
  hair: '262334 54405f 67393c 915339 cd7653 f6d393 c8d3e0 7999be 4b837e e587a6',
  tip: '211e42 694798 cd3f55 ff8066 f9b558 ffeada 7beaca 63c4ff b896fa ff99d3',
  iris: '422d46 996343 e6a137 e45749 ec76ab 9e67dc 4571d6 3fbdf0 19ab89 8ab951',
  skin: 'fff1e8 ffe5d9 fdd7be f3c2a2 edb391 d89f75 bd805d 9c644d 7e4e40 573534',
  main: '292843 4c63bb 0f87ad 0da593 88ba60 fdb744 f5654e c43358 ec81ae 8855c9',
  sub: 'fcf5ed fce0a6 f4aca1 e89ac0 c9b1fb b5d7ff a6e3cb 4b899c 4a4c72 29263b',
  trim: 'fffcee ffda42 f89232 ff484e ff79b7 b678ff 368cff 38ebde 94df45 261f3c',
};
const features = { eyes: ['明眸','清亮','灵动','凌厉'], brows: ['柳叶','剑眉','弯月','平眉'], mouth: ['浅笑','平静','微笑'], blush: ['无','淡粉','绯红'], mark: ['无','朱砂','飞羽','爪痕'] };
type Feature = keyof typeof features;
const featureNames = { eyes: '眼', brows: '眉', mouth: '嘴', blush: '腮红', mark: '印记' };
const sliders = { jaw: '脸型', chin: '下巴', cheek: '脸颊', nose: '鼻', ear: '耳', eyeSize: '眼大小', eyeGap: '眼距', eyeTilt: '眼角' };
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
type Edit = { a: Avatar; full?: boolean; edit: (a: Avatar, start?: Avatar) => void };
function Check() { return <i class="cr-check"><Ico id="check" /></i>; }
function Outfits({ a, edit, full }: Edit) {
  return <div class="cr-sets">{presets.map(({ id, name, av }) => {
    const on = av.b === a.b && slotKeys.every(k => a[k] === av[k]);
    const [style, body] = name.split('·');
    return <button key={id} class="cr-tile" data-suit={id} aria-label={name} aria-pressed={on} onClick={() => edit(cleanAvatar(av))}>
      <SuitPhoto av={av} full={full} /><span>{style}</span><small>{body}</small>{on && <Check />}
    </button>;
  })}</div>;
}
function Wardrobe({ a, edit }: Edit) {
  const [slot, select] = useState<SlotKey>('t');
  const items = avatarIndex[slots[slot]], optional = !['t', 'p', 's'].includes(slot);
  return <div class="cr-ward">
    <div class="cr-rail scroll">{slotKeys.map(k => <button key={k} aria-pressed={k === slot} onClick={() => select(k)}>
      <PiecePhoto id={a[k] || avatarIndex[slots[k]][0].id} body={a.b} />{labels[k]}</button>)}</div>
    <div key={slot} class="cr-pieces scroll">
      {optional && <button class="cr-tile" aria-pressed={!a[slot]} onClick={() => edit({ ...a, [slot]: 0 })}><Ico id="close" /><span>不穿</span></button>}
      {items.map(p => <button key={p.id} class="cr-tile" data-piece={p.id} aria-pressed={p.id === a[slot]} title={p.name} aria-label={p.name}
        onClick={() => edit({ ...a, [slot]: p.id })}>
        <PiecePhoto id={p.id} body={a.b} /><span>{p.name.split('·').pop()!.trim()}</span>{p.id === a[slot] && <Check />}</button>)}
    </div>
  </div>;
}

// 直接取人物表情贴图的局部，眉眼随体型变化。
const samples = new Map<string, string>();
function sample(kind: Feature, i: number, fem: boolean) {
  const key = kind + i + fem;
  if (samples.has(key)) return samples.get(key)!;
  const cv = document.createElement('canvas'); cv.width = 600; cv.height = 528;
  const spec = { fem, eyes: 0, brows: 0, mouth: 0, blush: 0, mark: 0, eyeGap: 0, eyeTilt: 0, eyeSize: 0, skin: '#ffe1cd', brow: '#3f2642', iris: '#1f9988', [kind]: i } as FaceSpec;
  drawFace(cv.getContext('2d')!, cv.width, cv.height, spec, 'open');
  const eye = fem ? -134 : -142;
  const [x, y, w, h] = kind === 'eyes' ? [60, eye - 4, 86, 61] : kind === 'brows' ? [62, eye - (fem ? 53 : 42), 97, 32]
    : kind === 'mouth' ? [0, -54, 74, 26] : kind === 'blush' ? [67, eye + 34, 49, 23]
    : i === 1 ? [0, -155, 14, 16] : i === 2 ? [86, eye + 7, 20, 19] : [55, -73, 29, 19];
  const out = document.createElement('canvas'), u = 2.4 / (fem ? 1.182 : 1.186);
  out.width = w * u; out.height = h * u;
  const g = out.getContext('2d')!;
  g.drawImage(cv, -300 - (x - w / 2) * u, -504 - (y - h / 2) * u);
  if (kind === 'mark' && i === 2 || kind === 'blush') {
    // 飞羽与眼线共用眼角，滤掉裁剪框内的眼线。腮红保持柔边。
    const data = g.getImageData(0, 0, out.width, out.height), px = data.data;
    for (let n = 0; n < px.length; n += 4) {
      if (px[n] < 180 || px[n + 1] > px[n] * .82) px[n + 3] = 0;
      else if (kind === 'blush') px[n + 3] = Math.min(255, px[n + 3] * 2);
    }
    g.putImageData(data, 0, 0);
  }
  const url = out.toDataURL(); samples.set(key, url); return url;
}
function Face({ a, edit }: Edit) {
  const start = useRef<Avatar | undefined>(undefined);
  const [feature, choose] = useState<Feature>('eyes');
  const set = (k: keyof AvatarFace, v: number, old?: Avatar) => edit({ ...a, f: { ...a.f, [k]: v } }, old);
  return <div class="cr-face">
    {compact.value && <div class="cr-types">{keys(features).map(k => <button key={k} aria-pressed={feature === k} onClick={() => choose(k)}>{featureNames[k]}</button>)}</div>}
    {(compact.value ? [feature] : keys(features)).map(k => <div key={k} class="cr-feature"><span>{featureNames[k]}</span>{features[k].map((name, i) =>
      <button key={name} title={name} aria-label={featureNames[k] + '·' + name} aria-pressed={a.f[k] === i} onClick={() => set(k, i)}>
        {name === '无' ? <Ico id="close" /> : <Sticker src={sample(k, i, a.b === 'f')} size={64} border={k === 'blush' ? 0 : 3} stroke={k === 'blush' ? 0 : .35} />}</button>)}</div>)}
    <div class="cr-sliders">{keys(sliders).map(k => <label key={k}><span>{sliders[k]}</span>
      <input type="range" aria-label={sliders[k]} min="-100" max="100" value={Math.round(a.f[k] * 100)}
        onPointerDown={() => { start.current = a; }} onLostPointerCapture={() => { start.current = undefined; }}
        onInput={e => set(k, +e.currentTarget.value / 100, start.current)} /><Num>{Math.round(a.f[k] * 100)}</Num></label>)}</div>
  </div>;
}
function Colors({ a, edit }: Edit) {
  const [key, pick] = useState<Dye>('hair'), start = useRef<Avatar | undefined>(undefined);
  const set = (v: string, old?: Avatar) => edit({ ...a, k: { ...a.k, [key]: v } }, old);
  const parts = [avatarIndex.head.find(p => p.body === a.b), ...slotKeys.map(k => avatarIndex[slots[k]].find(p => p.id === a[k]))];
  const original = (k: Dye) => {
    if (k === 'iris') return presets.find(p => p.av.t === a.t)?.av.k.iris ?? (a.b === 'f' ? '#c45139' : '#995034');
    const zones = parts.flatMap(p => p?.zones ?? []);
    return zones.find(z => (z.tint ?? z.name) === (k === 'tip' ? 'hairTip' : k) || k === 'tip' && z.name === 'tip' || z.dye === k)?.hex ?? '#fffaf0';
  };
  const color = (k: Dye) => a.k[k] || original(k);
  return <div class="cr-colors">
    <div class="cr-channels">{keys(dyes).map(k => <button key={k} aria-pressed={key === k} onClick={() => pick(k)}>
      <i style={{ background: color(k) }} />{dyes[k]}</button>)}</div>
    <div class="cr-palette">{palette[key].split(' ').map(c => <button key={c} style={{ background: '#' + c }} aria-label={dyes[key] + ' #' + c}
      aria-pressed={'#' + c === color(key)} onClick={() => set('#' + c)}>{'#' + c === color(key) && <Check />}</button>)}</div>
    <div class="cr-custom"><label><input type="color" value={color(key)} onClick={() => { start.current = a; }} onInput={e => set(e.currentTarget.value, start.current)} />自选色</label>
      <button onClick={() => set(key === 'iris' ? original(key) : '')}><Ico id="refresh" />恢复原色</button></div>
  </div>;
}
function Dice() {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><g transform="rotate(-13 12 12)"><rect x="2" y="2" width="20" height="20" rx="5" />{[[7,7],[7,17],[12,12],[17,7],[17,17]].map(([x,y]) => <circle cx={x} cy={y} r="1.8" fill="white" />)}</g></svg>;
}

interface Props {
  app: App; close: () => void; lookOnly?: boolean; current?: Look; apply?: (look: Look) => void;
  play?: (app: App, save: GameSave) => Promise<void>;
}
export function Create({ app, close, lookOnly, current, apply, play }: Props) {
  const [id] = useState(identity), [initial] = useState(() => avatarOf(current ?? id.look)), [a, set] = useState(initial);
  const [name, setName] = useState(() => id.name || NAMES[Math.floor(Math.random() * NAMES.length)]), [world, setWorld] = useState(''), [seed, setSeed] = useState(''), [diff, setDiff] = useState<1 | 2 | 3>(2);
  const [tab, select] = useState<Tab>('套装'), [zoom, setZoom] = useState(1), [next, step] = useState(false), [busy, save] = useState(false);
  const [undo, remember] = useState<Avatar | null>(null);
  const small = compact.value, last = small && next && !lookOnly, more = small && !next && !lookOnly;
  const look = { ...(current ?? id.look), av: a };
  const edit = (value: Avatar, start = a) => {
    if (JSON.stringify(a) === JSON.stringify(value)) return;
    remember(start); set(value);
  };
  const reset = () => {
    if (tab === '套装') edit(initial);
    if (tab === '搭配') edit({ ...changeBody(initial, a.b), f: a.f, k: a.k });
    if (tab === '脸') edit({ ...a, f: initial.f });
    if (tab === '颜色') edit({ ...a, k: initial.k });
  };
  const commit = async () => {
    if (more) { step(true); return; }
    if (apply) return apply(look);
    setIdentity({ ...identity(), name: name.trim().slice(0, 12), look });
    if (lookOnly) return close();
    save(true);
    try {
      const game = await import('../../sim/game');
      const s = game.newSave(uid(), world.trim().slice(0, 20) || `${name.trim()}的灵境`, seed.trim() ? hashSeed(seed.trim()) : 1 + Math.floor(Math.random() * 2147483000), diff);
      s.created = Date.now(); await putSave(s); await play!(app, s);
    } catch { toast('暂时连不上服务器，稍等片刻再点一次', 'bad'); }
    finally { save(false); }
  };
  const changeTab = (t: Tab) => {
    select(t); step(false); setZoom(t === '脸' ? FACE_ZOOM : 1); app.audio.ui('click');
  };
  const form = <div class="cr-form form">
    <label><span>名号</span><input class="input" value={name} maxLength={12} onInput={e => setName(e.currentTarget.value)} /></label>
    {!lookOnly && <>
      <label><span>天地之名</span><input class="input" value={world} maxLength={20} placeholder={`${name.trim() || '无名'}的灵境`} onInput={e => setWorld(e.currentTarget.value)} /></label>
      <label><span>天地种子</span><input class="input" value={seed} maxLength={24} placeholder="留空则随机" onInput={e => setSeed(e.currentTarget.value)} /></label>
      <div class="cr-diff"><span>难度</span>{DIFF.map(([n, d], i) => <button key={n} aria-pressed={diff === i + 1} title={d} onClick={() => setDiff((i + 1) as 1 | 2 | 3)}>{n}</button>)}</div>
      <p>{DIFF[diff - 1][1]}</p>
    </>}
  </div>;
  const tools = <div class="cr-tools">
    <button class="dice" aria-label="随机搭配" title="随缘 · 随机搭配" onClick={() => { edit(randomAvatar()); app.audio.ui('click'); }}><Dice /><span>随机搭配</span></button>
    <button aria-label="撤销一步" title="撤销一步" disabled={!undo} onClick={() => { if (undo) set(undo); remember(null); }}><Ico id="back" w={3} /><span>撤销</span></button>
    <button aria-label="重置本页" title="重置本页" onClick={reset}><Ico id="refresh" w={2.5} /><span>重置本页</span></button>
  </div>;
  const body = <div class="cr-body">{avatarIndex.body.map(p => p.body !== 'any' && <button key={p.id} aria-pressed={p.body === a.b}
    onClick={() => edit(changeBody(a, p.body === 'm' ? 'm' : 'f'))}>{p.name}</button>)}</div>;
  const left = last ? <h2>入世</h2> : tabs.map((t,i) => <SideTab key={t} active={t === tab} onClick={() => changeTab(t)}
    icon={i < 2 ? <PiecePhoto body={a.b} id={i ? a.s : a.t} /> : <ItemIcon id={i === 2 ? 'lens' : 'spiritink'} size={50} />}>{t}</SideTab>);
  const Panel = { 套装: Outfits, 搭配: Wardrobe, 脸: Face, 颜色: Colors }[tab];
  return <Page title={current ? '换装' : lookOnly ? '仪容' : '创建角色'} class={cx('create cr-page', last && 'cr-last', lookOnly && 'cr-only')} onClose={close}
    left={<>{left}{!small && <>{body}{tools}</>}</>}
    right={<>{!last && <section class="cr-edit" key={tab}>
      {!small && <h2><i />{tab}</h2>}<div class="cr-options scroll"><Panel a={a} edit={edit} full={!small && lookOnly} /></div>
    </section>}{!current && (!small || last || lookOnly) && form}</>}
    foot={<><Btn onClick={last ? () => step(false) : close}>{last ? '上一步' : '返回'}</Btn>
      <Btn kind="pri" class={more ? 'cr-next' : ''} disabled={busy || !more && !current && !name.trim()} onClick={() => void commit()}>
        <Ico id={lookOnly ? 'check' : 'speed'} />{more ? '下一步 · 入世' : lookOnly ? '就这样' : '踏入灵境'}</Btn></>}>
    <div class={cx('cr-stage figure', zoom > 1.1 && 'cr-near')}>
      <div class="cr-disc"><Rays count={34} /><Dots /></div>
      <div class="cr-floor" /><HumanStage class="cr-model st" look={look} turn={.1} zoom={zoom} onZoom={setZoom} />
      {small && !last && <>{body}{tools}</>}
      <button class="cr-zoom" onClick={() => setZoom(zoom > 1.5 ? 1 : FACE_ZOOM)}><Ico id={zoom > 1.5 ? 'unfull' : 'eye'} w={2.4} />{zoom > 1.5 ? '看全身' : '看脸'}</button>
      {!small && <span class="cr-hint"><Ico id="swap" />拖动旋转 · 滚轮缩放</span>}
    </div>
  </Page>;
}
