# 灵幻万界配乐

现在有两种来源：

- **青岚界**（`verdant`）仍是自己写谱、用采样音色渲染的旧曲，新曲还在挑，重建方法见下文。
- **其余 11 首**（`title battle boss ember frost tide sky shade gear primal realm`）用 Suno 生成，原件是 WAV。剪法：找出能无缝接回去的一段，播完前奏后只循环这一段，起止秒数记在 `src/client/audio/loops.json`（`loopStart`、`loopEnd`、`length`）。成品是 44.1 kHz、104 kbps 的 AAC，总样本数补成 1024 的整数倍，尾部至少多留 10240 个样本，免得解码时吃掉接缝。三处秘境共用 `realm` 一首。

换曲子时重剪一遍并改 `loops.json`，不必改代码。

## 重建青岚界旧曲

在项目根目录运行 `python3 -B art/music/render.py`。需要 Python 3.10+、NumPy、SciPy、FluidSynth、FluidR3 GM 和带原生 AAC 编码器的 FFmpeg。按曲目串行执行，只重建这一首在命令末尾写 `verdant`。

默认从 FluidSynth 安装前缀的 `share/sounds/sf2` 找音色库，也可设置 `SOUNDFONT` 指定 SF2 文件。用 `WORK` 指定临时目录，缺省是系统临时目录下的 `spirit-music`。MIDI、浮点 WAV 和编码过程文件都留在该目录。成品写入 `src/client/assets/music`，循环点同步写入 `src/client/audio/loops.json`，二者需一起更新。

## 读谱与重建

- `scores.py` 每两行是一个八小节段落，上行和弦，下行旋律。每格八分音符，速度以四分音符为单位。小写从 C4 起，大写从 C5 起，后缀 `s` 升、`v` 降、逗号降八度，`-` 延音，`.` 休止。和弦 `maj` 表示大七，`9+` 表示加九，斜杠后为低音。
- `solo` 每段指定一件乐器或前后四小节各一件。分解型 `figures` 的数字是和弦音从低到高的索引。配器、内声部连接、手写 MIDI、表情、踏板和错拍见 `arrange.py`。GM 音色编号从零开始。
- `render.py` 按完整 AAC 帧数微调速度，保留五秒尾音并叠回开头。首播从第一拍开始，末尾续写开头的十帧。FFmpeg 按 MP4 编辑列表去除编码延迟后，在重复区找左右声道同时连续的采样点。循环起点和终点同步平移，周期不变。
- 每首打印逐小节起音数（含鼓）、音域（不含鼓）、级进及同音占比、首音与低音的平行八度、每半小节有旋律时的和弦音比例、计入踏板后持续超过 0.3 秒的小二度与小九度。输出的非和弦音坐标为小节号、格位和 MIDI 音高。
- 对成品解码，使用 FFmpeg ebur128 测综合响度、真峰值及三秒短时响度。另测频谱质心、4 kHz 以上能量、接缝两侧最大单通道相邻采样差和 10 / 30 毫秒立体声 RMS 差。短时曲线每秒打印一个值。

## 本版成品实测

|曲目|周期（秒）|LUFS|dBTP|短时 LUFS|质心 Hz|高频能量|采样差|10 ms 差 dB|30 ms 差 dB|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|verdant|76.045|-20.1|-7.6|-21.9~-18.5|1318|0.15%|0.001784|+0.02|-0.12|

## 采样来源与许可

FluidR3 GM（FluidR3_GM.sf2），Frank Wen，MIT License。项目只分发渲染后的青岚界旧曲。

Copyright © 2000-2002, 2008 Frank Wen

Copyright © 2008 Toby Smithe

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.
