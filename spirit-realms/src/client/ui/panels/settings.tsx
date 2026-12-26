/** 设置：即改即存 */
import { useState } from 'preact/hooks';
import type { Signal } from '@preact/signals';
import type { App } from '../../app';
import { Btn, cx, Panel, Tabs } from '../kit';
import { savePrefs, touch, ui } from '../local';
import { bare, FullBtn } from '../full';

function Range({ label, s, min = 0, max = 1, step = 0.05, fmt = v => Math.round(v * 100) + '%', note, done }: { label: string; s: Signal<number>; min?: number; max?: number; step?: number; fmt?: (v: number) => string; note?: string; done?: () => void }) { return <label class="set"><span>{label}{note && <em>{note}</em>}</span><input type="range" min={min} max={max} step={step} value={s.value} style={{ '--v': (s.value - min) / (max - min) * 100 + '%' }} onInput={e => { s.value = +(e.target as HTMLInputElement).value; }} onChange={done} /><b>{fmt(s.value)}</b></label>; }
function Switch({ label, s, note, after }: { label: string; s: Signal<boolean>; note?: string; after?: () => void }) { return <label class="set"><span>{label}{note && <em>{note}</em>}</span><button role="switch" aria-checked={s.value} class={cx('sw', s.value && 'on1')} onClick={() => { s.value = !s.value; after?.(); }}><i /></button></label>; }
type Tab = 'view' | 'sound' | 'ctl' | 'hud';
const Q = [['low', '流畅', '手机与旧电脑'], ['mid', '均衡', '集成显卡'], ['high', '华美', '独立显卡，开启辉光']] as const;
export function SettingsBody({ app }: { app: App }) {
  const S = app.settings, [tab, set] = useState<Tab>('view'), ping = () => { app.audio.unlock(); app.audio.ui('ok'); };
  return <><Tabs<Tab> items={[['view', '画面'], ['sound', '声音'], ['ctl', '操作'], ['hud', '界面']]} value={tab} onChange={set} /><div class="sets">
    {tab === 'view' && <><div class="set q"><span>画质</span><div class="seg">{Q.map(([k, n, d]) => <button key={k} class={cx(S.quality.value === k && 'act')} aria-pressed={S.quality.value === k} onClick={() => { S.quality.value = k; }}><b>{n}</b><em>{d}</em></button>)}</div></div>{!bare() && <div class="set"><span>全屏{!touch.value && <em>也可以按 F11 或 Alt + Enter</em>}</span><FullBtn app={app} class="btn sm" /></div>}<Range label="视野" s={S.fov} min={50} max={85} step={1} fmt={v => v + '°'} /><Switch label="镜头震动" s={S.shake} note="重击与爆炸时晃动画面" /><Switch label="伤害数字" s={S.dmgNum} /></>}
    {tab === 'sound' && <><Range label="总音量" s={S.master} done={ping} /><Range label="音乐" s={S.music} done={ping} /><Range label="音效" s={S.sfx} done={ping} /></>}
    {tab === 'ctl' && <><Range label="镜头灵敏度" s={S.sens} min={0.2} max={3} step={0.05} fmt={v => v.toFixed(2)} /><Switch label="上下反转" s={S.invertY} /><Switch label="辅助瞄准" s={S.autoAim} note="准星附近的目标更易命中" /><Switch label="触屏按键" s={S.touch} note="显示摇杆与技能按钮" /></>}
    {tab === 'hud' && <><Switch label="任务追踪" s={ui.tracker} note="小地图下方的任务目标" after={savePrefs} /><Switch label="玩法指引" s={ui.coach} note="左侧的主线操作提示，按 H 切换" after={savePrefs} /><Switch label="显示帧率" s={S.showFps} /></>}
  </div></>;
}
export function SettingsPanel({ app, close }: { app: App; data?: any; close: () => void }) { return <Panel title="设置" width={620} onClose={close} right={app.playing ? <Btn sm kind="ghost" onClick={() => app.ui.open('menu')}>返回菜单</Btn> : undefined}><SettingsBody app={app} /></Panel>; }
