# 鱼（src/render/fish/*、dev/fish.*）
已完成（编译过，场景里看过一眼）：
- 皮肤：主鱼换 Physical 清漆 0.6；鱼群仍是 Standard。水下亮边、薄膜背光、珠光色相最多偏 40 度。
- 发光纹：均衡器条、波形在片元里现算（`neon.glsl.ts`），跟 `U.uBeat`；`setFx('glow', v)` 与招式让它抬高。白天自动 ×3，拍子幅度 ≤ 35%。
- 烘焙花纹：graffiti（喷漆）、panels（几何色块）三色；壳类用静态 eq / waveform。
- 逐种解剖 `anatomy.ts`（约 45 种的头形、眼位、口裂、鳍）；小鱼大眼睛。
- 去掉须、鹿角、祥云鳍、锦鲤与龙两种体型的专属部件（类型还留在 core/types.ts，数据里没人用）。
- 鲸、鲸鲨、atlas、crescendo 嘴里叼条纹浮球。
- 立绘走 `GLSL_TONE`。

- 立绘：图鉴与起鱼卡曾是空白（主画面的阴影比较图被小渲染器拿去采样，GL 报类型不符），已修；机位逐体型重调。
- 156 种联系表已过四轮：鳐按种分头形（鹰鳐、蝠鲼头鳍、电鳐圆盘）、鮟鱇的嘴朝前、海天使与僧帽水母与镜球单做、三脚架鱼有三根长腿、印鱼有吸盘、龟甲一片一色。
- 动过数据里的 look 数值（只是数）：daydream / molamola 体高、nebula 星点密度、glider 条纹量、swordfish 头长。

正在做：dev/scene.html 各海域水下验收、夜里发光纹不糊、终图。
接下来：q=low 与 iPad 各看一张，性能数字。

## 接口
- `portrait(sp, w, h, { shadow, gold, bg })`：`bg: true` 按鱼的配色铺鲜亮渐变底，`bg: ['#上', '#下']` 自定；不给就是透明底，和以前一样。
- 材质的混合把 alpha 写成 0.5（时间抗锯齿的反应值），由鱼自己在 onBeforeRender 里管，别处不用动。
