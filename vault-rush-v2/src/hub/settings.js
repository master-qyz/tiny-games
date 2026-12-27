// 暂停页与设置页。heist / escape 途中由 main.js 调 openPause；基地与标题直接调 openSettings。
import '../ui/ui.css';
import { h } from '../core/util.js';
import { KEYCAP, MOUSECAP } from '../core/input.js';
import { METHODS, METHOD_ORDER } from '../data/config.js';
import { icon } from '../ui/icons.js';
import { slider, segment } from '../ui/widgets.js';
import { fullButton } from '../ui/fullscreen.js';
import { TRIAL } from '../trial/flag.js';
import { iconList, keyTable, ruleList } from '../trial/help.js';

const cap = (t) => h('kbd.cap', t);
/** 操作说明表。scene: 'heist' | 'escape' */
function controls(ctx, scene) {
  const touch = ctx.input.touch;
  const rows = scene === 'escape'
    ? (touch
      ? [['摇杆', '左右转向，上推加速、下拉刹车'], ['氮气', '喷射加速，擦车会回充'], ['撒钱', '扔钱挡住身后的警车'], ['漏油', '让追兵打滑（需改装）']]
      : [['A D', '左右转向'], ['W S', '加速 / 刹车'], [`${KEYCAP.throw} ${MOUSECAP.throw}`, '氮气喷射，擦车会回充'], [`${KEYCAP.action} ${MOUSECAP.action}`, '撒钱，挡住身后的警车'], [KEYCAP.tool, '漏油（需改装）']])
    : (touch
      ? [['摇杆', '移动；拖出外圈就是奔跑'], ['红色大键', '拿、撬、切、上车，看按钮上的字'], ['青色键', '抛出 / 放下手里的东西'], ['金色键', '闪光弹（需购买）']]
      : [[KEYCAP.move, '移动'], [KEYCAP.run, '奔跑，消耗体力'], [`${KEYCAP.action} ${MOUSECAP.action}`, '拿、撬、切、上车'], [`${KEYCAP.throw} ${MOUSECAP.throw}`, '抛出 / 放下手里的东西'], [KEYCAP.tool, '闪光弹（需购买）'], ['Esc', '暂停']]);
  return h('dl.keys', rows.flatMap(([k, t]) => [h('dt', k.split(' ').map((x, i) => [i ? ' ' : '', cap(x)])), h('dd', t)]));
}
const howto = () => h('ul.how', METHOD_ORDER.map((m) => h('li', icon(m), h('span', h('b', METHODS[m].name), METHODS[m].desc))));

/** 音量 / 画质 / 震动 */
function settingRows(ctx) {
  const { state, audio, engine } = ctx, set = state.d.settings;
  let ping = 0; const full = fullButton(ctx, '.set-full', true);
  const vol = (k) => (v, done) => {
    set[k] = v; audio.setVolumes?.(set);
    const now = performance.now();
    if (k === 'sfx' && (done || now - ping > 140)) { ping = now; audio.play('click'); }
    if (done) state.save();
  };
  return h('div.sets',
    slider('音乐', set.music, vol('music'), { ic: 'music' }),
    slider('音效', set.sfx, vol('sfx'), { ic: 'sound' }),
    slider('镜头震动', set.shake, (v, done) => { set.shake = v; engine.shakeScale = v; if (done) { engine.shake(0.6); state.save(); } }, { ic: 'siren', max: 1.5, step: 0.1 }),
    segment('画质', [['auto', '自动'], ['low', '低'], ['mid', '中'], ['high', '高'], ['ultra', '极致']], set.quality, (v) => { set.quality = v; engine.setQuality(v, true); audio.play('click'); state.save(); }, 'apprais'),
    full && h('div.set-row', h('span.set-name', icon('full'), '全屏'), full));
}

/** 复制文本：沙箱里剪贴板可能被禁，退回选中 + execCommand */
async function copyText(area) {
  area.focus(); area.select();
  try { await navigator.clipboard.writeText(area.value); return true; } catch { /* 权限不足 */ }
  try { return document.execCommand('copy'); } catch { return false; }
}

function openSave(ctx) {
  const { ui, state, audio, game } = ctx;
  const area = h('textarea.save-box', { value: state.exportCode(), spellcheck: false, 'aria-label': '存档码' });
  const msg = h('p.note', '复制这串存档码保存好；在别的设备上粘贴进来，点「导入」就能接着玩。');
  ui.modal({
    title: '存档备份', cls: 'settings',
    body: h('div', msg, area,
      h('div.row-btns',
        h('button.btn', { onclick: async () => { const ok = await copyText(area); audio.play(ok ? 'stepdone' : 'deny'); msg.textContent = ok ? '已复制存档码。' : '浏览器不允许自动复制，存档码已选中，请手动复制。'; } }, '复制'),
        h('button.btn.ghost', { onclick: () => { area.value = ''; area.placeholder = '把存档码粘贴到这里'; area.focus(); audio.play('click'); } }, '清空'),
        h('button.btn.gold', {
          onclick: () => {
            if (!area.value.trim()) { msg.textContent = '先把存档码粘贴到框里。'; audio.play('deny'); return; }
            if (!state.importCode(area.value)) { msg.textContent = '这串存档码读不出来，请检查有没有漏掉开头或结尾。'; audio.play('deny'); return; }
            audio.play('unlock'); applySettings(ctx); ui.closeAll();
            game.go('hub', { mode: 'hub' }).then(() => ui.toast('存档已导入', 'good'));
          },
        }, '导入'))),
    buttons: [{ text: '返回', kind: 'ghost' }],
  });
}
/** 让引擎 / 音频立即采用存档里的设置 */
function applySettings(ctx) { const s = ctx.state.d.settings; ctx.engine.shakeScale = s.shake; ctx.engine.setQuality(s.quality); ctx.audio.setVolumes?.(s); }

/** 通用二次确认，默认聚焦「取消」。返回 Promise<boolean> */
export function confirmBox(ctx, { title, body, yes = '确定', no = '取消', kind = 'danger' }) {
  return new Promise((res) => {
    let r = false;
    ctx.ui.modal({ title, body, cls: 'settings', buttons: [{ text: yes, kind, act: () => { r = true; } }, { text: no, kind: 'ghost', focus: true }], onclose: () => res(r) });
  });
}

/** 存档说明：如实告诉玩家这个页面能不能自动存 */
const saveNote = (state) => (state.canPersist ? '进度自动保存在这台设备的浏览器里。'
  : `这个页面用不了浏览器存档，${state.hot ? '页面更新时进度会带过去，但' : ''}关掉或刷新后进度可能会丢。想接着玩，请点「备份 / 导入」复制一份存档码。`);

/** 设置页（基地 / 标题） */
export function openSettings(ctx) {
  const { ui, audio, state, game } = ctx;
  audio.play('open');
  if (TRIAL) return ui.modal({ title: '设置', cls: 'settings', body: settingRows(ctx), buttons: [{ text: '好了' }], onclose: () => { audio.play('close'); state.save(); } }); // 小试玩没有存档备份，清空在成绩单里
  const close = ui.modal({
    title: '设置', cls: 'settings',
    body: h('div', settingRows(ctx),
      h('h3', '存档'),
      h('p.note' + (state.canPersist ? '' : '.warn'), saveNote(state)),
      h('div.row-btns',
        h('button.btn' + (state.canPersist ? '.ghost' : '.gold'), { onclick: () => { audio.play('click'); openSave(ctx); } }, '备份 / 导入'),
        h('button.btn.danger', {
          onclick: async () => {
            audio.play('click');
            if (!await confirmBox(ctx, { title: '清空全部进度？', body: h('p', `现金、装备、银行、镇馆之宝都会消失，无法恢复。${state.d.stat.runs ? `你已经干了 ${state.d.stat.runs} 单。` : ''}`), yes: '清空重来', no: '留着' })) return;
            state.reset(); audio.play('prestige'); ui.closeAll(); game.go('hub', { mode: 'title' });
          },
        }, '清空进度'))),
    buttons: [{ text: '好了' }],
    onclose: () => { audio.play('close'); state.save(); },
  });
  return close;
}

/** 暂停页。返回关闭函数；Esc 由主循环处理，这里不重复监听 */
export function openPause(ctx, { onresume, onquit }) {
  const { ui, audio, game } = ctx, scene = game.name;
  audio.play('open');
  const close = ui.modal({
    title: '先别动', cls: 'pause', onclose: null,
    body: h('div',
      h('div.pause-cols', h('section', h('h3', '操作'), TRIAL ? keyTable(ctx) : controls(ctx, scene)), h('section', h('h3', '设置'), settingRows(ctx))),
      TRIAL ? [h('h3', '怎么玩'), ruleList(ctx.input.touch), h('h3', '左上角的图标'), iconList()] : scene === 'heist' ? [h('h3', '八种搬法'), howto()] : null),
    buttons: [
      { text: '继续行动', act: () => { audio.play('close'); onresume(); } },
      {
        text: TRIAL ? '不打了' : scene === 'escape' ? '弃车逃跑' : '放弃行动', kind: 'ghost',
        act: () => {
          if (TRIAL) { confirmBox(ctx, { title: '这一单不打了？', body: h('p', '回到开始页。这一单不记进十单，也不算失手，下次还是同一单。'), yes: '回开始页', no: '接着打' }).then((y) => { if (y) { close(); onquit(); } }); return false; }
          confirmBox(ctx, { title: '真的要放弃？', body: h('p', '这一单的赃款全部作废，也不会有经验。'), yes: '放弃，回安全屋', no: '再想想' }).then((y) => { if (y) { close(); onquit(); } });
          return false;
        },
      },
    ],
  });
  return close;
}
