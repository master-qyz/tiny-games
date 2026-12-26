# 音乐与音效（src/audio、dev/audio.*、tests/audio.test.ts）
正在做：合成乐器与鼓机、每海一首、自适应编曲。旧的预渲染采样库（bank / graph / worker）保留，乐器、谱、配方全换。
给同事的接口（追加，不改旧的）：
- `audio.bands()`：[底鼓, 军鼓/拍手, 高频, 旋律] 0..1，已对齐到耳朵听见的时刻；静音或没有曲子时按 bpm 温和脉动。每帧直接写进 `U.uBeat`。
- `audio.beat()`：{bpm, phase, bar, pos}，同样对齐到耳朵。
- 音效 id 全部保留。
