/** 设置：即改即存 */
import { useState } from 'preact/hooks';
import type { Signal } from '@preact/signals';
import type { App } from '../../app';
import { Btn, cx, Page, InfoRow, SideTab, ItemIcon, BeastPic, Rays, Dots } from '../kit';
import { savePrefs, touch, ui } from '../local';
import { bare, FullBtn } from '../full';

function Range({ label, s, min = 0, max = 1, step = 0.05, fmt = v => Math.round(v * 100) + '%', note, done }: { label: string; s: Signal<number>; min?: number; max?: number; step?: number; fmt?: (v: number) => string; note?: string; done?: () => void }) { return <label class="set"><span>{label}{note && <em>{note}</em>}</span><input type="range" min={min} max={max} step={step} value={s.value} style={{ '--v': (s.value - min) / (max - min) * 100 + '%' }} onInput={e => { s.value = +(e.target as HTMLInputElement).value; }} onChange={done} /><b>{fmt(s.value)}</b></label>; }
function Switch({ label, s, note, after }: { label: string; s: Signal<boolean>; note?: string; after?: () => void }) { return <label class="set"><span>{label}{note && <em>{note}</em>}</span><button role="switch" aria-checked={s.value} class={cx('sw', s.value && 'on1')} onClick={() => { s.value = !s.value; after?.(); }}><i /></button></label>; }
type Tab = 'view' | 'sound' | 'ctl' | 'hud';
const Q = [['low', '流畅', '手机与旧电脑'], ['mid', '均衡', '集成显卡'], ['high', '华美', '独立显卡，开启辉光']] as const;
export function SettingsPanel({ app, close }: { app: App; data?: any; close: () => void }) {
  const S = app.settings, [tab, set] = useState<Tab>('view'), ping = () => { app.audio.unlock(); app.audio.ui('ok'); };
  const groups: [Tab, string][] = [['view', '画面'], ['sound', '声音'], ['ctl', '操作'], ['hud', '界面']];
  const art = ['lens', 'dewdrop', 'pick1', 'crystal'];
  const summary = {
    view: ['画质', Q.find(([k]) => k === S.quality.value)?.[1], '视野', S.fov.value + '°'],
    sound: ['音乐', Math.round(S.music.value * 100) + '%', '音效', Math.round(S.sfx.value * 100) + '%'],
    ctl: ['镜头灵敏度', S.sens.value.toFixed(2), '辅助瞄准', S.autoAim.value ? '开启' : '关闭'],
    hud: ['任务卡', ui.tracker.value ? '展开' : '收成一行', '怎么做', ui.coach.value ? '显示' : '隐藏'],
  }[tab];
  return <Page title="设置" class="sh-page sh-settings" onClose={close}
    left={groups.map(([k, n], i) => <SideTab key={k} icon={<ItemIcon id={art[i]} size={48} />} active={tab === k} onClick={() => set(k)}>{n}</SideTab>)}
    right={<><div class="sh-art"><Rays /><Dots /><BeastPic sp={['galehawk','dewmoth','leafox','mossbun'][groups.findIndex(([k]) => k === tab)]} size={240} /></div>
      <h2>{groups.find(([k]) => k === tab)?.[1]}</h2><div class="sh-card"><InfoRow label={summary[0]} value={summary[1]} /><InfoRow label={summary[2]} value={summary[3]} /></div><p>设置会自动保存</p></>}
    foot={<Btn kind="pri" onClick={app.playing ? () => app.ui.open('menu') : close}>{app.playing ? '返回菜单' : '完成'}</Btn>}>
    <div class="sets" key={tab}>
    {tab === 'view' && <><div class="set q"><span>画质</span><div class="seg">{Q.map(([k, n, d]) => <button key={k} class={cx(S.quality.value === k && 'act')} aria-pressed={S.quality.value === k} onClick={() => { S.quality.value = k; }}><b>{n}</b><em>{d}</em></button>)}</div></div><div class="set q"><span>法器环绕</span><div class="seg">{([['all', '全部'], ['relic', '只留器'], ['off', '关']] as const).map(([k, n]) => <button key={k} class={cx(S.orbit.value === k && 'act')} aria-pressed={S.orbit.value === k} onClick={() => { S.orbit.value = k; }}><b>{n}</b></button>)}</div></div>{!bare() && <div class="set"><span>全屏{!touch.value && <em>也可以按 F11 或 Alt + Enter</em>}</span><FullBtn app={app} class="btn sm" /></div>}<Range label="视野" s={S.fov} min={50} max={85} step={1} fmt={v => v + '°'} /><Switch label="镜头震动" s={S.shake} note="重击与爆炸时晃动画面" /><Switch label="伤害数字" s={S.dmgNum} /></>}
    {tab === 'sound' && <><Range label="总音量" s={S.master} done={ping} /><Range label="音乐" s={S.music} done={ping} /><Range label="音效" s={S.sfx} done={ping} /></>}
    {tab === 'ctl' && <><Range label="镜头灵敏度" s={S.sens} min={0.2} max={3} step={0.05} fmt={v => v.toFixed(2)} /><Switch label="上下反转" s={S.invertY} /><Switch label="辅助瞄准" s={S.autoAim} note="准星附近的目标更易命中" /><Switch label="触屏按键" s={S.touch} note="显示摇杆与技能按钮" />{S.touch.value && <div class="set q"><span>跳跃和闪避</span><div class="seg">{([[true, '滑动攻击键', '往上滑跳，往左滑闪'], [false, '单独按键', '攻击键上方、左方各一个']] as const).map(([k, n, d]) => <button key={n} class={cx(S.swipe.value === k && 'act')} aria-pressed={S.swipe.value === k} onClick={() => { S.swipe.value = k; }}><b>{n}</b><em>{d}</em></button>)}</div></div>}{S.touch.value && <div class="set q"><span>随手物品</span><div class="seg">{([[true, '按需出现', '食药各一枚，别的用到才出'], [false, '八格快捷栏', '底部一排八格，自己摆']] as const).map(([k, n, d]) => <button key={n} class={cx(S.quick.value === k && 'act')} aria-pressed={S.quick.value === k} onClick={() => { S.quick.value = k; }}><b>{n}</b><em>{d}</em></button>)}</div></div>}{S.touch.value && <div class="set q"><span>功能按键（横屏）</span><div class="seg">{([[true, '收成一个', '点一下在左边展开，选完就收'], [false, '全部常显', '七个一直摆在屏幕底部']] as const).map(([k, n, d]) => <button key={n} class={cx(S.fan.value === k && 'act')} aria-pressed={S.fan.value === k} onClick={() => { S.fan.value = k; }}><b>{n}</b><em>{d}</em></button>)}</div></div>}</>}
    {tab === 'hud' && <><Switch label="任务卡" s={ui.tracker} note="展开显示目标与进度；关掉则收成一行" after={() => { ui.fold.value = ''; savePrefs(); }} /><Switch label="怎么做" s={ui.coach} note={`任务卡里教你下一步的那行字${touch.value ? '' : '，按 H 切换'}`} after={savePrefs} /><Switch label="显示帧率" s={S.showFps} /></>}
  </div></Page>;
}
