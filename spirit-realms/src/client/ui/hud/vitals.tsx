/** 左上：角色状态、增益、队友 */
import type { App } from '../../app';
import type { StatusId } from '../../../shared/types';
import { getWorld, SPECIES } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { STATUS_NAME } from '../../../shared/morph/compile';
import { xpToNext } from '../../../shared/formulas';
import { MAX_LV } from '../../../shared/constants';
import { cx, Sticker, tipProps } from '../kit';
import { Ico } from '../icons';
import { PlayerFace, useFace } from '../stage';
import { compact } from '../local';

/** 状态印：单字 + 颜色；bad=减益 */
export const STATUS_SEAL: Record<StatusId, [ch: string, color: string, bad?: boolean]> = {
  ultmark: ['雷', '#ffdb62', true], burn: ['燃', '#ff6b35', true], poison: ['毒', '#8fcf4b', true], bleed: ['血', '#e2483a', true], slow: ['缓', '#6fa8d8', true], root: ['缚', '#7ccf4b', true], stun: ['晕', '#e6bd63', true], frozen: ['冻', '#7fe3ff', true], sleep: ['眠', '#b58be8', true], shock: ['电', '#b98bff', true], blind: ['盲', '#7f8a8c', true], fear: ['惧', '#a06ad0', true], charm: ['惑', '#ff8fc0', true], float: ['浮', '#a9dcff', true], mark: ['绽', '#ff8f78', true], armorBreak: ['裂', '#d99a5b', true], weaken: ['弱', '#9aa79f', true], silence: ['封', '#8a8fb0', true],
  haste: ['疾', '#5fe3b0'], regen: ['春', '#7fd37a'], might: ['力', '#ff8f5a'], fortify: ['守', '#e0a63c'], focus: ['凝', '#6fb8ff'], stealth: ['隐', '#a58bd8'], lucky: ['运', '#ffe27a'], warm: ['暖', '#ffb070'], cool: ['凉', '#8fe0ff'], feather: ['轻', '#d0fbe9'], invuln: ['护', '#ffd98a'], reflect: ['震', '#d8e8ff'], rebirth: ['槃', '#ff9a5a'], overclock: ['超', '#c7b299'], farsight: ['远', '#c8f0a0'], timestop: ['停', '#cfd6da', true], wounded: ['伤', '#e2614a', true],
};
/** 随行灵兽的光环以种名为名、持续刷新：只示其在，不计时 */
const AURA = new Map(SPECIES.map(d => [d.name, d]));
const fmt = (s: number) => s >= 3600 ? '' : s >= 90 ? Math.round(s / 60) + '分' : s >= 1 ? String(Math.ceil(s)) : '';
export function Buffs({ list, max = 12 }: { list: [string, number, number?][]; max?: number }) {
  return <div class="buffs">{list.slice(0, max).map(([id, left, n]) => { const a = AURA.get(id.split('·')[0]); if (a) return <span key={id} class="buff aura" style={{ '--c': ELEMENT_INFO[a.element].color }} title={id}><b>{id[0]}</b></span>; const s = STATUS_SEAL[id as StatusId], name = STATUS_NAME[id as StatusId] ?? id; return <span key={id} class={cx('buff', s?.[2] && 'bad', left < 4 && left > 0 && 'ending')} style={{ '--c': s?.[1] ?? '#e6bd63' }} title={name}><b>{s?.[0] ?? name[0]}</b>{n && n > 1 ? <i>{n}</i> : null}<em>{fmt(left)}</em></span>; })}</div>;
}
function Gauge({ k, v, max, shield, label }: { k: string; v: number; max: number; shield?: number; label?: string }) {
  const r = Math.max(0, Math.min(1, v / (max || 1)));
  return <div class={cx('g', k)}><s style={{ transform: `scaleX(${r})` }} /><i style={{ transform: `scaleX(${r})` }} />{shield ? <u style={{ width: Math.min(100, shield / (max || 1) * 100) + '%' }} /> : null}{label && <span>{label}</span>}</div>;
}
export function Vitals({ app }: { app: App }) {
  const s = app.store, v = s.vit.value, p = s.profile.value, face = useFace(p?.look);
  if (!v || !p) return null;
  const hot = v.temp > 32, cold = v.temp < 10;
  const info = `${p.name}　${p.lv}级　经验 ${p.lv >= MAX_LV ? '已满' : p.xp + '/' + xpToNext(p.lv)}　生命 ${v.hp}/${v.maxHp}　灵力 ${v.sp}/${v.maxSp}　体力 ${v.st}/${v.maxSt}　饱食 ${v.hunger}　${Math.round(v.temp)}℃`;
  return <div class={cx('vitals', v.hp < .3 * v.maxHp && 'low')}>
    <button class="face on" disabled={!!v.attach} onClick={() => app.ui.open('role')} aria-label="角色" aria-description={info} {...tipProps(() => info)}>
      <i>{face ? <Sticker src={face} size={70} /> : p.name[0]}</i><b class="lv num">{p.lv}</b>
    </button>
    <div class="bars">
      <Gauge k="hp" v={v.hp} max={v.maxHp} shield={v.shield} />
      <b class="health num outline">{v.hp}{v.shield ? '+' + v.shield : ''}</b>
      <Gauge k="sp" v={v.sp} max={v.maxSp} />
      {v.st < v.maxSt && <Gauge k="st" v={v.st} max={v.maxSt} />}
      <div class="env">{v.hunger < 30 && <span aria-label="饱食"><Ico id="food" />{v.hunger}</span>}
        {(cold || hot) && <span class={cold ? 'cold' : ''} aria-label={hot ? '酷热' : '严寒'}><Ico id="temp" />{Math.round(v.temp)}℃</span>}</div>
    </div>
  </div>;
}
export function BuffRow({ app }: { app: App }) { const b = app.store.vit.value?.buffs; return b?.length ? <Buffs list={b} max={compact.value ? 6 : 12} /> : null; }
export function Allies({ app }: { app: App }) {
  const s = app.store, here = s.world.value?.key, w = (p: { downed?: boolean; world: string }) => p.world !== here ? 2 : p.downed ? 0 : 1;
  // 地方有限：倒地的排最前，其次是同处一地的；秘境里只列同来的人
  const l = s.party.value.filter(p => p.id !== s.you && (!s.realm.value || p.world === here)).sort((a, b) => w(a) - w(b)); if (!l.length) return null;
  return <div class="allies">{l.slice(0, compact.value ? 3 : 9).map(p => <div key={p.pid} class={cx('ally', p.downed && 'down')}><PlayerFace look={p.look ?? s.ents.get(p.id)?.v.look} /><b>{p.name}</b><i>{p.lv}</i><div class="g hp"><i style={{ transform: `scaleX(${p.hp})` }} /></div><em>{p.downed ? '倒地' : p.world === here ? '' : p.world.startsWith('realm') ? '秘境' : getWorld(p.world)?.name ?? ''}</em></div>)}</div>;
}
