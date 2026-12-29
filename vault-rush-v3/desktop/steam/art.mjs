// 封面和库图：把真游戏停在撒钱那一刻，让主角站上车顶，换个机位拍一张没有界面的，再叠上标志。shots.mjs art 按这张表走。
//   file 文件名　w h 商店要的像素　set 用哪一幕（ART.sets）
//   cam 机位，都以车为准：eye 镜头在 [车前几米（负数 = 车后）, 往右几米, 离地几米]　look 看向哪一点，同样三个数　fov 竖直视角　roll 歪几度
//   hero 主角 { on 站在车的哪一段（米，正数朝车头）, turn 面朝哪边（度，0 = 朝车头）, act 动作, n 动作走几帧再拍 }
//   logo 标志 { kind 'block' 方的 | 'wide' 扁的, x y 中心在画面的几成处, w h 装在多大一个框里（占画面宽、高的几成；中英两版高矮不一样，都不会出框） }　dim 标志背后压暗多少　blur 背景虚化几像素
// 规矩（Steam 的图片规则）：封面上只能有画、游戏名和官方副标题。不写折扣、奖项、评分、“现已推出”；库里的横幅不能叠字，也别拍到大店招（车身上的假公司名跟着语言走，所以每种语言各出一张）。

/** 撒钱那一幕：开到有警车追着，连撒两把，停在满天钞票的时候 */
const storm = { arg: { place: 'corner', throws: [0, 3.1], at: 4.05, cops: 2, seed: 11 } };
const FRONT = { on: .4, turn: 4, act: 'cheer', n: 60 };
export const ART = [
  { id: 'main', file: 'main_capsule.png', w: 1232, h: 706, set: 'storm', what: '主封面：首页大图', cam: { eye: [8, -3.2, 1.6], look: [0, .9, 2.75], fov: 42 }, hero: FRONT, logo: { kind: 'block', x: .245, y: .36, w: .47, h: .62 }, dim: .35 },
  { id: 'header', file: 'header_capsule.png', w: 920, h: 430, set: 'storm', what: '页头封面：商店页顶上、列表里', cam: { eye: [8.2, -3.2, 1.7], look: [0, 2, 2.7], fov: 37 }, hero: FRONT, logo: { kind: 'block', x: .245, y: .5, w: .46, h: .88 }, dim: .4 },
  { id: 'small', file: 'small_capsule.png', w: 462, h: 174, set: 'storm', what: '小封面：搜索结果、榜单，还会自动缩成 184×69 和 120×45', cam: { eye: [6.6, -1.2, 2.9], look: [.4, 2.55, 2.88], fov: 23 }, hero: { ...FRONT, turn: -14 }, logo: { kind: 'wide', x: .385, y: .5, w: .75, h: .92 }, dim: .5 },
  { id: 'vertical', file: 'vertical_capsule.png', w: 748, h: 896, set: 'storm', what: '竖封面：促销活动页', cam: { eye: [8.4, -2.6, 1.3], look: [0, -.2, 3.75], fov: 52 }, hero: FRONT, logo: { kind: 'block', x: .5, y: .235, w: .9, h: .43 }, dim: .35 },
  { id: 'library', file: 'library_capsule.png', w: 600, h: 900, set: 'storm', what: '库封面：玩家的游戏库', cam: { eye: [8.6, -2.6, 1.3], look: [0, -.3, 3.9], fov: 56 }, hero: FRONT, logo: { kind: 'block', x: .5, y: .235, w: .92, h: .42 }, dim: .35 },
  { id: 'libhead', file: 'library_header.png', w: 920, h: 430, set: 'storm', what: '库页头：和页头封面同一张', cam: { eye: [8.2, -3.2, 1.7], look: [0, 2, 2.7], fov: 37 }, hero: FRONT, logo: { kind: 'block', x: .245, y: .5, w: .46, h: .88 }, dim: .4 },
  { id: 'hero', file: 'library_hero.png', w: 3840, h: 1240, set: 'storm', what: '库横幅：不叠标志，要紧的东西放在正中 860×380 里', cam: { eye: [8, -6, 1.5], look: [0, .5, 2.55], fov: 32 }, hero: FRONT },
  { id: 'page', file: 'page_background.png', w: 1438, h: 810, set: 'storm', what: '商店页背景（可不传）：压暗、虚化，别抢字', cam: { eye: [-13, 0, 5], look: [20, 0, 2], fov: 50 }, dim: .55, blur: 4 },
  { id: 'logo', file: 'library_logo.png', w: 1280, h: 720, what: '库标志：透明底，叠在库横幅上', logo: { kind: 'block', x: .5, y: .5, w: 1, h: 1 } },
];

ART.sets = {
  storm: {
    params: 'scene=escape&place=corner&tier=3&seed=11', // 开页就上路，不先搭一条老街，快一半
    run: async ({ place, throws, at, cops, seed }) => {
      const V = __vr; V.finishHeist = V.finishEscape = () => {}; if (V.name !== 'escape') await V.go('escape', { run: V.fakeRun(place, { seed, tier: 3 }) });
      await import('/tools/bots/core.js'); await import('/tools/bots/road.js'); const E = V.cur, v = E.van, body = new __bots.Body(E, { skill: 'good', road: 'good', seed: 7 }), drv = [{ ...__bots.drivers.get('road'), mem: {} }];
      let hz = 30; const one = (thr) => { V.input.bot = { ...body.step(1 / hz, drv), action: thr, tool: false, throw: false }; v.hp = v.maxHp; V.step(1 / hz); }, ok = () => E.t > 8 && !v.air && E.police.list.filter((p) => p.mode !== 'wreck' && p.mode !== 'parked' && v.s - p.s > 1 && v.s - p.s < 34).length >= cops;
      for (let k = 0; !ok() && k < 2400 && !E.over; k++) one(false); hz = 60; const Q = [...throws]; for (let i = 0; i < at * 60; i++) { const go = Q.length && i / 60 >= Q[0] && E.throwCd <= 0; if (go) Q.shift(); one(!!go); }
      if (E.mirror.quad) E.mirror.quad.visible = false; document.getElementById('ui').style.visibility = 'hidden'; V.engine.trauma = 0;
    }, ...storm,
  },
};

/** 在页面里执行：摆机位、拍、叠标志，返回 png 的 base64 */
const paint = async (a) => {
  const V = __vr, S = V.cur, E = V.engine, over = a.w * a.h > 3e6 ? 1 : 2, out = Object.assign(document.createElement('canvas'), { width: a.w, height: a.h }), g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (a.cam) {
    const v = S.van, cam = S.camera, T = S.track, P = cam.position.clone(), at = (q, p) => T.pos(v.s + p[0], v.x + p[1], p[2], q), look = P.clone();
    if (a.hero && !S.__hero) {
      const { createCharacter } = await import('/src/art/characters.js'), h = (S.__hero = createCharacter({ kind: 'player', gear: { backpack: 3, gloves: 2, shoes: 2 } })); h.setBag(1); v.model.root.add(h.root); S.__eyes = (await import('/src/art/characterKit.js')).B.eyes;
    }
    if (S.__hero) S.__hero.root.visible = !!a.hero;
    if (a.hero) { const h = S.__hero, box = v.model.tall || 0; h.root.position.set(0, (a.hero.y ?? 2.12) + box, a.hero.on); h.root.rotation.y = (a.hero.turn * Math.PI) / 180; for (let i = 0; i < (a.hero.n ?? 40); i++) h.animate(1 / 30, { action: a.hero.act }); let eye = null; h.root.traverse((o) => { if (o.isSkinnedMesh) eye ||= o.skeleton.bones[S.__eyes]; }); for (let i = 0; eye && eye.scale.y < .9 && i < 12; i++) h.animate(1 / 30, { action: a.hero.act }); } // 正好在眨眼就等它睁开
    at(P, a.cam.eye); at(look, a.cam.look); cam.position.copy(P); cam.fov = a.cam.fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (a.cam.roll) cam.rotateZ((a.cam.roll * Math.PI) / 180); cam.updateMatrixWorld(true); E.trauma = 0; S.sky.position.copy(cam.position);
    for (const k in E.kick) E.kick[k] = 0; for (const k in E.hold) E.hold[k] = 0; const shot = E.shot(S.scene, cam, a.w * over, a.h * over); if (a.blur) g.filter = `blur(${a.blur}px)`; g.drawImage(shot, -(a.blur || 0) * 2, -(a.blur || 0) * 2, a.w + (a.blur || 0) * 4, a.h + (a.blur || 0) * 4); g.filter = 'none';
  }
  if (a.dim) { // 标志背后压暗一圈；没有标志就整张压暗
    if (!a.logo) { g.fillStyle = `rgba(12,24,28,${a.dim})`; g.fillRect(0, 0, a.w, a.h); } else { const x = a.logo.x * a.w, y = a.logo.y * a.h, r = a.w * a.logo.w * .85, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(12,24,28,${a.dim})`); q.addColorStop(.55, `rgba(12,24,28,${a.dim * .7})`); q.addColorStop(1, 'rgba(12,24,28,0)'); g.fillStyle = q; g.fillRect(0, 0, a.w, a.h); }
  }
  if (a.logo) {
    const { LAYOUT } = await import('/src/ui/logo.js'), svg = LAYOUT[a.logo.kind](), [, , vw, vh] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number), k = Math.min((a.w * a.logo.w) / vw, (a.h * a.logo.h) / vh), w = vw * k, h = vh * k, img = new Image(w, h);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${w}" height="${h}" `)); await img.decode(); g.drawImage(img, a.w * a.logo.x - w / 2, a.h * a.logo.y - h / 2, w, h);
  }
  return out.toDataURL('image/png').split(',')[1];
};
/** 标志在商店里真正出现的几种小尺寸：上面一排扁的，下面一排方的 */
const SMALL = [[462, 174], [231, 87], [184, 69], [120, 45], [92, 35]];
export const LOGOS = {
  paint: (page, a) => page.evaluate(paint, a),
  async small(page) {
    await page.evaluate(async (list) => {
      const { LAYOUT } = await import('/src/ui/logo.js'), box = document.createElement('div'); box.id = 'small'; box.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#1b2838;display:flex;flex-wrap:wrap;gap:14px;padding:14px;align-content:flex-start';
      for (const kind of ['wide', 'block']) for (const [w, h] of list) { const c = document.createElement('div'); c.style.cssText = `width:${w}px;height:${h}px;background:radial-gradient(#2a7a72,#0e3a3c);display:grid;grid-template:100%/100%;place-items:center;overflow:hidden`; c.innerHTML = LAYOUT[kind](); const s = c.firstElementChild; s.style.cssText = 'width:94%;height:94%;filter:none'; box.append(c); }
      document.body.append(box); await new Promise((r) => { setTimeout(r, 300); });
    }, SMALL);
    return page.screenshot({ timeout: 60000 });
  },
};
