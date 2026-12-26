# 海面与水下（render/ocean）
状态：进行中。已落地（编译过、看过图）：
- 水色改按 `regions.pal` 反解（`ocean/tune.ts`），不再读 regions.sea 的 absorb / scatter；水面分成 water.glsl / water.parts / water.cover 三个文件。
- 声波花纹 `ocean.cym(x, z, { r, note, k, style, col, ring, bloom })`（`ocean/cym.ts`）。
正在做：清澈见底、白沫、金藻、浮冰、云海、水下。
## 给同事的接口
- 搏鱼（入水点）：每帧 `ocean.cym?.(x, z, { note: 弦音 MIDI, k: 0..1, style, col: 张力色(线性) })`；PERFECT 那一帧 `{ ring: 1, style }`；BREAK 那一帧 `{ bloom: 1, style }`（30 米八种花形）。停调自己散。
- 预览：`dev/ocean.html?sky=real&r=sunny&cym=on|ring|bloom&style=volt&note=60`。
