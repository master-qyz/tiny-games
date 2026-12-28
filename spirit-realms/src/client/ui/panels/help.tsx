/** 玩法与按键：标题画面与游戏内共用 */
import { useState } from 'preact/hooks';
import type { App } from '../../app';
import type { Element } from '../../../shared/types';
import { ELEMENTS } from '../../../shared/types';
import { REACTIONS } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { inkTint, Btn, cx, Page, SideTab, ItemIcon, tipProps } from '../kit';
import { Key, Keyed } from '../icons';
import { fanOn } from '../hud/handy';
import { phone, touch } from '../local';

const ACT: [string, string][] = [['W A S D', '移动'], ['鼠标', '转动镜头；滚轮拉近拉远'], ['空格', '跳跃；羽翼幻技可滑翔'], ['Shift', '点按闪避（有短暂无敌），按住疾跑'], ['左键', '普攻；对着树、矿、草、田时自动换上斧、镐、镰、锄、壶干活（按住连着挥，采完松开再按下一处）；快捷栏选中物品时改为使用'], ['右键', '兵位幻技'], ['Q', '甲位幻技'], ['E', '翼位幻技'], ['R', '器位幻技'], ['Z', '合体技（激活带合体技的羁绊后）'], ['V', '真身幻化（真气满时）'], ['X', '切换阵谱'], ['F', '交互；提示有两项时，长按执行第二项'], ['T', '轻点：对准眼前打残的灵兽投出契符；按住：自己瞄准，松开投出'], ['G', '随行灵兽指令：跟随、迎敌、采集、驻守'], ['中键', '锁定或解除锁定目标'], ['Y', '把准星所指标给队友看'], ['U', '表情，再按数字选一个'], ['1 - 8', '快捷栏；再按一次收起'], ['Alt 滚轮', '滚动选择快捷栏']];
const UI: [string, string][] = [['Tab', '行囊'], ['I', '角色：各项属性与来源'], ['K', '灵阵'], ['O', '灵兽囊'], ['C', '制作'], ['B', '营造'], ['J', '任务'], ['L', '图鉴'], ['N', '科技'], ['M', '舆图'], ['P', '队伍'], ['H', '任务卡里的「怎么做」'], ['Enter', '聊天'], ['F11', '全屏；也可以按 Alt + Enter'], ['Esc', '关闭界面或打开菜单']];
/** slide：跳与闪并在攻击键上（默认）；否则各有一个键 */
const TOUCH = (slide: boolean, quick: boolean, fan: boolean): [string, string][] => [['左上头像', '打开角色：攻击、生命等属性，点哪项都能看到是谁给的'], ['左下摇杆', '移动；推到外圈即疾跑'], ['拖动画面', '转动镜头；双指缩放'], ['攻击键', '右下最大的键：点一下或按住都是普攻；对着树、矿、草、田时自动换上工具，键上的图标就是按下去会做的事；手里拿着种子一类的东西时改为使用它'],
  ...(slide ? [['往上滑', '按住攻击键往上滑是跳；滑住不放，有羽翼幻技时可以滑翔'], ['往左滑', '按住攻击键往左滑是闪避，有短暂无敌。手指收回中间就能再滑一次，不必抬手'], ['换成单独的键', '「设置 › 操作」里可以把跳跃、闪避换成两个单独的键']] : [['跃、闪', '跃在攻击键上方，闪在左方；想省地方，「设置 › 操作」里可以改成在攻击键上滑动']]) as [string, string][],
  ['交互钮', '走近人物、资源或箱子时，出现在攻击键左下，最大的黄钮是主动作'], ['收服', '灵兽打残后出现在攻击键左上，点一下就投出契符；百分数是成功率，下面是所用契符与余量'], ['四枚环键', '绕着攻击键：兵、甲、翼、器幻技，长按图标无须瞄准。带锁的写着几级开启，带加号的是空位，点一下就去灵阵放灵兽'], ['阵眼键', '在环键外侧，放了灵兽就显示真气攒了多少；攒满发光时点一下化出真身'], ['合体技', '激活带合体技的羁绊、灵力也够时出现'], ['点按目标', '锁定敌人；点按可交互物直接互动'],
  ...(quick ? [['食物键、药物键', '在攻击键左边，点一下就用，会自己挑合适的；饿了、血少时会亮起来。长按展开，滑到想要的那样松手就换成它'], ['种子键', '站在田边才出现，点一下拿出种子，攻击键就成了翻地、播种、浇水；再点一下收起'], ['换成八格', '想把东西全摆出来，「设置 › 操作」里可以换回八格快捷栏']] : [['快捷栏', '屏幕底部八个方格，点一下把东西拿在手上，再按攻击键使用；再点一下收起。「设置 › 操作」里可以换成按需出现的小键']]) as [string, string][],
  ['彩色贴纸', (fan ? '横屏时收成一个「功能」，点一下在左边展开（「设置 › 操作」里可以改成一直摆着）。' : '功能键。') + '能打开的界面有角色、行囊、制作、营造、灵阵、灵兽；任务、图鉴等在「更多」里。灵阵上的红点数字是新开的位置'], ['全屏', '标题右上角、小地图旁，或「更多」里'], ['聊天', phone.value ? '在「更多」里（联机时左下角也有）：发言、做表情、给队友标记画面中心' : '发言、做表情、给队友标记画面中心'], ['任务卡', '左上角：眼下的目标和这一步怎么做，点标题行收起或展开']];
const Keys = ({ l }: { l: [string, string][] }) => <dl class="keys">{l.map(([k, t]) => <div key={k}><dt>{k.length > 6 && !/[a-z ]/i.test(k) || touch.value ? <b>{k}</b> : k === 'W A S D' ? k.split(' ').map(x => <Key key={x} k={x} />) : <Key k={k} />}</dt><dd>{t}</dd></div>)}</dl>;
/** 九元素两两相遇表 */
function Matrix({ app }: { app: App }) {
  const seen = app.playing ? app.store.codex.value.reactions : [], all = !app.playing, by = new Map(REACTIONS.map(r => [[...r.pair].sort().join('+'), r]));
  const cell = (a: Element, b: Element) => { const r = by.get([a, b].sort().join('+')), k = r && (all || seen.includes(r.id)); return <td key={b} class={cx(!r && 'no', !k && 'dim')} style={r && k ? { color: inkTint(r.color) } : undefined} {...(r && k ? tipProps(() => <div><h4 style={{ color: inkTint(r.color) }}>{r.name}</h4>{r.desc}<div class="mute" style={{ marginTop: 4 }}>生活：{r.life}</div></div>) : {})}>{r ? k ? r.name : '未见' : ''}</td>; };
  return <div class="scroll"><table class="mx"><thead><tr><th />{ELEMENTS.map(e => <th key={e} style={{ color: inkTint(ELEMENT_INFO[e].color) }}>{ELEMENT_INFO[e].name}</th>)}</tr></thead><tbody>{ELEMENTS.map((a, i) => <tr key={a}><th style={{ color: inkTint(ELEMENT_INFO[a].color) }}>{ELEMENT_INFO[a].name}</th>{ELEMENTS.map((b, j) => j < i ? <td key={b} class="no" /> : cell(a, b))}</tr>)}</tbody></table></div>;
}
type Tab = 'keys' | 'array' | 'react' | 'home' | 'realm';
export function HelpPanel({ app, close }: { app: App; data?: any; close: () => void }) {
  const [tab, set] = useState<Tab>('keys');
  const groups: [Tab, string][] = [['keys', '按键'], ['array', '幻化灵阵'], ['react', '元素反应'], ['home', '家园耕作'], ['realm', '秘境撤离']];
  const art = ['paper', 'talisman1', 'crystal', 'radish', 'realmkey'];
  return <Page title="玩法与按键" class="sh-page sh-help" onClose={close}
    left={groups.map(([k, n], i) => <SideTab key={k} icon={<ItemIcon id={art[i]} size={48} />} active={tab === k} onClick={() => set(k)}>{n}</SideTab>)}
    chips={app.playing && <Btn onClick={() => app.ui.open('menu')}>返回菜单</Btn>}>
    <div class="help" key={tab}>
    {tab === 'keys' && (touch.value ? <Keys l={TOUCH(app.settings.swipe.value, app.settings.quick.value, fanOn(app))} /> : <div class="two"><Keys l={ACT} /><Keys l={UI} /></div>)}
    {tab === 'array' && <><p>结契的灵兽不只是随从。把它放进灵阵，它就化作你的装备；放在不同阵位，会得到四件完全不同的东西。</p>
      <dl class="defs"><dt>兵</dt><dd>决定普攻的兵器与招式，并给一道攻伐幻技。</dd><dt>翼</dt><dd>疾行、升空、瞬移、滑翔一类的身法。</dd><dt>器</dt><dd>法器与场域：召唤、结界、聚怪、增益。</dd><dt>甲</dt><dd>护身与反制，也决定你能否耐热耐寒。</dd><dt>纹</dt><dd>四枚灵纹嵌在两件装备之间，同时改写相邻两道幻技：变多、变大、分裂、留痕、换元素……</dd><dt>眼</dt><dd>阵眼灵兽积攒真气，满时可化其真身。</dd><dt>随</dt><dd>两只随行灵兽以本相同行，助战、采集。</dd></dl>
      <p>同元素、同族群、特定搭档都会引发羁绊共鸣，有些还附带合体技。没有哪只灵兽是没用的：弱小者往往有最好的灵纹。</p></>}
    {tab === 'react' && <><p>攻击会让目标附着元素；再以另一种元素命中，便会引爆反应。三十六种反应除了伤敌，都有各自的生活用处。{app.playing ? '下表只列出你见过的。' : ''}</p><Matrix app={app} /></>}
    {tab === 'home' && <><p>种田、采集、建造与战斗用的是同一套幻技：水能浇田，风能割稻，火能炼铁，岩能犁地。工具做一次就永久带在身上，对着什么自动用什么；兵位灵兽越对口、等级越高，工具越快。</p>
      <dl class="defs"><dt>耕</dt><dd><Keyed text="选中种子对着平地按 左键：头一下翻地，再按播种；苗缺水时按 左键 浇水，熟了再按就收割。" />岩系幻技也能翻地。地干了就停止生长；夜里长得慢，有灯火照着便不受影响；种在相合的世界或赶上灵雨会更快。用它喜爱的元素幻技照料，品质更高。</dd><dt>筑</dt><dd><Keyed text="按 B 打开营造，地基、墙、顶会自动吸附。工坊附近箱子里的材料可以直接取用。" /></dd><dt>驻</dt><dd>灵兽安置在灵枢柱上，会按自己的本事自动浇水、收割、供热、搬运。</dd><dt>牧</dt><dd>养在牧场桩旁的灵兽定期产出材料；育灵巢让两只灵兽繁育，后代可继承天赋与第二灵纹。</dd><dt>食</dt><dd>饱食决定回复。料理给出长效增益，同时只能保留一种。</dd></dl></>}
    {tab === 'realm' && <><p>以秘境符钥开启裂门，进入限时秘境。里面的一切都很值钱，但只有带出来的才算数。</p>
      <dl class="defs"><dt>入</dt><dd>带进去的只有灵阵。所得放入「灵囊」，格数有限。</dd><dt>搜</dt><dd>容器要逐格搜寻，越珍贵越耗时；搜寻与撤离都会被打断。</dd><dt>圈</dt><dd>灵雾按时收缩，圈外持续受伤。最后阶段秘境崩塌，务必离开。</dd><dt>撤</dt><dd>撤离点各有条件：有的常开，有的只在一段时间内开启，有的要供奉财物或击败守卫。站在法阵里等引导完成即可带出。</dd><dt>险</dt><dd>倒下会失去灵囊里的东西，保险格除外。阶位越高，战利品与异变灵兽越稀罕。</dd></dl></>}
  </div></Page>;
}
