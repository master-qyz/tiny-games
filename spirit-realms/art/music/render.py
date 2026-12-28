"""串行渲染。所有测量都从成品重新解码。"""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys
import tempfile
import warnings

import numpy as np
from scipy.io import wavfile
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, sosfilt

from arrange import SR, arrange
from scores import songs

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'src/client/assets/music'
INDEX = ROOT/'src/client/audio/loops.json'
WORK = Path(os.getenv('WORK', Path(tempfile.gettempdir())/'spirit-music'))
SF = os.getenv('SOUNDFONT') or Path(shutil.which('fluidsynth')).resolve().parents[1]/'share/sounds/sf2/FluidR3_GM.sf2'
FF = ['ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-threads', '1', '-filter_threads', '1']
RAW = ['-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-']


def measure(x, true=False):
    result = sp.run(FF + RAW + ['-af', 'ebur128=peak=true' if true else 'ebur128',
                    '-f', 'null', '-'], input=x.astype('<f4').tobytes(), stderr=sp.PIPE, check=True)
    log = result.stderr.decode()
    summary = log.split('Summary:')[-1]
    integrated = float(re.search(r'I:\s+([-\d.]+)', summary)[1])
    peak = float(re.search(r'Peak:\s+([-\d.]+)', summary)[1]) if true else None
    short = [float(s) for s in re.findall(r' S:\s*([-\d.]+)\s+I:', log) if float(s) > -70]
    return integrated, peak, short


def master(path, length, target):
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', wavfile.WavFileWarning)
        sr, wave = wavfile.read(path)
    assert sr == SR and length < len(wave) < length*2
    x = wave[:length].copy()
    x[:len(wave)-length] += wave[length:]
    # 周期延拓后滤波，首拍和其余各拍使用同样的滤波器状态。
    sos = butter(2, [32, 14900], 'bandpass', fs=SR, output='sos')
    x = sosfilt(sos, np.vstack((x[-SR:], x)), axis=0)[SR:]
    level = np.mean(x.reshape(-1, 1024, 2)**2, axis=(1, 2))
    smooth = gaussian_filter1d(level, SR/1024, mode='wrap')
    trim = np.clip((level.mean()/smooth)**.22, .75, 1.38)
    x *= np.interp(np.arange(length), np.arange(len(trim))*1024+512, trim, period=length)[:, None]
    return x * 10**((target-measure(x)[0])/20)


def seam(x, n):
    # 首播从第零帧开始。尾端续写首拍，找压缩后双声道波形与局部斜率同时匹配处。
    i = np.arange(512, 8100)
    jump = np.max(abs(x[i]-x[n+i-1]), axis=1)
    err = np.max(abs(x[i]-x[i+n]), axis=1)
    slope = np.max(abs((x[i+1]-x[i])-(x[n+i-1]-x[n+i-2])), axis=1)
    energy = np.cumsum(np.mean(x.astype(float)**2, axis=1))
    def rms(w):
        left = energy[n+i-1]-energy[n+i-w-1]
        right = energy[i+w-1]-energy[i-1]
        return 10*np.log10(right/left)
    r, r2 = rms(441), rms(1323)
    cost = jump + err*.6 + slope*.3 + .009*abs(r) + .005*abs(r2)
    k = cost.argmin()
    return int(i[k]), jump[k], r[k], r2[k]


def spectrum(x):
    blocks = x[:len(x)//4096*4096].reshape(-1, 4096, 2)
    mag = abs(np.fft.rfft(blocks*np.hanning(4096)[None, :, None], axis=1))
    hz = np.fft.rfftfreq(4096, 1/SR)
    energy = (mag**2).sum(axis=(0, 2))
    return np.average(hz, weights=mag.sum(axis=(0, 2))), energy[hz > 4000].sum()/energy.sum()


def render(name):
    print(name, flush=True)
    mid, n = arrange(name, songs[name])
    midi, wav, file = [WORK/(name+ext) for ext in ('.mid', '.wav', '.m4a')]
    midi.write_bytes(mid)
    sp.run(['fluidsynth', '-ni', '-F', wav, '-T', 'wav', '-O', 'float', '-r', str(SR),
            '-C', '0', '-g', '0.55', SF, midi], check=True, stdout=sp.DEVNULL)
    target = {'battle': -17, 'boss': -16, 'title': -18}.get(name, -20)
    x = master(wav, n, target)
    gain, ceiling = 1, .66
    for _ in range(4):
        y = x*gain
        high = abs(y) > .5
        y[high] = np.sign(y[high])*(.5+(ceiling-.5)*np.tanh((abs(y[high])-.5)/(ceiling-.5)))
        sp.run(FF + ['-v', 'error', '-y'] + RAW + ['-c:a', 'aac', '-profile:a', 'aac_low',
               '-b:a', '92k', '-movflags', '+faststart', file],
               input=np.vstack((y, y[:10240])).astype('<f4').tobytes(), check=True)
        data = sp.check_output(FF + ['-v', 'error', '-i', file, '-f', 'f32le', '-'])
        decoded = np.frombuffer(data, '<f4').reshape(-1, 2)
        assert len(decoded) == n+10240
        start, jump, r10, r30 = seam(decoded, n)
        loud, peak, short = measure(decoded, True)
        if peak <= -1.6 and abs(target-loud) <= .2:
            break
        gain *= 10**((target-loud)/20)
        if peak > -1.6:
            ceiling *= .93
    center, treble = spectrum(decoded[start:start+n])
    print('短时 LUFS（3 秒窗，每秒）', *short[::10])
    print(f'{name} {n/SR:.3f}s {file.stat().st_size}B {loud} LUFS {peak} dBTP '
          f'S={min(short)}~{max(short)} 质心={center:.0f}Hz >4k={treble:.2%} '
          f'接缝={start} Δ={jump:.6f} RMS10={r10:+.2f} RMS30={r30:+.2f}dB', flush=True)
    assert peak <= -1.5 and abs(target-loud) <= .3 and file.stat().st_size <= 1100000
    assert jump < .006 and abs(r10) < 1 and abs(r30) < 1.5
    (OUT/file.name).write_bytes(file.read_bytes())
    return dict(loopStart=start/SR, loopEnd=(start+n)/SR)


if __name__ == '__main__':
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    index = json.loads(INDEX.read_text()) if INDEX.exists() else {}
    for name in sys.argv[1:] or songs:
        index[name] = render(name)
    INDEX.write_text(json.dumps({k: index[k] for k in songs if k in index}, indent=2)+'\n')
