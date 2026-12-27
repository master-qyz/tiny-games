# 音乐与音效（src/audio、dev/audio.*、tests/audio.test.ts）
做完：合成乐器（dsp/synth）、鼓机与转场（dsp/drums）、界面器物声（dsp/ui）、九海 + 标题/家/港口/夜市/Freestyle/结局 + 8 Headliner + 8 Titan 的谱（score/*）、自适应编曲（music.ts）、和弦跟随的音效（sfx.ts）。
已做：全部曲目试渲、按 K 加权响度与频谱校过；290 个音效逐个量过；tests/audio.test.ts 按新要求重写。
正在做：dev/audio 页面、每首 36 秒 wav、内存与真浏览器核对。
试渲：`node dev/audio.cli.mjs <曲目|all> [--check] [--part=v|c|d] [--story] [--wav]`
给同事的接口（追加，不改旧的）：
- `audio.bands()`：[底鼓, 军鼓/拍手, 高频, 旋律] 0..1，已对齐到耳朵听见的时刻；静音或没有曲子时按 bpm 温和脉动。每帧直接写进 `U.uBeat`。
- `audio.beat()`：{bpm, phase, bar, pos}，同样对齐到耳朵。
- `audio.calm(true/false)`：抛竿等口时抽掉鼓；不调也会自己进出。
- 场景新增 `'afterparty'`（雾里的夜市）。
- 音效 id 全部保留。
