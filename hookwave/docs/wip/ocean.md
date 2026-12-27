# 海面与水下（render/ocean）
状态：进行中。已落地（编译过、看过图）：
- 水色改按 `regions.pal` 反解（`ocean/tune.ts`），不再读 regions.sea 的 absorb / scatter；水面分成 water.glsl / water.parts / water.cover 三个文件。
- 声波花纹 `ocean.cym(x, z, { r, note, k, style, col, ring, bloom })`（`ocean/cym.ts`）。
- 浮冰（`ocean/floes.ts`，aurora 自动开，绕船让开）、金藻毯、云海三色（白粉 / 薰衣草 / 天蓝）、浪冠白沫、碎金、局部灯光条、平面反射接口（`planar()`）已接上。
- 九海合景已逐张看过（mid），霓虹与 hush 用引擎的平面反射（`engine.planar`，由 ocean.update 开关）。CPU 高度契约自检通过（sunny mid、voltage high）。
正在做：岸线推浪近看、水下、high / low / ipad 各看一遍，最后校色。
## 给同事的接口
- 搏鱼（入水点）：每帧 `ocean.cym?.(x, z, { note: 弦音 MIDI, k: 0..1, style, col: 张力色(线性) })`；PERFECT 那一帧 `{ ring: 1, style }`；BREAK 那一帧 `{ bloom: 1, style }`（30 米八种花形）。停调自己散。
- 预览：`dev/ocean.html?sky=real&r=sunny&cym=on|ring|bloom&style=volt&note=60`。
