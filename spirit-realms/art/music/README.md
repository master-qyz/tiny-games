# 灵幻万界配乐

12 首都用 Suno 生成，原件是 WAV：`title verdant ember frost tide sky shade gear primal realm battle boss`，三处秘境共用 `realm`。

## 剪成循环

1. 找出能无缝接回去的一段：长度是整数小节，接点两侧的节拍、和声、音色都相近，循环头落在一次明显的起音前 25 毫秒。
2. 接点前最多 0.35 秒做等功率交叠，把循环头之前的声音叠进循环尾。
3. 循环尾之后续写循环头，至少 10240 个样本，再补到总样本数为 1024 的整数倍，免得解码器差一帧时断开。
4. 响度对齐到旧版配乐（野外约 -20 LUFS，战斗约 -17，界主约 -16），编成 44.1 kHz、104 kbps 的 AAC。
5. 起止秒数写进 `src/client/audio/loops.json`（`loopStart`、`loopEnd`、`length`）。游戏先放一遍前奏，之后只循环 `loopStart`～`loopEnd`。

换曲子时照此重剪并改 `loops.json`，不必改代码；`tests/audio-tracks.test.ts` 核对样本数、循环点与体积。每首不超过 105 秒、1.5 MB。

青岚界是例外（124 秒、1.7 MB 以内）：曲子按草甸、湖溪、鹿鸣河谷、古木林、石笋青山、望云崖依次换配器，循环取整 44 小节，从望云崖直接接回草甸，把这一趟走完。
