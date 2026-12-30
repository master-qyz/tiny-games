/** 玩法与按键：标题画面与游戏内共用 */
import { useState } from 'preact/hooks';
import { ULT_STYLES } from '../../../shared/data/ult-styles';
import { MORPH } from '../../../shared/constants';
import type { App } from '../../app';
import type { Element } from '../../../shared/types';
import { ELEMENTS } from '../../../shared/types';
import { REACTIONS } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { inkTint, Btn, cx, Page, SideTab, ItemIcon, tipProps } from '../kit';
import { Key, Keyed } from '../icons';
import { fanOn } from '../hud/handy';
import { phone, touch } from '../local';

const ACT: [string, string][] = [['W A S D', '移动'], ['鼠标', '转动镜头；滚轮拉近拉远'], ['空格', '跳跃；会滑翔的灵兽在遁位或当坐骑时，空中按住就能滑翔'], ['Shift', '点按闪避（有短暂无敌），按住疾跑'], ['左键', '普攻，怎么打看手里的兵器；对着树、矿、草、田时自动换上斧、镐、镰、锄、壶干活（按住连着挥，采完松开再按下一处）；快捷栏选中物品时改为使用'], ['右键', '兵位幻技'], ['Q', '甲位幻技'], ['E', '遁位幻技（身法）'], ['R', '器位幻技'], ['Z', '合体技（激活带合体技的羁绊后）'], ['V', '变身（真气满时）'], ['H', '骑上坐骑，再按一次下来'], ['X', '切换阵谱'], ['F', '交互；提示有两项时，长按执行第二项'], ['T', '轻点：对准眼前打残的灵兽投出契符；按住：自己瞄准，松开投出'], ['G', '随行灵兽指令：跟随、迎敌、采集、驻守'], ['中键', '锁定或解除锁定目标'], ['Y', '把准星所指标给队友看'], ['U', '表情，再按数字选一个'], ['1 - 8', '快捷栏；再按一次收起'], ['Alt 滚轮', '滚动选择快捷栏']];
const UI: [string, string][] = [['Tab', '行囊'], ['I', '角色：身上的装备、各项属性与来源'], ['K', '灵阵'], ['O', '灵兽囊'], ['C', '制作'], ['B', '营造'], ['J', '任务'], ['L', '图鉴'], ['N', '科技'], ['M', '舆图'], ['P', '队伍'], ['Enter', '聊天'], ['F11', '全屏；也可以按 Alt + Enter'], ['Esc', '关闭界面或打开菜单']];
/** slide：跳与闪并在攻击键上（默认）；否则各有一个键 */
const TOUCH = (slide: boolean, quick: boolean, fan: boolean): [string, string][] => [['左上头像', '打开角色：身上的装备，还有攻击、生命等属性，点哪项都能看到是谁给的'], ['左下摇杆', '移动；推到外圈即疾跑'], ['拖动画面', '转动镜头；双指缩放'], ['攻击键', '右下最大的键：点一下或按住都是普攻；对着树、矿、草、田时自动换上工具，键上的图标就是按下去会做的事；手里拿着种子一类的东西时改为使用它'],
  ...(slide ? [['往上滑', '按住攻击键往上滑是跳；滑住不放，有会滑翔的灵兽在遁位或当坐骑时可以滑翔'], ['往左滑', '按住攻击键往左滑是闪避，有短暂无敌。手指收回中间就能再滑一次，不必抬手'], ['换成单独的键', '「设置 › 操作」里可以把跳跃、闪避换成两个单独的键']] : [['跃、闪', '跃在攻击键上方，闪在左方；想省地方，「设置 › 操作」里可以改成在攻击键上滑动']]) as [string, string][],
  ['交互钮', '走近人物、资源或箱子时，出现在攻击键左下，最大的黄钮是主动作'], ['收服', '灵兽打残后出现在攻击键左上，点一下就投出契符；百分数是成功率，下面是所用契符与余量'], ['四枚环键', '绕着攻击键：兵、甲、遁、器幻技，长按图标无须瞄准。带锁的写着几级开启，带加号的是空位，点一下就去灵阵放灵兽'], ['变身键', '在环键外侧，兵、甲、遁、器里有两只灵兽就能用，显示真气攒了多少；攒满发光时点一下变身'], ['骑乘键', '坐骑位放了灵兽就能用：点一下骑上，再点一下下来'], ['合体技', '激活带合体技的羁绊、灵力也够时出现'], ['点按目标', '锁定敌人；点按可交互物直接互动'],
  ...(quick ? [['食物键、药物键', '在攻击键左边，点一下就用，会自己挑合适的；饿了、血少时会亮起来。长按展开，滑到想要的那样松手就换成它'], ['种子键', '站在田边才出现，点一下拿出种子，攻击键就成了翻地、播种、浇水；再点一下收起'], ['换成八格', '想把东西全摆出来，「设置 › 操作」里可以换回八格快捷栏']] : [['快捷栏', '屏幕底部八个方格，点一下把东西拿在手上，再按攻击键使用；再点一下收起。「设置 › 操作」里可以换成按需出现的小键']]) as [string, string][],
  ['彩色贴纸', (fan ? '横屏时收成一个「功能」，点一下在左边展开（「设置 › 操作」里可以改成一直摆着）。' : '功能键。') + '能打开的界面有角色、行囊、制作、营造、灵阵、灵兽；任务、图鉴等在「更多」里。灵阵上的红点数字是新开的位置'], ['全屏', '标题右上角、小地图旁，或「更多」里'], ['聊天', phone.value ? '在「更多」里（联机时左下角也有）：发言、做表情、给队友标记画面中心' : '发言、做表情、给队友标记画面中心'], ['任务卡', '左上角：眼下的目标和这一步怎么做，点标题行收起或展开']];
const Keys = ({ l }: { l: [string, string][] }) => <dl class="keys">{l.map(([k, t]) => <div key={k}><dt>{k.length > 6 && !/[a-z ]/i.test(k) || touch.value ? <b>{k}</b> : k === 'W A S D' ? k.split(' ').map(x => <Key key={x} k={x} />) : <Key k={k} />}</dt><dd>{t}</dd></div>)}</dl>;
/** 九元素两两相遇表 */
function Matrix({ app }: { app: App }) {
  const seen = app.playing ? app.store.codex.value.reactions : [], all = !app.playing, by = new Map(REACTIONS.map(r => [[...r.pair].sort().join('+'), r]));
  const cell = (a: Element, b: Element) => { const r = by.get([a, b].sort().join('+')), k = r && (all || seen.includes(r.id)); return <td key={b} class={cx(!r && 'no', !k && 'dim')} style={r && k ? { color: inkTint(r.color) } : undefined} {...(r && k ? tipProps(() => <div><h4 style={{ color: inkTint(r.color) }}>{r.name}</h4>{r.desc}<div class="mute" style={{ marginTop: 4 }}>生活：{r.life}</div></div>) : {})}>{r ? k ? r.name : '未见' : ''}</td>; };
  return <div class="scroll"><table class="mx"><thead><tr><th />{ELEMENTS.map(e => <th key={e} style={{ color: inkTint(ELEMENT_INFO[e].color) }}>{ELEMENT_INFO[e].name}</th>)}</tr></thead><tbody>{ELEMENTS.map((a, i) => <tr key={a}><th style={{ color: inkTint(ELEMENT_INFO[a].color) }}>{ELEMENT_INFO[a].name}</th>{ELEMENTS.map((b, j) => j < i ? <td key={b} class="no" /> : cell(a, b))}</tr>)}</tbody></table></div>;
}
type Tab = 'keys' | 'array' | 'gear' | 'react' | 'home' | 'realm';
export function HelpPanel({ app, close }: { app: App; data?: any; close: () => void }) {
  const [tab, set] = useState<Tab>('keys');
  const groups: [Tab, string][] = [['keys', '按键'], ['array', '幻化灵阵'], ['gear', '装备骑乘'], ['react', '元素反应'], ['home', '家园耕作'], ['realm', '秘境撤离']];
  const art = ['paper', 'talisman1', 'axe1', 'crystal', 'radish', 'realmkey'];
  return <Page title="玩法与按键" class="sh-page sh-help" onClose={close}
    left={groups.map(([k, n], i) => <SideTab key={k} icon={<ItemIcon id={art[i]} size={48} />} active={tab === k} onClick={() => set(k)}>{n}</SideTab>)}
    chips={app.playing && <Btn onClick={() => app.ui.open('menu')}>返回菜单</Btn>}>
    <div class="help" key={tab}>
    {tab === 'keys' && (touch.value ? <Keys l={TOUCH(app.settings.swipe.value, app.settings.quick.value, fanOn(app))} /> : <div class="two"><Keys l={ACT} /><Keys l={UI} /></div>)}
    {tab === 'array' && <><p>结契的灵兽不只是随从。把它放进灵阵，你就能用它的本事；同一只放在不同位置，是四样完全不同的本事。</p>
      <dl class="defs"><dt>隐</dt><dd>兵位光刃常亮，另三件化作小法器，放幻技时展开。</dd><dt>接</dt><dd>兵、器放完两秒内再{touch.value && app.settings.swipe.value ? '点攻击键、上滑跳或左滑闪' : '接攻击、跳跃或闪避'}，触发不同接招。</dd><dt>兵</dt><dd>给左键带上元素，再给一道攻伐幻技。它化得出你手里那种兵器的刃，普攻还能再强一成。</dd><dt>甲</dt><dd>10 级解锁。攻击甲收招后两秒内能接招，持续甲留身护持，攻击消耗余力反震，跳闪不扣时。</dd><dt>遁</dt><dd>3 级解锁遁 · 身法。翼、靴、轮、板留身几秒，跳闪各借一秒，攻击把遁打出去。</dd><dt>器</dt><dd>法器与场域：召唤、结界、聚怪、增益。</dd><dt>变</dt><dd><Keyed text={`兵、甲、遁、器里至少有两只灵兽，打斗攒满真气，${touch.value ? '点变身键' : '按 V '}变身：灵甲全部上身 ${MORPH.sec} 秒，命中和击倒敌人能续时，最多 ${MORPH.extend.max} 秒，幻技好得快、灵力省三成。`} />腾空亮相，落地那一下是开场一击，优先由兵位灵兽来放。普攻带光浪，命中加速幻技，遁甲常开。</dd><dt>绝</dt><dd>甲位决定打法，空着看领头灵兽。命中攒格，键亮后{touch.value ? '再点变身键' : '再按 V'}放绝技，放完继续攒。首次放绝技后，每个觉醒主位让绝技和招式增伤 6.5%，持续到退变。变身中 8 秒内连放超过 8 次幻技，幻技和接招伤害会暂时降低。{Object.values(ULT_STYLES).map(u => <p key={u.name}>{'★'.repeat(u.star)} {u.name} · {u.line}</p>)}</dd><dt>纹</dt><dd>四枚灵纹嵌在两个位置之间，同时改写相邻两道幻技：变多、变大、分裂、留痕、换元素……</dd><dt>随</dt><dd>两只随行灵兽以本相同行，助战、采集。</dd></dl>
      <p>同元素、同族群、特定搭档都会引发羁绊共鸣，有些还附带合体技。没有哪只灵兽是没用的：弱小者往往有最好的灵纹。</p></>}
    {tab === 'gear' && <><p>兵器和衣裳是你自己的，一直穿在身上，不占灵阵，也不会磨坏。换兵器不用重摆灵阵，换灵兽也不用换衣裳。</p>
      <dl class="defs"><dt>兵</dt><dd>左键怎么打看手里的兵器：剑快，锤重，枪刺得远，弓远远放箭。空着手就用拳头。</dd><dt>衣</dt><dd>帽冠、衣袍、鞋履、护腕，各添一些生命、防御和小特长。</dd><dt>造</dt><dd>在「制作」里自己打；到了新世界，用那里的金属能打更好的一代。商人也卖，秘境里也捡得到。</dd><dt>换</dt><dd>在行囊里选中就能换上，换下来的回到行囊。不想衣裳盖住捏好的样子，角色界面里可以选「照捏脸的来」。</dd></dl>
      <p>4 级开「坐骑」位，在灵阵正中间。放进去的灵兽就能骑，小个子会变大驮着你。</p>
      <dl class="defs"><dt>骑</dt><dd><Keyed text={`${touch.value ? '点骑乘键' : '按 H '}骑上，再${touch.value ? '点' : '按'}一次下来。赶路不费体力；出招、采集、交谈时会自己下来，不用先下。`} /></dd><dt>走</dt><dd>有奔、跃、浮、飞、游、重六种走法。会飞会浮的能掠过水面，跳起来还能滑翔；会游的水里最快。</dd><dt>险</dt><dd>挨了重击会摔下来，三秒后才能再骑。秘境里不能骑，也还飞不到别的岛。</dd></dl></>}
    {tab === 'react' && <><p>攻击会让目标附着元素；再以另一种元素命中，便会引爆反应。三十六种反应除了伤敌，都有各自的生活用处。{app.playing ? '下表只列出你见过的。' : ''}</p><Matrix app={app} /></>}
    {tab === 'home' && <><p>种田、采集、建造与战斗用的是同一套幻技：水能浇田，风能割稻，火能炼铁，岩能犁地。工具做一次就永久带在身上，对着什么自动用什么；兵位灵兽越对口、等级越高，工具越快。</p>
      <dl class="defs"><dt>耕</dt><dd><Keyed text="选中种子对着平地按 左键：头一下翻地，再按播种；苗缺水时按 左键 浇水，熟了再按就收割。" />岩系幻技也能翻地。地干了就停止生长；夜里长得慢，有灯火照着便不受影响；种在相合的世界或赶上灵雨会更快。用它喜爱的元素幻技照料，品质更高。</dd><dt>筑</dt><dd><Keyed text="按 B 打开营造，地基、墙、顶会自动吸附。工坊附近箱子里的材料可以直接取用。" /></dd><dt>驻</dt><dd>灵兽安置在灵枢柱上，会按自己的本事自动浇水、收割、供热、搬运。</dd><dt>牧</dt><dd>养在牧场桩旁的灵兽定期产出材料；育灵巢让两只灵兽繁育，后代可继承天赋与第二灵纹。</dd><dt>食</dt><dd>饱食决定回复。料理给出长效增益，同时只能保留一种。</dd></dl></>}
    {tab === 'realm' && <><p>以秘境符钥开启裂门，进入限时秘境。里面的一切都很值钱，但只有带出来的才算数。</p>
      <dl class="defs"><dt>入</dt><dd>带进去的只有灵阵。所得放入「灵囊」，格数有限。</dd><dt>搜</dt><dd>容器要逐格搜寻，越珍贵越耗时；搜寻与撤离都会被打断。</dd><dt>圈</dt><dd>灵雾按时收缩，圈外持续受伤。最后阶段秘境崩塌，务必离开。</dd><dt>撤</dt><dd>撤离点各有条件：有的常开，有的只在一段时间内开启，有的要供奉财物或击败守卫。站在法阵里等引导完成即可带出。</dd><dt>险</dt><dd>倒下会失去灵囊里的东西，保险格除外。阶位越高，战利品与异变灵兽越稀罕。</dd></dl></>}
  </div></Page>;
}
