# 海面与水下（render/ocean）
状态：第二轮打磨中（02:45 起，首版已可用；首版最终图在 `.shots/final/ocean/`；引擎写「完成」之后九海各重看过一张）。已落地：
- 水色改按 `regions.pal` 反解（`ocean/tune.ts`），不再读 regions.sea 的 absorb / scatter；水面分成 water.glsl / water.parts / water.cover 三个文件。
- 声波花纹 `ocean.cym(x, z, { r, note, k, style, col, ring, bloom })`（`ocean/cym.ts`）。
- 浮冰（`ocean/floes.ts`，aurora 自动开，绕船让开）、金藻毯、云海三色（白粉 / 薰衣草 / 天蓝）、浪冠白沫、碎金、局部灯光条、平面反射接口（`planar()`）已接上。
- 九海合景已逐张看过（mid），霓虹与 hush 用引擎的平面反射（`engine.planar`，由 ocean.update 开关）。CPU 高度契约自检通过（sunny mid、voltage high）。
- 泄漏自检（三海 × low/mid 来回切三遍）纹理与几何数不变。
- 给引擎：水面 alpha 写 0.12~0.27（离镜头近的大），水下后期把 alpha 压到 ≤0.12，云海 0.25；水下光束与云海改用 `uBlue`/`uFrame` 抖动。
- 给地形：水面按深度图判断有没有水（`shoreAt` 的 x > 0.03 就当有水），海床网格允许与深度图差几厘米。
- 未做：入海口熔岩的水下自发光与蒸汽（只有热水带和岸上灯的反光）；low 档没有平面反射、焦散与光束，只补了平均亮度。
## 给同事的接口
- 搏鱼（入水点）：每帧 `ocean.cym?.(x, z, { note: 弦音 MIDI, k: 0..1, style, col: 张力色(线性) })`；PERFECT 那一帧 `{ ring: 1, style }`；BREAK 那一帧 `{ bloom: 1, style }`（30 米八种花形）。停调自己散。
- 预览：`dev/ocean.html?sky=real&r=sunny&cym=on|ring|bloom&style=volt&note=60`。
