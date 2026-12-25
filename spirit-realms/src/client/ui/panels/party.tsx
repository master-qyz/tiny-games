/** 队伍：队友状态、房间码、联机说明 */
import type { App } from '../../app';
import { getWorld, isRealm } from '../../../shared/data';
import { Bar, Btn, cx, Panel } from '../kit';
import { Keyed } from '../icons';
import { inviteText, inviteUrl } from '../../net/been';
import { copyText, net, toast, waypoint } from '../local';
import { bearing } from '../hud/minimap';

const worldName = (key: string) => getWorld(key)?.name ?? getWorld(key.split(':')[0])?.name ?? (isRealm(key.split(/[:#]/)[0] as never) ? '秘境' : '别处');
export function PartyPanel({ app, close }: { app: App; data?: any; close: () => void }) {
  const s = app.store, n = net.value, w = s.world.value, l = s.party.value, link = n ? inviteUrl(n.server, n.code) : '', copy = () => void copyText(inviteText(n!.server, n!.code), link ? '邀请链接已复制，发给朋友吧' : '房间码已复制，发给朋友吧');
  return <Panel title="队伍" width={640} onClose={close} sub={n ? n.name : '独行'}>
    {n && <div class="roomcode"><div><span>房间码</span><b>{n.code}</b></div><Btn kind="pri" onClick={copy}>{link ? '复制邀请链接' : '复制房间码'}</Btn><p>{link ? '朋友打开链接就能加入；也可以在标题画面选「联机」，输入房间码。' : '朋友在标题画面选「联机」，填写同一服务器地址与此房间码即可加入。'}{n.server && <><br />服务器：{n.server}</>}</p></div>}
    <div class="mates">{l.map(p => { const me = p.id === s.you, here = p.world === w?.key, d = Math.hypot(p.x - s.me.x, p.z - s.me.z); return <div key={p.pid} class={cx('mate', p.downed && 'down')}><span class="lvb">{p.lv}</span><div class="grow"><b>{p.name}{me && <em>　你</em>}</b><Bar v={p.hp} color="var(--hp)" h={7} /></div><span class="at">{p.downed ? '倒地，等待救援' : me ? '' : here ? `${bearing(p.x - s.me.x, p.z - s.me.z)} ${Math.round(d)} 米` : worldName(p.world)}</span>{!me && here && <Btn sm onClick={() => { waypoint.value = { key: w!.key, x: p.x, z: p.z }; close(); }}>标记位置</Btn>}</div>; })}</div>
    {!n && <div class="solo"><h4>邀友同行</h4><p>这是单机存档。想与朋友共享同一片天地，可回到标题画面选「联机」，用这份存档开设房间——灵兽、家园与进度都会带上。</p></div>}
    <ul class="notes"><li><Keyed text="队友倒地后二十息内可以救起：靠近按 F，守在旁边三息即可，施救时对方的倒计时会停住。" /></li><li><Keyed text="按 Y 把准星所指标给队友看，按 U 做表情；在地图上钉下路标后也可以「指给队友」。" /></li><li>两人先后施加不同元素同样会触发反应，伤害归引爆者，但双方都会入册。</li></ul>
  </Panel>;
}
