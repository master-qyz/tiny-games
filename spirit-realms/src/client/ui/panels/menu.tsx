/** 游戏菜单 */
import { useState } from 'preact/hooks';
import { Create } from '../create';
import type { ComponentChildren } from 'preact';
import type { App } from '../../app';
import type { PanelId } from '../../contract';
import { BeastPic, ItemIcon, Dots, confirmAsk } from '../kit';
import { bare, fullLabel, isFull, toggleFull } from '../full';
import { Ico, Key } from '../icons';
import { inviteText, inviteUrl } from '../../net/been';
import { chatOpen, copyText, lobby, net, toast, touch } from '../local';
import { clockText, shichen } from '../hud/minimap';

const TILES: [PanelId, string, string, string][] = [['array', '灵阵', 'K', '编排幻化与灵纹'], ['bag', '行囊', 'Tab', '物品与整理'], ['beasts', '灵兽囊', 'O', '灵兽与培养'], ['craft', '制作', 'C', '随身手工'], ['build', '营造', 'B', '屋舍与工坊'], ['quests', '任务', 'J', '主线与委托'], ['codex', '图鉴', 'L', '灵兽·反应·羁绊'], ['tech', '科技', 'N', '以悟性参悟'], ['map', '舆图', 'M', '地标与八界'], ['party', '队伍', 'P', '队友与邀请']];
/** 菜单里的一行。写在面板外面：放在里面会每次重画都换新按钮，按下时手底下那个已经不在了 */
const Line = ({ app, id, icon, children, onClick, red }: { app: App; id?: PanelId; icon: string; children: ComponentChildren; onClick?: () => void; red?: boolean }) => <button class={'ln' + (red ? ' red' : '')} onClick={onClick ?? (() => app.ui.open(id!))}><Ico id={icon} size={19} />{children}</button>;
export function MenuPanel({ app, close }: { app: App; data?: any; close: () => void }) {
  const s = app.store, p = s.profile.value, n = net.value, saved = s.savedAt.value, inRealm = !!s.realm.value;
  const leave = () => confirmAsk(app.trial ? '结束试玩并回到标题画面？' : inRealm ? '秘境中离开视为放弃：灵囊之物与上阵灵兽都会受损。仍要离开吗？' : s.solo ? '保存进度并回到标题画面？' : '离开房间并回到标题画面？你的角色会留在房间存档里。', () => { if (inRealm) app.send({ c: 'realm', op: 'abandon' }); app.send({ c: 'save' }); setTimeout(() => app.leave(), 200); }, '离开');
  const [dress, setDress] = useState(false);
  if (dress && p) return <Create app={app} lookOnly current={p.look} close={() => setDress(false)} apply={look => { app.send({ c: 'setLook', look }); close(); }} />;
  if (s.attaching.value) return <div class="sh-menu menu on">
    <div class="who scroll"><h2>灵兽小院</h2><div class="lines">
      <Line app={app} icon="play" onClick={close}>继续</Line>
      <Line app={app} icon="book" id="finds">摆阵发现</Line>
      <Line app={app} icon="settings" id="settings">设置</Line>
      <Line app={app} icon="back" onClick={leave}>回到标题</Line>
    </div><p class="mute">试玩不存档</p></div>
    <div class="tiles scroll"><div style={{ gridColumn: '1 / -1' }}><h2>灵兽的本事</h2>
      <p>攻击自动跟着亮的部位。点头像锁定，再点交给自动。</p>
      <p>点下方头像{!touch.value && '（1～6）'}换到手上，住下的也能叫回。</p>
      <p>走近家什轻点放进去{!touch.value && '（G）'}。敲锣叫来对手后，同一个键能附到招上。</p>
      <p>再来一次{!touch.value && '（F）'}，圈里住着灵兽的家什会接力。点搬走挪地方，金色能放，红色放不下。</p>
    </div></div></div>;
  const pics = ['lens', 'bread', 'talisman1', 'potion_hp1', 'pick1', 'paper', 'feather', 'crystal', 'dewdrop', 'berry'];
  return <div class="sh-menu menu on">
    <div class="who scroll"><button class="say" aria-label="聊天" onClick={() => { close(); chatOpen.value = true; }}><Ico id="chat" size={18} />聊天</button><h2>{s.saveName}</h2><p>{s.world.value?.def.name}　第 {s.day.value} 日　{shichen(s.time.value)} {clockText(s.time.value)}</p>
      <dl><dt>等级</dt><dd>{p?.lv}</dd><dt>灵玉</dt><dd>{p?.jade}</dd><dt>悟性</dt><dd>{p?.insight}</dd>{p?.stats?.dist ? <><dt>行程</dt><dd>{p.stats.dist >= 1000 ? (p.stats.dist / 1000).toFixed(1) + ' 里' : Math.round(p.stats.dist) + ' 步'}</dd></> : null}</dl>
      {n && <button class="code" onClick={() => void copyText(inviteText(n.server, n.code), inviteUrl(n.server, n.code) ? '邀请链接已复制，发给朋友吧' : '房间码已复制')}><span>房间码</span><b>{n.code}</b><Ico id="copy" size={16} /></button>}
      <div class="lines"><Line app={app} icon="play" onClick={close}>继续{!touch.value && <Key k="Esc" sm />}</Line><Line app={app} icon="edit" onClick={() => setDress(true)}>换装</Line><Line app={app} icon="settings" id="settings">设置</Line>{!bare() && <Line app={app} icon={isFull() ? 'unfull' : 'full'} onClick={() => void toggleFull(app)}>{fullLabel()}{!touch.value && <Key k="F11" sm />}</Line>}<Line app={app} icon="help" id="help">玩法与按键</Line>{!app.trial && s.solo && !inRealm && <Line app={app} icon="save" onClick={() => { app.send({ c: 'save' }); toast('已保存', 'good'); }}>立即存档</Line>}
        {inRealm && <Line app={app} icon="flag" red onClick={() => confirmAsk('放弃本次秘境？将失去灵囊中保险格以外的一切。', () => { app.send({ c: 'realm', op: 'abandon' }); close(); }, '放弃')}>放弃秘境</Line>}<Line app={app} icon="back" onClick={leave}>{app.trial ? '回到标题' : s.solo ? '保存并回到标题' : '离开房间'}</Line></div>
      <p class="mute">{app.trial ? '试玩不存档' : s.solo ? (saved ? `上次存档 ${new Date(saved).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : '自动存档已开启') : `延迟 ${s.ping.value} ms`}</p></div>
    <div class="tiles scroll">{TILES.map(([id, name, k, d], i) => <button key={id} style={{ '--tile': 'var(--' + ['grape2','sun2','mint2','coral2','sky2'][i%5] + ')' }} onClick={() => app.ui.open(id)}><Dots />{id === 'beasts' || id === 'party' ? <BeastPic sp={id === 'beasts' ? 'leafox' : 'mossbun'} size={122} /> : <ItemIcon id={pics[i]} size={122} />}<Ico id={id} size={28} /><b>{name}</b><span>{d}</span>{!touch.value && <Key k={k} sm />}</button>)}{lobby.value && <button onClick={() => app.ui.open('rift', lobby.value!.data)}><ItemIcon id="realmkey" size={122} /><Ico id="eye" size={28} /><b>裂门集结</b><span>还有 {lobby.value.left} 息</span></button>}</div>
  </div>;
}
