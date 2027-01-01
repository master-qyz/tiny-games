// 设置页、暂停页、二次确认。改完立刻生效，不用点“应用”；换设备（拔手柄、摸一下屏幕）时就地重排，不关页面。
// 除了存档码和清空，这里改的全是这台设备自己的偏好（core/prefs.js），不进存档
import { REL, verOf, verText } from '../core/version.js';
import { h, fill, money } from '../core/util.js';
import { key, keyText } from '../core/keys.js';
import { haptics } from '../core/haptics.js';
import { isDesk, quit, setWindow, shareFile } from '../core/platform.js';
import { prefs, setPref } from '../core/prefs.js';
import { METHODS, METHOD_ORDER } from '../data/loot.js';
import { cargoPay } from '../game/settle.js';
import { L, Z, LANG, setLang } from '../i18n.js';
import { icon } from './icons.js';
import { slider, segment } from './widgets.js';
import { logButton } from './performance.js';
import { fullButton } from './fullscreen.js';

/** 通用二次确认，默认停在“取消”上。返回 Promise<boolean> */
export function confirmBox(ctx, { title, body, yes = L('确定', 'OK'), no = L('取消', 'Cancel'), kind = 'danger' }) {
  return new Promise((res) => {
    let r = false;
    ctx.ui.modal({ title, body: typeof body === 'string' ? h('p', body) : body, cls: 'settings', buttons: [{ text: yes, kind, act: () => { r = true; } }, { text: no, kind: 'ghost', focus: true }], onclose: () => res(r) });
  });
}

/** 开关一行：左边名字和一句解释，右边两格 */
function toggle(label, sub, value, onchange, ic) { const el = segment(label, [[false, L('关', 'Off')], [true, L('开', 'On')]], !!value, onchange, ic); el.classList.add('two'); if (sub) el.firstChild.append(h('span.sub', sub)); return el; }
/** 选项多的一行（窗口大小）：左右箭头换 */
function stepper(label, options, value, onchange, ic) {
  let i = Math.max(0, options.findIndex(([v]) => v === value)); const out = h('output', options[i][1]), go = (d) => { i = (i + d + options.length) % options.length; out.textContent = options[i][1]; onchange(options[i][0]); };
  return h('div.set-row', h('span.set-name', ic && icon(ic), label), h('div.set-dd', h('button', { type: 'button', 'aria-label': L(`${label}：上一个`, `${label}: previous`), onclick: () => go(-1) }, icon('arrow')), out, h('button', { type: 'button', 'aria-label': L(`${label}：下一个`, `${label}: next`), onclick: () => go(1) }, icon('arrow'))));
}
const WINDOWS = ['1280x720', '1280x800', '1600x900', '1920x1080', '2560x1440'];

function rows(ctx, now) {
  const { audio, engine, input, game } = ctx, click = () => audio.play('click'), full = isDesk ? null : fullButton(ctx, '.set-full', true); let ping = 0;
  const vol = (k) => (v, done) => {
    prefs[k] = v; audio.setVolumes?.(prefs); const now = performance.now();
    if (k === 'sfx' && (done || now - ping > 140)) { ping = now; audio.play('click'); } if (done) setPref(k, v); // 拖的时候只听，松手才存
  };
  const lang = async (v) => {
    if (v === LANG) return; click();
    const ok = await confirmBox(ctx, { title: L('换成英文？', 'Switch to Chinese?'), body: game.paused ? L('换语言会重新打开游戏。这一单不算，下次还是同一副牌。', "The game will reload. This job won't count, and the cards stay the same.") : L('换语言会重新打开游戏，进度会保存。', 'The game will reload. Your progress is saved.'), yes: L('换', 'Switch'), no: L('不换', 'Not Now'), kind: 'gold' });
    if (ok) setLang(v, () => ctx.state.flushNow?.()); else ctx.settingsDraw?.();
  };
  const screenW = (globalThis.screen?.width || 9999) * (globalThis.devicePixelRatio || 1), wins = [['full', L('全屏', 'Full Screen')], ...WINDOWS.filter((w) => +w.split('x')[0] <= screenW).map((w) => [w, w.replace('x', ' × ')])];
  return [
    segment(L('语言', 'Language'), [['zh', Z('中文')], ['en', 'English']], LANG, lang, 'ledger'),
    slider(L('音乐', 'Music'), prefs.music, vol('music'), { ic: 'music' }),
    slider(L('音效', 'Sound'), prefs.sfx, vol('sfx'), { ic: 'sound' }),
    segment(L('画质', 'Graphics'), [['auto', L('自动', 'Auto')], ['low', L('低', 'Low')], ['mid', L('中', 'Mid')], ['high', L('高', 'High')], ['ultra', L('极致', 'Ultra')]], prefs.quality, (v) => { setPref('quality', v); engine.setQuality(v, true); click(); }, 'apprais'),
    now,
    segment(L('镜头晃动', 'Camera Shake'), [[1, L('开', 'On')], [.5, L('弱', 'Low')], [0, L('关', 'Off')]], prefs.shake > .75 ? 1 : prefs.shake > 0 ? .5 : 0, (v) => { setPref('shake', v); engine.shakeScale = v; engine.shake(.6); click(); }, 'siren'),
    haptics.canRumble() && segment(L('震动', 'Rumble'), [['full', L('强', 'Full')], ['weak', L('弱', 'Low')], ['off', L('关', 'Off')]], haptics.level(), (v) => { setPref('rumble', { full: 2, weak: .5, off: 0 }[v]); if (v === 'off') haptics.stop(); else haptics.feel('pop'); click(); }, 'power'),
    !input.touch && slider(L('推镜头', 'Look Ahead'), prefs.look, (v, done) => { prefs.look = v; if (done) setPref('look', v); }, { ic: 'target' }),
    toggle(L('按住改成按一下', 'Tap Instead of Hold'), L('要按住的动作，按一下开始，再按一下停', 'Tap once to start, tap again to stop'), prefs.tapHold, (v) => { setPref('tapHold', v); click(); }, 'gloves'),
    input.pad.on && toggle(L('推满就跑', 'Full Tilt to Run'), L('左摇杆推到底就是跑，不用按扳机', 'Push the left stick all the way, no trigger needed'), prefs.fullRun, (v) => { setPref('fullRun', v); click(); }, 'shoes'),
    isDesk && stepper(L('显示方式', 'Display'), wins, prefs.win, (v) => { setPref('win', v); setWindow(v); click(); }, 'full'),
    isDesk && segment(L('清晰度', 'Sharpness'), [[.75, '75%'], [1, '100%']], prefs.sharp, (v) => { setPref('sharp', v); engine.resize?.(true); click(); }, 'gallery'),
    isDesk && segment(L('帧率上限', 'Frame Limit'), [[0, L('跟随屏幕', 'Screen')], [60, '60'], [40, '40'], [30, '30']], prefs.cap, (v) => { setPref('cap', v); click(); }, 'clock'),
    full && h('div.set-row', h('span.set-name', icon('full'), L('全屏', 'Full Screen')), full),
  ];
}

// ---------- 存档 ----------
/** 复制文本：沙箱里剪贴板可能被禁，退回选中 + execCommand */
async function copyText(area, pad) {
  try { await navigator.clipboard.writeText(area.value); return true; } catch { /* 权限不足 */ }
  if (pad) return false; area.focus(); area.select();
  try { return document.execCommand('copy'); } catch { return false; }
}
const BAD = {
  v2: L('这是上一版的存档码，这一版重新开始。', "That's a V2 code. This one starts fresh."), newer: L('这份存档是更新的版本导出的，请刷新页面再试。', 'That save is from a newer version. Refresh the page and try again.'),
  bad: L('这串码少了一截，请整串复制。', 'That code is incomplete. Copy the whole thing.'), disk: L('这台设备存不进去，先腾点地方。', "This device can't store it. Free up some space first."),
};
function openSave(ctx) {
  const { ui, state, audio, game, input } = ctx, area = h('textarea.save-box', { value: state.exportCode(), spellcheck: false, 'aria-label': L('存档码', 'Save Code') });
  const msg = h('p.note', { 'aria-live': 'polite' }, L('复制这串码存好。在别的设备上贴进来，点“导入”就能接着玩。', 'Copy this code and keep it safe. Paste it on another device and tap Import to carry on.')), say = (t, ok) => { msg.textContent = t; audio.play(ok ? 'stepdone' : 'deny'); };
  const done = (r) => { if (!r.ok) { say(BAD[r.why] || BAD.bad, false); return; } audio.play('unlock'); ui.closeAll(); game.go('street', { mode: 'free' }).then(() => ui.toast(L('存档已导入', 'Save imported'), 'good')); };
  const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, tabIndex: -1, onchange: async () => { const f = pick.files[0]; pick.value = ''; if (f) done(state.importFile(await f.text())); } });
  ui.modal({
    title: L('存档码', 'Save Code'), cls: 'settings',
    body: h('div', msg, area,
      h('div.row-btns',
        h('button.btn.only-pad', { type: 'button', onclick: async () => {
          let t; try { t = await navigator.clipboard.readText(); } catch { /* 网页可能不让读 */ }
          if (t?.trim()) { area.value = t.trim(); say(L('已粘贴，按“导入”读档', 'Pasted. Choose Import to load.'), true); } else say(L('没读到存档码', 'No save code on the clipboard'), false);
        } }, L('粘贴', 'Paste')),
        h('button.btn', { type: 'button', onclick: async () => { const ok = await copyText(area, input.device === 'pad'); say(ok ? L('已复制存档码。', 'Code copied.') : input.device === 'pad' ? L('没能复制存档码。', 'Could not copy the save code.') : L('浏览器不让自动复制，码已经选中了，请手动复制。', "The browser wouldn't copy it. The code is selected, so copy it by hand."), ok); } }, L('复制', 'Copy')),
        h('button.btn.ghost', { type: 'button', onclick: () => { area.value = ''; area.placeholder = L('把存档码贴到这里', 'Paste your code here'); if (input.device !== 'pad') area.focus(); audio.play('click'); } }, L('清空', 'Clear')),
        h('button.btn.gold', { type: 'button', onclick: () => { if (!area.value.trim()) { say(L('先把存档码贴到框里。', 'Paste a code first.'), false); return; } done(state.importCode(area.value)); } }, L('导入', 'Import'))),
      h('div.row-btns',
        h('button.btn.ghost', { type: 'button', onclick: async () => { const ok = await shareFile(state.exportFile()).catch(() => false); if (ok) say(L('存档文件已导出。', 'Save file exported.'), true); } }, L('导出文件', 'Export File')),
        h('button.btn.ghost', { type: 'button', onclick: () => { audio.play('click'); pick.click(); } }, L('从文件导入', 'Import File'))), pick),
    buttons: [{ text: L('返回', 'Back'), kind: 'ghost' }],
  });
}
/** 如实告诉玩家这个页面能不能自动存 */
const saveNote = (state) => (state.canPersist ? L('进度自动保存在这台设备上。', 'Progress saves by itself on this device.')
  : L(`这个页面用不了浏览器存档，${state.hot ? '页面更新时进度会带过去，但' : ''}关掉或刷新后进度可能会丢。想接着玩，请点“存档码”复制一份。`, "This page can't use browser storage. Closing or refreshing may lose your progress. Copy a save code if you want to keep it."));
function saveRows(ctx, redraw) {
  const { ui, audio, state, game } = ctx;
  return [h('h3', L('存档', 'Save')), h('p.note' + (state.canPersist ? '' : '.warn'), saveNote(state)),
    h('div.row-btns',
      h('button.btn' + (state.canPersist ? '.ghost' : '.gold'), { type: 'button', onclick: () => { audio.play('click'); openSave(ctx); } }, L('存档码', 'Save Code')),
      state.canUndo ? h('button.btn.ghost', { type: 'button', onclick: () => { if (state.undoReset()) { audio.play('unlock'); ui.closeAll(); game.go('street', { mode: 'free' }).then(() => ui.toast(L('原来的进度找回来了', 'Your old progress is back'), 'good')); } else redraw(); } }, L('撤销清空', 'Undo Erase'))
        : h('button.btn.danger', {
          type: 'button', onclick: async () => {
            audio.play('click');
            if (!await confirmBox(ctx, { title: L('清空全部进度？', 'Erase all progress?'), body: L('现金、装备、修好的街都会消失。打完下一单以前还能在这里撤销。', 'Cash, gear and the street all go. You can undo it here until you finish your next job.'), yes: L('清空重来', 'Erase'), no: L('留着', 'Keep It') })) return;
            state.reset(); audio.play('close'); ui.closeAll(); game.go('street', { mode: 'title' });
          },
        }, L('清空进度', 'Erase Progress')))];
}
async function askQuit(ctx) { ctx.audio.play('click'); if (await confirmBox(ctx, { title: L('退出到桌面？', 'Quit to desktop?'), body: ctx.game.paused ? L('这一单不算，下次还是同一副牌。', "This job won't count. Same cards next time.") : L('进度已经存好了。', 'Your progress is saved.'), yes: L('退出到桌面', 'Quit to Desktop'), no: L('再玩会儿', 'Keep Playing') })) { ctx.state.flushNow?.(); quit(); } }

/** 手里是第几版；老街上还能当场对一下线上的 */
function verRow({ game, audio }, run) {
  const say = h('span', L('版本 ', 'Version ') + verText), ask = async () => { audio.play('click'); say.textContent = L('正在查…', 'Checking…'); const n = await game.checkVer(true); if (n <= 0) say.textContent = n ? L('没连上，过会儿再试', 'No connection. Try again later') : L(`${verText}，已经是最新`, `${verText}. You're up to date`); else say.textContent = L(`有新版本 ${verOf(n)}`, `${verOf(n)} is out`); };
  return h('div.row-btns.set-ver', say, !run && REL > 0 && !isDesk && h('button.btn.ghost', { type: 'button', onclick: ask }, L('检查更新', 'Check for Update')));
}

/** 设置页：标题、老街、暂停页都用这一张。行动途中不给碰存档 */
export function openSettings(ctx) {
  const { ui, audio, input, game } = ctx, box = h('div'), run = !!game.paused; audio.play('open');
  const e = ctx.engine, now = h('p.set-now'), refresh = () => {
    const mp = (e.pixels / 1e6).toFixed(1), fps = e.fps || '…', text = L(`${mp} 百万像素 · ${fps} 帧`, `${mp} million pixels · ${fps} fps`);
    if (now.textContent !== text) now.textContent = text;
  };
  refresh(); e.onResize.add(refresh); e.onRate = refresh;
  const draw = () => fill(box, h('div.sets', rows(ctx, now).filter(Boolean)), !run && game.name === 'street' && h('div.row-btns', h('button.btn.gold', { type:'button', onclick:()=>game.replayFirst() }, L('重玩第一单教学','Replay the first job tutorial'))), run ? null : saveRows(ctx, draw), isDesk && !run ? h('div.row-btns', h('button.btn.ghost', { type: 'button', onclick: () => askQuit(ctx) }, L('退出到桌面', 'Quit to Desktop'))) : null,
    run ? null : h('p.fine', L('字体：站酷庆科黄油体、思源黑体、Lilita One、Barlow（OFL 许可）。三维：three.js（MIT）。', 'Fonts: ZCOOL QingKe HuangYou, Noto Sans SC, Lilita One, Barlow (OFL). 3D: three.js (MIT).')), logButton(ctx), verRow(ctx, run));
  // 手柄切到鼠标时选项没变，别在按下和抬起之间把鼠标底下的按钮换掉。
  let touch = input.touch, pad = input.pad.on; const change = () => { if (touch !== input.touch || pad !== input.pad.on) { touch = input.touch; pad = input.pad.on; draw(); } };
  draw(); ctx.settingsDraw = draw; input.watch.add(change);
  return ui.modal({ title: L('设置', 'Settings'), cls: 'settings', body: box, start: () => box.querySelector('.seg.on'), buttons: [{ text: L('好了', 'Done') }], onclose: () => { input.watch.delete(change); e.onResize.delete(refresh); e.onRate = ctx.settingsDraw = null; audio.play('close'); } });
}

// ---------- 暂停 ----------
/** 操作表：[按键名, 说明]。触屏没有的（推镜头）、路上没有哪件道具用得上时的道具键，整行不出 */
const KEYS = {
  heist: [['move', L('走路', 'Walk')], ['run', L('跑', 'Run')], ['action', L('拿、撬、切、上车', 'Grab, crack, cut, drive')], ['throw', L('扔钱袋，按住更猛；抱着别的点一下放下', 'Toss a sack, hold for power. Drops anything else')], ['flash', L('扔闪光弹，震晕附近的保安', 'Throw a flashbang to stun nearby guards')], ['tool', L('第一件道具', 'First gadget')], ['tool2', L('第二件道具','Second gadget')], ['tool3', L('第三件道具','Third gadget')], ['look', L('看远处', 'Look ahead')]],
  escape: [['move', L('转向、加速、刹车', 'Steer, speed up, brake')], ['nitro', L('氮气，擦着车过去会回充', 'Nitro. Close calls refill it')], ['action', L('撒钱，挡住身后的警车', 'Throw cash at the cars behind')], ['tool', L('用道具', 'Use your gadget')], ['tool2', L('第二件道具','Second gadget')], ['tool3', L('第三件道具','Third gadget')], ['look', L('左右看，往回扳看车后', 'Look around, pull back to look behind')]],
};
const table = (ctx, scene) => {
  const own = (scene === 'escape' && ctx.game.cur?.mods?.first('buttons')) || {}, say = (k, t) => { const v = own[k], s = Array.isArray(v) ? v[0] : v; return s ? s.replace('\n', ' ') : t; }; // 路上的动作键、道具键换了用处（拉着金猫时是铃铛和礼花）：照按钮上的字写
  const rows = KEYS[scene].slice(); if (ctx.input.device === 'pad') rows.push(...(scene === 'escape' ? [['brake', L('刹车', 'Brake')]] : [['toss', L('按住蓄力，右摇杆瞄准，松开扔', 'Hold, aim with the right stick and release to throw')]]));
  const S = ctx.game.cur, show = k => {
    if (scene === 'escape') return k === 'tool' ? S?.mods?.has('tool') : !k.startsWith('tool') || S.api.roadkit?.buttons()[k];
    if (k === 'flash') return S.haz.flashes != null;
    return !k.startsWith('tool') || S.run.kit[k];
  };
  return h('dl.keys', rows.filter(([k]) => keyText(k) && show(k)).flatMap(([k, t]) => [h('dt', ctx.input.touch ? h('b', keyText(k)) : key(k, { mouse: true })), h('dd', say(k, t))]));
};
/** 银行里忘了哪样怎么搬，停下来翻一眼 */
const howto = () => [h('h3', L('八种搬法', 'Eight ways to haul')), h('ul.how', METHOD_ORDER.map((m) => h('li', icon(m), h('span', h('b', METHODS[m].name), METHODS[m].desc))))];
/** 退出这一单的后果。同一副牌退过一次以上，留多少按结算同一条算 */
function cost(ctx) {
  if (ctx.game.practice) return L('退出教学，不动存档。','Leave practice? Your save stays unchanged.');
  const run = ctx.game.cur?.run, d = ctx.state.d; if (run?.plan?.act) return L('这一幕从头来。', 'This act starts over.');
  if (run?.plan?.mini) return L('车上没有货，什么也不丢。这一单还留在桌上。', 'Nothing on board to lose. The job stays on your table.');
  if (run?.warOf) return L('这次不算，那封战书随时能再打。', "This try won't count. You can take that dare again any time.");
  const { gross, lost, net } = run ? cargoPay(d,run,false,true) : {}, seized = gross - lost - net;
  if (!(seized > 0)) return L('算失手，下次还是同一副牌。','Counts as a bust. Same cards next time.');
  const v = money(seized,true);
  return L(`算失手，没收 ${v}。下次还是同一副牌。`, `Counts as a bust. ${v} seized. Same cards next time.`);
}
/** 回街时暂停：演出和签收单可以跳到结尾，普通小票只能继续和进设置 */
export function openStreetPause(S, resume, end) {
  haptics.stop(); let all = false; const gone = S.input.gone; S.input.gone = false;
  const buttons = [{ text: end ? L('接着演', 'Keep Going') : L('继续', 'Resume'), focus: true }];
  // 战书、设置等弹窗上再按暂停，只留继续，免得套进去第二份设置。
  if (!S.ui.stack?.length) buttons.push({ text: L('设置', 'Settings'), kind: 'ghost', act: () => { S.settings(); return false; } });
  if (end) buttons.push({ text: L('跳到最后', 'Skip to the End'), kind: 'ghost', act: () => { all = true; } });
  const close = S.ui.modal({ title: L('先别动', 'Hold It'), cls: 'pause', body: gone ? h('p.p-warn', icon('siren'), L('手柄断开了', 'Controller disconnected')) : h('p', L('都停在这儿了，不着急。', "Everything's stopped. Take your time.")), buttons, keys: { MENU: () => close() }, onclose: () => { resume(); if (all) end(); } }); return close;
}

/** 暂停页。返回关闭函数；Esc、Menu 由主循环处理，这里不重复监听。B = 继续。不出现任何倒计时 */
export function openPause(ctx, { onresume, onquit }) {
  const { ui, audio, input, game } = ctx, scene = game.name === 'escape' ? 'escape' : 'heist', box = h('div'); audio.play('open');
  const gone = input.gone; input.gone = false; const draw = () => fill(box, gone && !input.pad.on ? h('p.p-warn', icon('siren'), L('手柄断开了', 'Controller disconnected')) : null, table(ctx, scene), scene === 'heist' && !game.cur?.run?.plan?.act && !game.cur?.run?.plan?.mini ? howto() : null);
  const over = () => { input.watch.delete(draw); audio.play('close'); }, resume = () => { over(); onresume(); };
  draw(); input.watch.add(draw);
  const shut = ui.modal({
    title: L('先别动', 'Hold It'), cls: 'pause', onclose: null, back: () => { close(); resume(); }, body: box,
    buttons: [
      { text: L('继续', 'Resume'), focus: true, act: resume },
      { text: L('设置', 'Settings'), kind: 'ghost', act: () => { openSettings(ctx); return false; } },
      ...(game.cur?.teach || game.cur?.demoKey || game.cur?.tut?.canSkip ? [{ text:L('跳过教学','Skip tutorial'), kind:'ghost', act:()=>{ const S = game.cur; if (S.api?.coach) S.api.coach.skip(); else if (S.tut) S.tut.skip(); else S.skipTips(); resume(); } }] : []),
      { text: L('退出这一单', 'Leave This Job'), kind: 'ghost', act: () => { confirmBox(ctx, { title: L('退出这一单？', 'Leave this job?'), body: cost(ctx), yes: L('退出这一单', 'Leave This Job'), no: L('再想想', 'Not Yet') }).then((y) => { if (y) { close(); over(); onquit(); } }); return false; } },
      ...(isDesk ? [{ text: L('退出到桌面', 'Quit to Desktop'), kind: 'ghost', act: () => { askQuit(ctx); return false; } }] : []),
    ],
  });
  const close = () => { input.watch.delete(draw); shut(); };
  return close;
}
