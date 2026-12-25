/** 左上：角色状态、增益、队友 */
import type { App } from '../../app';
import type { StatusId } from '../../../shared/types';
import { getWorld, SPECIES } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { STATUS_NAME } from '../../../shared/morph/compile';
import { xpToNext } from '../../../shared/formulas';
import { MAX_LV } from '../../../shared/constants';
import { cx } from '../kit';
import { Ico } from '../icons';
import { useFace } from '../stage';
import { compact } from '../local';

/** 状态印：单字 + 颜色；bad=减益 */
export const STATUS_SEAL: Record<StatusId, [ch: string, color: string, bad?: boolean]> = {
  burn: ['燃', '#ff6b35', true], poison: ['毒', '#8fcf4b', true], bleed: ['血', '#e2483a', true], slow: ['缓', '#6fa8d8', true], root: ['缚', '#7ccf4b', true], stun: ['晕', '#e6bd63', true], frozen: ['冻', '#7fe3ff', true], sleep: ['眠', '#b58be8', true], shock: ['电', '#b98bff', true], blind: ['盲', '#7f8a8c', true], fear: ['惧', '#a06ad0', true], charm: ['惑', '#ff8fc0', true], float: ['浮', '#a9dcff', true], mark: ['绽', '#ff8f78', true], armorBreak: ['裂', '#d99a5b', true], weaken: ['弱', '#9aa79f', true], silence: ['封', '#8a8fb0', true],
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
  const s = app.store, v = s.vit.value, p = s.profile.value, face = useFace(p?.look), small = compact.value; if (!v || !p) return null;
  const xp = p.lv >= MAX_LV ? 1 : p.xp / xpToNext(p.lv), hot = v.temp > 32, cold = v.temp < 10, hpr = v.hp / (v.maxHp || 1), C = 2 * Math.PI * 31;
  return <div class={cx('vitals', hpr < 0.3 && 'low')}>
    <button class="face on" onClick={() => app.ui.open('beasts')} aria-label="角色与灵兽"><svg viewBox="0 0 68 68"><circle cx="34" cy="34" r="31" class="t" /><circle cx="34" cy="34" r="31" class="x" opacity={xp > 0.01 ? 1 : 0} stroke-dasharray={`${C * xp} ${C}`} /></svg>{face ? <img src={face} alt="" draggable={false} /> : <span class="ph">{p.name[0] ?? '灵'}</span>}<b class="lv">{p.lv}</b></button>
    <div class="bars">
      {!small && <div class="nm"><b>{p.name}</b></div>}
      <Gauge k="hp" v={v.hp} max={v.maxHp} shield={v.shield} label={`${v.hp}${v.shield ? `+${v.shield}` : ''} / ${v.maxHp}`} />
      <Gauge k="sp" v={v.sp} max={v.maxSp} label={`${v.sp} / ${v.maxSp}`} />
      <Gauge k="st" v={v.st} max={v.maxSt} />
      <div class="env"><span class={cx(v.hunger < 20 && 'warn')}><Ico id="food" size={15} />{v.hunger}</span><span class={cx(hot && 'hot', cold && 'cold')}><Ico id="temp" size={15} />{Math.round(v.temp)}℃{hot ? ' 酷热' : cold ? ' 严寒' : ''}</span></div>
    </div>
  </div>;
}
export function BuffRow({ app }: { app: App }) { const b = app.store.vit.value?.buffs; return b?.length ? <Buffs list={b} max={compact.value ? 6 : 12} /> : null; }
export function Allies({ app }: { app: App }) {
  const s = app.store, here = s.world.value?.key, w = (p: { downed?: boolean; world: string }) => p.world !== here ? 2 : p.downed ? 0 : 1;
  // 地方有限：倒地的排最前，其次是同处一地的；秘境里只列同来的人
  const l = s.party.value.filter(p => p.id !== s.you && (!s.realm.value || p.world === here)).sort((a, b) => w(a) - w(b)); if (!l.length) return null;
  return <div class="allies">{l.slice(0, compact.value ? 3 : 9).map(p => <div key={p.pid} class={cx('ally', p.downed && 'down')}><b>{p.name}</b><i>{p.lv}</i><div class="g hp"><i style={{ transform: `scaleX(${p.hp})` }} /></div><em>{p.downed ? '倒地' : p.world === here ? '' : p.world.startsWith('realm') ? '秘境' : getWorld(p.world)?.name ?? ''}</em></div>)}</div>;
}
