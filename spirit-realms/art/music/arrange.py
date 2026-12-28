"""八分音符网格 → 分声部的演奏事件 → MIDI 0。"""
import math
import random
import re
import struct
from dataclasses import dataclass
from itertools import combinations

PC = dict(zip('CDEFGAB', [0, 2, 4, 5, 7, 9, 11]))
QUALITY = {
    '': (0, 4, 7), 'm': (0, 3, 7), 'sus': (0, 5, 7), '2': (0, 2, 7),
    '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), '7': (0, 4, 7, 10),
    'maj': (0, 4, 7, 11), 'm7': (0, 3, 7, 10), '9+': (0, 4, 7, 14),
    'm9': (0, 3, 7, 10, 14), '7sus': (0, 5, 7, 10), '5': (0, 7),
}
# GM 从 0 起算，第二列补偿采样间的响度差。
GM = dict(pno=(0, 109), ep=(4, 96), box=(10, 76), vib=(11, 91), mar=(12, 94),
          dul=(15, 87), nylon=(24, 111), steel=(25, 95), ab=(32, 90), eb=(33, 92),
          vc=(42, 79), pizz=(45, 103), harp=(46, 104), str=(48, 84), slow=(49, 80),
          horn=(60, 89), ob=(68, 73), bn=(70, 86), cl=(71, 82), fl=(73, 82),
          pan=(75, 77), shak=(77, 78), biwa=(106, 83), koto=(107, 94), kit=(0, 84))
PPQ = 960
SR = 44100


def pc(name):
    return (PC[name[0].upper()] + int(name[-1] in '#s') - int(name[-1:] == 'v' or name[1:] == 'b')) % 12


def harmony(symbol):
    name, _, slash = symbol.partition('/')
    root, quality = re.fullmatch(r'([A-G][b#]?)(.*)', name).groups()
    bass = 35 + (pc(slash or root) - 35) % 12
    return bass, [(pc(root) + n) % 12 for n in QUALITY[quality]]


def melody(bar):
    units = re.findall(r'[a-gA-G][sv]?,?|[.-]', bar)
    assert ''.join(units) == bar, bar
    notes = []
    for t, k in enumerate(units):
        if k == '-':
            notes[-1][1] += 1
        elif k != '.':
            n = k.rstrip(',')
            notes.append([t, 1, 60 + pc(n) + 12 * (k[0].isupper() - k.endswith(','))])
    return len(units), notes


def parse(score):
    lines = [l.split() for l in score.lines.splitlines() if l.strip()]
    out = []
    size = len(score.figures.split()[0])
    for chords, tune in zip(lines[::2], lines[1::2], strict=True):
        assert len(chords) == len(tune) == 8, (chords, tune)
        for chord, bar in zip(chords, tune):
            n, notes = melody(bar)
            assert n == size, (len(out)+1, bar, n, size)
            out.append((*harmony(chord), notes))
    assert len(out) == len(score.solo.split()) * 8
    return out


@dataclass
class Note:
    bar: int
    ch: int
    start: float
    end: float
    pitch: int
    vel: int


def parallel(a, b, x, y):
    return a != x and a-b == x-y and (a-b) % 12 == 0


def voices(bars):
    # 两条内声部优先保留共同音，避开旋律长音的小二度、小九度与平行八度。
    last, old = (53, 60), None
    for bass, pcs, line in bars:
        top = line[0][2] if line else None
        def cost(pair):
            a, b = pair
            v = abs(a-last[0]) + abs(b-last[1]) + 0.45*(abs(a-53)+abs(b-61))
            for p, q in zip(pair, last):
                if p % 12 not in (pcs[1], pcs[-1]):
                    v += 2
                if old and (parallel(q, old[0], p, bass) or
                            (old[1] and top and parallel(q, old[1], p, top))):
                    v += 80
                v += sum(40 for _, d, m in line if abs(m-p) in (1, 13) and d > 1)
            return v
        opts = combinations([m for m in range(48, 68) if m % 12 in pcs], 2)
        last = min((x for x in opts if 3 <= x[1]-x[0] <= 10), key=cost)
        old = bass, top
        yield last


def drums(style, i, u):
    end, section = i % 8 == 7, i // 8
    if style in ('run', 'siege'):
        # 底鼓错开军鼓，过门先收踩镲再落嗵鼓。
        heavy = style == 'siege'
        kicks = ((0, 1.5, 3, 4.5, 5.5), (0, 1, 3.5, 4, 7)) if heavy else ((0, 3, 4.5), (0, 1.5, 4, 5.5))
        for t in kicks[i % 2]:
            if t < 5 or not end:
                yield t, 36, 91 if not t else 80
        for t in ([4] if section == 2 else [2, 6]):
            yield t, 38, 78
        for t in range(6 if end else 8):
            yield t, 42, 36 if t % 2 else 51
        if end:
            for t, n in enumerate([48, 47, 45, 41]):
                yield 6+t/2, n, 61+t*6
        elif i % 8 == 0:
            yield 0, 49, 47
        elif i % 4 == 3:
            yield 7.5, 38, 39
    elif style in ('walk', 'field', 'gear', 'sand', 'pulse', 'soar'):
        if style not in ('walk', 'soar') or section:
            yield 0, 36, 57
            if i % 2 and not end:
                yield u/2+0.5, 36, 46
        for t in ([2, 6] if style in ('field', 'gear') else [u/2]):
            yield t, 37 if style != 'sand' else 64, 43
        if section != 2 or style == 'gear':
            for t in range(1, u, 2):
                yield t, 42 if style == 'gear' else 70, 29 + t
        if end:
            yield u-1, 45, 46
    elif style in ('deep', 'earth') and (section or i % 2 == 0):
        yield 0, 41, 56
        if i % 2:
            yield u-2, 45, 42


def arrange(name, s):
    bars = parse(s)
    rng = random.Random(name)
    u = len(s.figures.split()[0])
    drive = s.groove in ('run', 'siege')
    # 周期量化到完整 AAC 帧，MIDI 用实际周期回推微秒数。
    frames = round(len(bars)*u*30/s.bpm*SR/1024)*1024
    unit = frames / SR / (len(bars)*u)
    leads = list(dict.fromkeys(s.solo.replace('/', ' ').split()))
    band = s.band.split()
    inst = leads + [None]*(4-len(leads)) + band + ['kit', 'str']
    assert len(inst) == 11
    events, notes = [], []

    def cc(t, ch, k, v):
        events.append((t, bytes([176+ch, k, v])))

    for ch, key in enumerate(inst):
        if not key:
            continue
        program, level = GM[key]
        if ch != 9:
            events.append((0, bytes([192+ch, program])))
        pan = [66, 57, 70, 60, 42, 86, 81, 64, 55, 64, 75][ch]
        wet = [49, 54, 54, 52, 38, 47, 62, 12, 55, 19, 31][ch]
        for k, v in [(7, level), (10, pan), (91, wet), (11, 110), (64, 0)]:
            cc(0, ch, k, v)

    for i, ((bass, pcs, line), pad) in enumerate(zip(bars, voices(bars))):
        section, j = divmod(i, 8)
        solo = s.solo.split()[section].split('/')
        ch = leads.index(solo[0 if j < 4 else -1])
        end = j in (3, 7)
        swing = {'field': .085, 'gear': .04, 'sand': .025}.get(s.groove, 0)
        def note(c, t, d, p, v):
            start = i*u+t + (swing if t % 2 == 1 else 0)
            start = max(0, start+rng.uniform(-.009, .009)/unit) if start else 0
            stop = min((i+1)*u-.03, start+d+rng.uniform(-.015, .015)/unit)
            notes.append(Note(i, c, start, stop, p, round(v+rng.uniform(-4, 4))))

        for c in [ch, 4, 5, 8]:
            for k in range(u):
                curve = 106 + 7*math.sin(math.pi*(j%4+k/u)/4)
                if c == 8:
                    curve += 9*math.sin(math.pi*k/u)-6
                cc(i*u+k, c, 11, round(curve))
            if c == 4 and inst[c] != 'pizz':
                cc(i*u+.04, c, 64, 90)
                cc(i*u+u-.18, c, 64, 0)

        for t, d, m in line:
            legato = .025/unit if d > 1 else -.07
            if inst[ch] == 'str' and drive and d == 1:
                legato = -.19
            note(ch, t, d+legato, m, (85 if drive else 75) + (3 if not t else -2 if t%2 else 0)
                 - (5 if end else 0) - max(0, m-73))

        # 和弦分解在中音区就近换位，抽掉句尾的音，把空隙交给答句。
        ladder = [n for n in range(48, 82) if n % 12 in pcs]
        shape = s.figures.split()[section]
        played = []
        for t, n in enumerate(shape):
            if n == '.' or (end and t >= u-2):
                continue
            idx = int(n) + (1 if j in (2, 5) else 0)
            m = ladder[idx]
            if any(abs(m-p) in (1, 13) for p in list(pad)+[x[2] for x in line]+played):
                continue
            played.append(m)
            note(4, t, 1.28 if not drive else .85, m, (66 if drive else 60) - (6 if t%2 else 0))
        if section or j >= 4:
            for t in ([1, u-2] if section % 2 else [u/2+.5]):
                for k, p in enumerate(pad):
                    note(5, t+.045*k, .68 if drive else .84, p, 55 if section != 2 else 46)
        # 句间的空位由拨弦接住，三首主题各有独立答句。
        reply = {
            'field': ([4, 3, 5], [5, 4, 2]),
            'walk': ([3, 5, 6], [6, 4, 3]),
            'run': ([2, 3, 2], [3, 4, 3]),
            'gear': ([5, 3, 5], [4, 2, 4]),
            'dream': ([4, 6, 5], [5, 4, 6]),
        }.get(s.groove, ([5, 4, 3], [3, 4, 6]))
        if end or not line or (line[-1][0]+line[-1][1] <= u-2):
            for t, k in enumerate(reply[j != 3]):
                if not any(abs(ladder[k]-p) in (1, 13) for p in played+list(pad)+[x[2] for x in line]):
                    note(6, u-3+t, .78, ladder[k], 53-3*t)
        if not drive or section in (2, 4):
            for k, p in enumerate(pad):
                note(8, .04+.03*k, u-.24, p, (49 if section != 1 else 54) + 2*k)
        if drive:
            for t, n in enumerate(('01021012', '120.2101', '0.2.1.21', '001.2102', '01210231')[section]):
                if n != '.' and not (j == 7 and t > 5):
                    note(10, t, .68, ladder[int(n)], 82 if t % 3 == 0 else 69)
        fifth = 36 + (pcs[0]+7) % 12
        if fifth < bass:
            fifth += 12
        if drive:
            rhythm = [(0, 2.55, bass), (3, .77, bass), (4, 1.4, fifth), (6, 1.66, bass)]
        elif s.groove in ('field', 'gear', 'walk', 'soar', 'sand', 'pulse'):
            rhythm = [(0, u/2-.44, bass), (u/2, 1.62, fifth if not end else bass)]
            if j % 2 and u == 8 and not end:
                rhythm.append((6.5, 1.18, bass))
        else:
            rhythm = [(0, u-.6, bass)]
        for t, d, p in rhythm:
            note(7, t, d, p, (86 if drive else 64) - (7 if t else 0))
        for t, p, v in drums(s.groove, i, u):
            note(9, t, .4, p, v)

    # 同键重奏前抬手，避免前一音的 note-off 截断后一音。
    held = {}
    for n in sorted(notes, key=lambda x: x.start):
        key = n.ch, n.pitch
        if key in held:
            prev = held[key]
            prev.end = min(prev.end, n.start-.035)
        held[key] = n
    audit(bars, notes, unit, u, events)
    for n in notes:
        assert n.start < n.end
        events.extend([(n.start, bytes([144+n.ch, n.pitch, n.vel])), (n.end, bytes([128+n.ch, n.pitch, 0]))])
    return midi(events, unit, len(bars)*u), frames


def audit(bars, notes, unit, u, events):
    pitched = [n for n in notes if n.ch != 9]
    count = [sum(n.bar == i for n in notes) for i in range(len(bars))]
    strong, miss, clashes = 0, [], []
    for i, (_, pcs, line) in enumerate(bars):
        for t in (0, u//2):
            for a, d, m in line:
                if a <= t < a+d:
                    strong += 1
                    if m % 12 not in pcs:
                        miss.append((i+1, t, m))
    # 计入踏板实际延音，遍历所有声部而非仅比较固定轨道。
    active = []
    pedal = {c for _, e in events for c in range(9) if e == bytes([176+c, 64, 90])}
    for n in sorted(pitched, key=lambda x: x.start):
        off = max(n.end, (n.bar+1)*u-.18) if n.ch in pedal else n.end
        active = [(x, b) for x, b in active if b > n.start]
        for x, b in active:
            if abs(n.pitch-x.pitch) in (1, 13) and (min(off, b)-n.start)*unit > .3:
                clashes.append((n.bar+1, x.ch, x.pitch, n.ch, n.pitch))
        active.append((n, off))
    print('密度', *count, '音域', min(n.pitch for n in pitched), max(n.pitch for n in pitched))
    mel = [m for _, _, line in bars for _, _, m in line]
    steps = sum(abs(a-b) <= 2 for a, b in zip(mel, mel[1:]))
    octaves = [i+1 for i,(b,_,line) in enumerate(bars) if line and bars[i-1][2] and
               parallel(bars[i-1][0], bars[i-1][2][0][2], b, line[0][2])]
    print(f'级进及同音 {steps/(len(mel)-1):.1%} 首音与低音平行八度', octaves)
    print(f'强拍和弦音 {1-len(miss)/strong:.1%}', miss, '撞音', len(clashes), clashes)
    assert not clashes and not octaves


def vlq(n):
    a = [n & 127]
    while n > 127:
        n >>= 7
        a.insert(0, 128 | (n & 127))
    return bytes(a)


def midi(events, unit, length):
    data = bytearray(b'\x00\xff\x51\x03' + round(2e6*unit).to_bytes(3, 'big'))
    last = 0
    for t, e in sorted(events, key=lambda z: z[0]):
        tick = round(t*PPQ/2)
        data.extend(vlq(tick-last) + e)
        last = tick
    data.extend(vlq(round((length+5/unit)*PPQ/2)-last) + b'\xff\x2f\x00')
    return b'MThd' + struct.pack('>IHHH', 6, 0, 1, PPQ) + b'MTrk' + struct.pack('>I', len(data)) + data
