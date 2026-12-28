# 灵幻万界配乐

在项目根目录运行 `python3 -B art/music/render.py`。需要 Python 3.10+、NumPy、SciPy、FluidSynth、FluidR3 GM 和带原生 AAC 编码器的 FFmpeg。按曲目串行执行，重建一部分可在命令末尾追加曲名，如 `title verdant battle`。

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
|title|79.993|-18.1|-4.6|-19.9~-16.4|1780|0.88%|0.001161|-0.05|-0.79|
|verdant|76.045|-20.1|-7.6|-21.9~-18.5|1318|0.15%|0.001784|+0.02|-0.12|
|battle|70.589|-17.1|-4.6|-18.3~-16.1|1690|0.47%|0.001172|-0.11|-0.90|
|ember|63.298|-20.1|-4.9|-22.0~-18.7|1651|0.29%|0.000855|+0.20|+0.17|
|frost|83.476|-20.1|-5.3|-22.8~-17.9|1225|0.29%|0.000552|+0.13|+0.40|
|tide|68.569|-20.1|-7.2|-22.4~-18.3|1103|0.07%|0.000394|+0.22|-0.14|
|sky|60.627|-20.1|-6.9|-21.8~-18.8|1543|0.46%|0.001196|+0.18|-0.19|
|shade|81.131|-20.1|-6.7|-22.3~-17.4|1268|0.22%|0.002769|-0.23|-0.13|
|gear|69.195|-20.0|-5.9|-21.3~-18.7|1390|0.21%|0.002648|-0.05|+0.25|
|primal|73.839|-20.1|-7.3|-22.0~-18.5|1220|0.10%|0.000589|+0.11|+0.56|
|tomb|85.960|-20.1|-6.1|-22.9~-18.5|1360|0.20%|0.000732|-0.01|-0.11|
|mirage|65.457|-20.1|-7.7|-22.1~-18.1|1029|0.09%|0.000839|+0.01|+0.34|
|maw|82.292|-20.1|-5.0|-22.5~-17.9|1088|0.05%|0.001904|-0.13|-0.14|
|boss|64.853|-16.1|-3.3|-17.1~-14.6|1671|0.35%|0.002905|-0.27|+0.02|

## 采样来源与许可

FluidR3 GM（FluidR3_GM.sf2），Frank Wen，MIT License。项目只分发渲染后的配乐。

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
