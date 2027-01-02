"""Build the eight shoreline catches in metres with kit.py."""

import itertools
from math import cos, pi, radians, sin, sqrt

import bpy
from mathutils import Matrix

from kit import C, Vector, done, mat, mesh, pivot, start, tris

start()
V = Vector
TAU = pi * 2
ivory = '#fff4d8'
milk = '#fffdf1'
ink = '#291c42'
red = '#ff4830'
peach = '#ffa561'
jade = '#12b48c'
mint = '#74e79d'
sea = '#098f80'


# Batch the connected surfaces and small details on each rigid part together.
class Sculpt:
    def __init__(self):
        self.v = []
        self.f = []
        self.c = []

    def face(self, idx, c):
        self.f.append(idx)
        self.c.append(c)

    def loft(self, loops, colors, cap=True):
        # A single vertex denotes a pole. Each strip may have one colour per sector.
        ids = []
        for pts in loops:
            ids.append(list(range(len(self.v), len(self.v) + len(pts))))
            self.v.extend(pts)
        for i, (a, b) in enumerate(itertools.pairwise(ids)):
            col = colors if isinstance(colors, str) else colors[i]
            for j in range(max(len(a), len(b))):
                k = (j + 1) % max(len(a), len(b))
                face = ([a[0]] if len(a) == 1 else [a[j], a[k]]) + ([b[0]] if len(b) == 1 else [b[k], b[j]])
                self.face(face, col if isinstance(col, str) else col[j])
        if cap:
            for idx, i in [(ids[0], 0), (ids[-1], -1)]:
                col = colors if isinstance(colors, str) else colors[i]
                if len(idx) > 2:
                    self.face(idx, col if isinstance(col, str) else col[0])

    def oval(self, p, r, c, n=8, h=5, rot=None):
        p = V(p)
        if isinstance(r, (float, int)):
            r = (r,) * 3

        def pt(a, b):
            d = V((r[0] * cos(a) * cos(b), r[1] * sin(a) * cos(b), r[2] * sin(b)))
            return p + (rot @ d if rot is not None else d)

        self.loft(
            [
                [pt(j * TAU / n, pi * (i / h - 0.5)) for j in range(1 if i == 0 or i == h else n)]
                for i in range(h + 1)
            ],
            c,
        )

    def strand(self, pts, rs, c, n=7, axis=(0, 1, 0), flat=1, side=None):
        pts = list(map(V, pts))
        loops = []
        for i, p in enumerate(pts):
            a = (p - pts[i - 1]).normalized() if i else V()
            b = (pts[i + 1] - p).normalized() if i + 1 < len(pts) else V()
            t = (a + b).normalized()
            u = V(axis).cross(t).normalized()
            w = t.cross(u).normalized()
            loops.append(
                [p + rs[i] * (u * cos(j * TAU / n) + w * (flat * sin(j * TAU / n))) for j in range(n)]
                if rs[i]
                else [p]
            )
        self.loft(loops, c if side is None else [side] * (len(pts) - 1))

    def build(self, name, parent):
        cols = list(dict.fromkeys(self.c))
        obj = mesh(name, self.v, self.f, cols[0], parent=parent, smooth=True)
        for c in cols[1:]:
            obj.data.materials.append(mat(c))
        lut = {c: i for i, c in enumerate(cols)}
        for p, c in zip(obj.data.polygons, self.c):
            p.material_index = lut[c]
        return obj


def rot(axis, a):
    return Matrix.Rotation(radians(a), 3, axis)


def place(root, x, y, size, dim=0, hang=False):
    bpy.context.view_layer.update()
    objs = root.children_recursive
    pts = [o.matrix_world @ p.co for o in objs if o.type == 'MESH' for p in o.data.vertices]
    low = V(map(min, zip(*pts)))
    high = V(map(max, zip(*pts)))
    scale = size / (high - low)[dim]
    center = (low + high) * 0.5
    center.z = high.z if hang else low.z
    if hang:
        center.x = center.y = 0
    # Bake dimensions into geometry, keeping all pivot scales at 1.
    for o in objs:
        if o.type == 'MESH':
            o.data.transform(
                Matrix.Diagonal((scale, scale, scale, 1)) @ Matrix.Translation(-center) @ o.matrix_world
            )
            o.matrix_world = Matrix.Identity(4)
    for o in objs:
        if o.type == 'EMPTY':
            at = (o.matrix_world.translation - center) * scale
            o.location = at
            for child in o.children:
                child.matrix_parent_inverse = Matrix.Translation(-at)
    root.location = (x, y, size if hang else 0)
    bpy.context.view_layer.update()
    count = sum(len(p.vertices) - 2 for o in objs if o.type == 'MESH' for p in o.data.polygons)
    print('piece', root.name, count, tuple(round(a * scale, 4) for a in high - low), flush=True)


# Scallop. The corrugations form both the silhouette and the sunburst pattern.
def scallop():
    root = pivot('Scallop', (0, 0, 0))
    hinge = (0, 0.112, 0.063)
    lid = pivot('ScallopTop', hinge, root)
    for sign in [1, -1]:
        s = Sculpt()
        top = sign == 1

        def point(j, t, height, relief=0, sign=sign, top=top):
            a = radians(59) * (j / 16 - 1)
            lobe = (0, 0.68, 1, 0.68)[j % 4]
            d = t * (0.306 - 0.097 * (abs(a) / 1.03) ** 3 + 0.018 * lobe)
            x = d * sin(a)
            y = d * cos(a)
            z = height + relief * lobe
            return V(hinge) + V((x, -y, sign * z + y * (0.179 if top else 0)))

        # Open arc strips meet along a scalloped lip. Cap the two straight edges.
        n = 32
        levels = [
            (0.36, 0.035, 0.009),
            (0.69, 0.047, 0.017),
            (0.925, 0.021, 0.013),
            (1, 0.004, 0.006),
            (0.995, -0.005, 0.003),
            (0.66, 0.017, 0.001),
        ]
        rows = (
            [[V(hinge) + V((0, 0, sign * 0.004))]]
            + [[point(j, *level) for j in range(n + 1)] for level in levels]
            + [[V(hinge) - V((0, 0, sign * 0.005))]]
        )
        ids = []
        for row in rows:
            ids.append(list(range(len(s.v), len(s.v) + len(row))))
            s.v.extend(row)
        bands = [
            ('#f64362', '#ff933f'),
            ('#f64362', '#ff933f'),
            ('#f64362', peach),
            ('#ff7862', peach),
            ('#ff7862', '#ffdb93'),
            (ivory, ivory),
            ('#ffdb93', '#ffdb93'),
        ]
        for i, (a, b) in enumerate(itertools.pairwise(ids)):
            for j in range(n):
                s.face(
                    ([a[0]] if i == 0 else [a[j], a[j + 1]]) + ([b[0]] if i == 6 else [b[j + 1], b[j]]),
                    bands[i][j % 4 in (1, 2)],
                )
        for j in [0, -1]:
            s.face([r[j] for r in ids], '#ff7862')
        # Small wing-like ears flanking the hinge
        z = 0.063 + sign * 0.0058
        outline = [
            (-0.087, 0.126),
            (-0.079, 0.14),
            (0.079, 0.14),
            (0.087, 0.126),
            (0.056, 0.059),
            (-0.056, 0.059),
        ]
        s.loft(
            [
                [(x * t, 0.1 + (y - 0.1) * t, z + dz * sign) for x, y in outline]
                for t, dz in [(0.96, -0.006), (1, 0.001), (0.91, 0.011)]
            ],
            ['#f64362', '#ff7862'],
        )
        s.build('Sunburst' if top else 'Coral cup', lid if top else root)
    place(root, -1.807, 0.06, 0.36)


def clam():
    root = pivot('Clam', (0, 0, 0))
    lid = pivot('ClamTop', (0, 0.108, 0.072), root)
    for top in [False, True]:
        s = Sculpt()
        n = 20
        layers = [
            (0, 0.078),
            (0.25, 0.075),
            (0.33, 0.071),
            (0.37, 0.067),
            (0.55, 0.059),
            (0.60, 0.052),
            (0.75, 0.044),
            (0.80, 0.036),
            (0.91, 0.025),
            (0.955, 0.017),
            (1, 0.005),
            (0.99, -0.004),
            (0.88, 0.003),
            (0.56, 0.032),
            (0, 0.044),
        ]
        loops = []
        for r, h in layers:
            row = []
            for j in range(n if r else 1):
                a = j * TAU / n
                x = 0.15 * cos(a) * r * (1 - 0.09 * sin(a))
                y = 0.132 * sin(a) * r + 0.094 * (1 - r)
                row.append((x, y, 0.072 + (h + (0.12 - y) * 0.18 if top else -h)))
            loops.append(row)
        silver = '#9dabbf'
        pearl = '#f6eddc'
        cloud = '#cbd1d8'
        s.loft(
            loops,
            [
                pearl,
                pearl,
                silver,
                cloud,
                silver,
                pearl,
                silver,
                cloud,
                silver,
                pearl,
                ivory,
                milk,
                '#ffdb93',
                peach,
            ],
        )
        s.build('Moon shell' if top else 'Moon cup', lid if top else root)
    place(root, -1.39, 0, 0.30)


def oyster():
    root = pivot('Oyster', (0, 0, 0))
    s = Sculpt()
    n = 22
    layers = [
        (0, 0.0),
        (0.44, 0.004),
        (0.67, 0.026),
        (0.71, 0.042),
        (0.79, 0.046),
        (0.84, 0.063),
        (0.95, 0.07),
        (1, 0.093),
        (0.94, 0.10),
        (0.82, 0.091),
        (0.67, 0.058),
        (0.48, 0.05),
        (0, 0.048),
    ]
    loops = []
    for r, h in layers:
        row = []
        for j in range(n if r else 1):
            a = j * TAU / n
            k = r * (1 + 0.043 * sin(5 * a + 0.5) + 0.036 * cos(9 * a) + 0.038 * (-1) ** j)
            x = 0.116 * k * cos(a) * (1 - 0.31 * sin(a)) + 0.023 * k * sin(2 * a + 0.6)
            y = 0.156 * k * sin(a) - 0.019 * (1 - r)
            z = h + (0.011 * sin(5 * a) + 0.019 * sin(a) + 0.006 * cos(9 * a)) * r * r
            row.append((x, y, z))
        loops.append(row)
    stone = '#897168'
    ash = '#b9a593'
    chalk = '#f6eddc'
    s.loft(loops, [stone, stone, ash, '#745651', ash, stone, ash, chalk, milk, '#cbd1d8', milk, ivory])
    # Plump, asymmetric mantle with a softly rippled honey-coloured edge.
    loops = []
    for r, h in [
        (0, 0.046),
        (0.84, 0.052),
        (1, 0.065),
        (0.94, 0.077),
        (0.8, 0.075),
        (0.59, 0.09),
        (0.39, 0.098),
        (0, 0.099),
    ]:
        row = []
        for j in range(18 if r else 1):
            a = j * TAU / 18
            t = r * (1 + 0.09 * sin(5 * a) * r + 0.06 * cos(3 * a) * r)
            x = 0.078 * t * cos(a) - 0.017 * (1 - r) + 0.014 * sin(2 * a) * r
            y = 0.098 * t * sin(a) - 0.021
            z = h + 0.009 * r * cos(2 * a) + 0.005 * sin(5 * a) * r
            row.append((x, y, z))
        loops.append(row)
    s.loft(loops, ['#f4a44d', '#f4a44d', peach, '#ffdb93', ivory, milk, milk])
    s.build('Fluted oyster', root)
    place(root, 0.865, -0.06, 0.30, 1)


def shrimp():
    root = pivot('Shrimp', (0, 0, 0))
    s = Sculpt()
    # Curled abdomen with a band of light shell at each joint.
    pts = []
    radii = []
    colors = []

    def spine(a):
        return V((0.011 + 0.132 * sin(a), 0, 0.145 + 0.113 * cos(a)))

    for i in range(6):
        a = -0.18 + i * 0.50
        r = 0.067 - i * 0.0067
        for d, m, c in [(0, 0.91, ivory), (0.13, 1, peach), (0.42, 0.98, '#ff6324')]:
            pts.append(spine(a + d))
            radii.append(r * m)
            colors.append(c)
    pts.append(spine(2.86))
    radii.append(0.023)
    s.strand(pts, radii, colors, 10, flat=0.86)
    s.strand(
        [
            (-0.247, 0, 0.274),
            (-0.181, 0, 0.242),
            (-0.14, 0, 0.23),
            (-0.093, 0, 0.233),
            (-0.045, 0, 0.244),
            (-0.006, 0, 0.256),
            (0.004, 0, 0.256),
        ],
        [0, 0.030, 0.056, 0.079, 0.081, 0.07, 0.056],
        [red, '#ff7832', '#ff6324', '#ff6324', red, ivory],
        12,
        flat=0.86,
    )
    for z in [-1, 1]:
        s.oval((-0.148, 0.046 * z, 0.251), 0.024, ink, 8, 5)
        s.oval((-0.155, 0.065 * z, 0.261), 0.008, milk, 6, 3)
        feeler = [
            (-0.173, 0.017 * z, 0.259),
            (-0.205, 0.031 * z, 0.306),
            (-0.215, 0.05 * z, 0.355),
            (-0.188, 0.069 * z, 0.407),
            (-0.127, 0.087 * z, 0.434),
            (-0.044, 0.105 * z, 0.442),
            (0.041, 0.128 * z, 0.419),
            (0.09, 0.158 * z, 0.395 if z < 0 else 0.40),
        ]
        if z < 0:
            feeler = [(x + 0.026 * i / 7, y, h - 0.025 * i / 7) for i, (x, y, h) in enumerate(feeler)]
        curve = [feeler[0]]
        for a, b in itertools.pairwise(feeler):
            curve.extend([V(a).lerp(V(b), t) for t in [0.25, 0.75]])
        s.strand(curve + [feeler[-1]], [0.009 - 0.007 * i / 15 for i in range(16)], red, 5)
        for i in range(4):
            x = -0.107 + i * 0.045
            s.strand(
                [
                    (x, 0.026 * z, 0.21),
                    (x - 0.017 + 0.008 * i, 0.055 * z, 0.158 + 0.004 * i),
                    (x - 0.04 + 0.011 * i, 0.062 * z, 0.121 + 0.004 * i),
                    (x - 0.068 + 0.012 * i, 0.057 * z, 0.12 + 0.003 * i),
                ],
                [0.013, 0.012, 0.009, 0],
                ['#ff7832', '#ff7832', peach],
                6,
            )
    s.build('Prawn', root)
    tail = pivot('ShrimpTail', spine(2.79), root)
    s = Sculpt()
    for j in [-1, 0, 1]:
        p = spine(2.76)
        d = V((-0.113 if j == 0 else -0.086, j * 0.068, 0.004 + 0.025 * j))
        s.strand(
            [p + d * t for t in [0, 0.33, 0.72, 0.94, 1.05]],
            [0.013, 0.027, 0.031, 0.021, 0],
            ['#ff7832', red, red, peach],
            8,
            (0, 0, 1),
            0.55,
        )
    s.build('Tail fan', tail)
    place(root, -0.92, -0.01, 0.45)


def crab():
    root = pivot('Crab', (0, 0, 0))
    s = Sculpt()
    s.oval((0, 0, 0.088), (0.14, 0.108, 0.085), jade, 16, 9)
    s.oval((0, -0.024, 0.057), (0.111, 0.094, 0.048), mint, 12, 5)
    for k in [-1, 1]:
        for i in range(4):
            y = -0.063 + 0.046 * i
            x = 0.19 - 0.012 * abs(1 - i)
            s.strand(
                [
                    (0.083 * k, y, 0.065),
                    (0.135 * k, y * 1.22, 0.057),
                    (x * k, y * 1.62, 0.09),
                    ((x + 0.02) * k, y * 1.87, 0.064),
                    ((x + 0.042) * k, y * 2, 0.008),
                    ((x + 0.035) * k, y * 2, 0),
                ],
                [0.018, 0.019, 0.018, 0.014, 0.007, 0],
                [sea, jade, jade, sea, sea],
                6,
                axis=(0, 1, 0),
            )
        for x, y, z, r in [
            (0.076, 0, 0.156, 0.017),
            (0.051, 0.039, 0.161, 0.011),
            (0.096, 0.029, 0.143, 0.008),
        ]:
            s.oval((x * k, y, z), (r, r, 0.006), mint, 7, 3)
        s.oval((0.046 * k, -0.069, 0.157), (0.033, 0.032, 0.038), jade, 9, 5)
        s.oval((0.045 * k, -0.092, 0.162), (0.027, 0.022, 0.031), milk, 9, 6)
        s.oval((0.043 * k, -0.106, 0.166), (0.019, 0.015, 0.023), ink, 8, 5)
        s.oval((0.043 * k - 0.006, -0.118, 0.174), 0.0065, milk, 6, 3)
        claw = pivot('ClawL' if k > 0 else 'ClawR', (0.085 * k, -0.065, 0.081), root)
        a = Sculpt()

        def arm(pts, r, colors, n=8, a=a, k=k):
            a.strand([(k * x, y, z) for x, y, z in pts], r, colors, n)

        arm(
            [(0.076, -0.062, 0.079), (0.12, -0.101, 0.063), (0.151, -0.138, 0.087), (0.155, -0.153, 0.128)],
            [0.023, 0.031, 0.027, 0.024],
            [sea, jade, sea],
        )
        arm(
            [
                (0.134, -0.144, 0.093),
                (0.153, -0.15, 0.109),
                (0.168, -0.15, 0.14),
                (0.18, -0.146, 0.175),
                (0.202, -0.14, 0.211),
                (0.195, -0.135, 0.251),
                (0.164, -0.132, 0.27),
            ],
            [0, 0.041, 0.056, 0.049, 0.032, 0.02, 0],
            [sea, jade, jade, '#ff7832', red, red],
            10,
        )
        arm(
            [
                (0.153, -0.15, 0.124),
                (0.128, -0.151, 0.16),
                (0.106, -0.15, 0.19),
                (0.106, -0.147, 0.224),
                (0.123, -0.14, 0.239),
            ],
            [0.032, 0.036, 0.025, 0.015, 0],
            [jade, '#ff7832', red, red],
        )
        a.build('Snapper', claw)
    s.strand(
        [
            (-0.021, -0.105, 0.112),
            (-0.01, -0.109, 0.105),
            (0.001, -0.11, 0.103),
            (0.012, -0.109, 0.105),
            (0.022, -0.105, 0.113),
        ],
        [0.002, 0.004, 0.004, 0.004, 0.002],
        ink,
        5,
    )
    s.build('Jade carapace', root)
    place(root, 1.31, 0.04, 0.45)


def crab_string():
    root = pivot('CrabString', (0, 0, 0))
    s = Sculpt()
    # The high claw of each youngster catches a dangling leg on the one above.
    for i in range(4):
        sign = (-1) ** i
        x0 = -0.033 * sign
        z0 = -0.345 - 0.29 * i

        def at(x, z, y=0, x0=x0, z0=z0, sign=sign):
            return ((x0 + sign * x) * 0.79, y, z0 + z)

        s.oval(at(0, 0), (0.104, 0.054, 0.083), jade, 10, 5)
        s.oval(at(0, -0.04, -0.016), (0.077, 0.041, 0.043), mint, 7, 3)
        s.strand(
            [at(-0.021, 0.006, -0.048), at(0, -0.005, -0.051), at(0.021, 0.006, -0.048)],
            [0.002, 0.005, 0.002],
            ink,
            5,
        )
        for k in [1, -1]:
            s.oval(at(0.04 * k, 0.067, -0.035), (0.025, 0.023, 0.029), milk, 7, 4)
            s.oval(at(0.04 * k, 0.071, -0.052), (0.018, 0.014, 0.021), ink, 6, 4)
            # Splayed swimming legs.
            for j in range(3):
                x = 0.157 - j * 0.018
                z = 0.016 - 0.042 * j
                end = at(k * (x + 0.015), z - 0.052)
                if k == -1 and j == 2 and i != 3:
                    end = at(-0.092, -0.127)
                s.strand(
                    [at(0.074 * k, z * 0.78), at(x * k, z + 0.019), end], [0.016, 0.018, 0.006], [sea, jade], 5
                )
            high = k == 1
            x = 0.157 if high else -0.151
            z = 0.131 if high else 0.082

            def grip(dx, dz, x=x, z=z, k=k):
                return at(x + k * dx, z + dz, -0.009)

            s.strand(
                [
                    at(k * 0.089, 0.018),
                    grip(0, -0.044),
                    grip(0.008, -0.015),
                    grip(0.024, 0.021),
                    grip(0.039, 0.052),
                    grip(0.007, 0.086),
                ],
                [0.021, 0.031, 0.054, 0.042, 0.024, 0],
                [sea, jade, jade, '#ff7832', red],
                6,
            )
            s.strand(
                [grip(0, -0.018), grip(-0.038, 0.018), grip(-0.052, 0.047), grip(-0.023, 0.073)],
                [0.032, 0.026, 0.016, 0],
                [jade, '#ff7832', red],
                5,
            )
    s.build('Four little crabs', root)
    r = Sculpt()
    r.strand(
        [
            (0, 0, 0),
            (0, 0, -0.046),
            (0.014, 0, -0.072),
            (0.037, 0, -0.11),
            (0.091, 0, -0.155),
            (0.096, 0, -0.181),
            (0.097, 0, -0.209),
        ],
        [0.011, 0.011, 0.011, 0.011, 0.011, 0.011, 0.012],
        '#df9044',
        7,
    )
    for i in range(3):
        r.oval((0.006, 0, -0.042 - i * 0.014), (0.024, 0.019, 0.012), C.rope, 7, 3)
    r.build('Hemp knot', root)
    place(root, 1.833, 0.08, 1.3, 2, True)


def urchin():
    root = pivot('Urchin', (0, 0, 0))
    s = Sculpt()
    s.oval((0, 0, 0), (0.093, 0.093, 0.087), '#3c186d', 14, 8)
    n = 52
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a = i * pi * (3 - sqrt(5))
        d = V((cos(a) * sqrt(1 - z * z), sin(a) * sqrt(1 - z * z), z))
        u = V((-sin(a), cos(a), 0))
        v = d.cross(u)
        p = d * 0.078
        p.z *= 0.94
        length = 0.054 + 0.006 * sin(i * 49)
        loops = []
        for t, r in [(0, 0.021), (0.65, 0.016), (0.926, 0.011), (1, 0)]:
            loops.append(
                [
                    p + d * (length * t) + r * (cos(TAU * j / 5) * u + sin(TAU * j / 5) * v)
                    for j in range(5 if r else 1)
                ]
            )
        s.loft(loops, ['#51218b' if i % 3 else '#642aaa', '#843bc0', '#b266de'], cap=False)
    # Even out the overall diameter despite the irregular spacing at the poles.
    spans = [max(axis) - min(axis) for axis in zip(*s.v)]
    s.v = [tuple(value * spans[0] / width for value, width in zip(v, spans)) for v in s.v]
    s.build('Blackberry spines', root)
    place(root, -0.47, -0.07, 0.26)


def octopus():
    root = pivot('Octopus', (0, 0, 0))
    body = '#df56b6'
    shadow = '#bc4397'
    pink = '#ff8db9'
    blush = '#f64362'
    lip = '#ffb49c'
    s = Sculpt()
    # Wide crown, rounded cheeks and a low skirt over the arm joints.
    profile = [
        (0, 0.082),
        (0.145, 0.09),
        (0.18, 0.122),
        (0.172, 0.171),
        (0.207, 0.237),
        (0.225, 0.322),
        (0.222, 0.394),
        (0.196, 0.462),
        (0.147, 0.514),
        (0.083, 0.543),
        (0, 0.554),
    ]
    s.loft(
        [
            [
                (r * cos(TAU * j / 20), 0.94 * r * sin(TAU * j / 20) + 0.023 * (z - 0.2), z)
                for j in range(20 if r else 1)
            ]
            for r, z in profile
        ],
        [shadow, shadow, body, body, body, body, body, body, body, body],
    )
    for k in [-1, 1]:
        tilt = rot('Z', 22 * k)
        s.oval((k * 0.087, -0.178, 0.316), (0.068, 0.043, 0.081), milk, 12, 7, tilt)
        s.oval((k * 0.088, -0.202, 0.321), (0.049, 0.033, 0.063), ink, 10, 7, tilt)
        s.oval((k * 0.088 - 0.012, -0.233, 0.346), 0.015, milk, 7, 4)
        s.oval((k * 0.088 + 0.013, -0.232, 0.307), 0.007, milk, 6, 3)
        s.oval((0.139 * k, -0.149, 0.242), (0.044, 0.012, 0.022), blush, 9, 4, rot('Z', 40 * k))
        s.strand(
            [
                (0.049 * k, -0.185, 0.421),
                (0.073 * k, -0.176, 0.442),
                (0.096 * k, -0.163, 0.446),
                (0.123 * k, -0.15, 0.43),
            ],
            [0.002, 0.011, 0.01, 0],
            '#962963',
            6,
        )
        for a, b, r in [(65, 40, 0.027), (84, 27, 0.018), (105, 38, 0.032), (127, 23, 0.023), (148, 34, 0.013)]:
            d = rot('Z', k * a) @ rot('X', -b)
            s.oval(V((0, 0.005, 0.339)) + d @ V((0, -0.219, 0)), (r, 0.012, r), pink, 7, 3, d)
    # Puckered siphon.
    loops = []
    for r, y in [
        (0.034, -0.171),
        (0.046, -0.208),
        (0.048, -0.237),
        (0.039, -0.255),
        (0.023, -0.253),
        (0.016, -0.225),
        (0, -0.214),
    ]:
        loops.append(
            [(r * cos(j * TAU / 14), y, 0.231 + r * 0.93 * sin(j * TAU / 14)) for j in range(14 if r else 1)]
        )
    s.loft(loops, [body, blush, '#ff8db9', lip, '#962963', ink])
    s.build('Bubblegum mantle', root)
    for i in range(8):
        a = (i + 0.5) * TAU / 8
        radial = V((sin(a), -cos(a), 0))
        tangent = V((cos(a), sin(a), 0))

        def pt(r, z, b, radial=radial, tangent=tangent):
            return radial * r + tangent * b + V((0, 0, z))

        arm = pivot('Leg' + str(i + 1), pt(0.11, 0.123, 0), root)
        h = [0.96, 1.36, 0.86, 1.19, 0.9, 1.42, 0.93, 0.71][i]
        flip = 1 if i in [0, 1, 3, 5] else -1
        path = [
            (0.076, 0.13, 0),
            (0.154, 0.102, 0),
            (0.21, 0.069, 0.009),
            (0.26, 0.061, 0.028),
            (0.312, 0.055, 0.05),
            (0.37, 0.066, 0.063),
            (0.406, 0.099 * h + 0.019, 0.057),
            (0.421, 0.144 * h + 0.02, 0.04),
            (0.409, 0.183 * h + 0.022, 0.014),
            (0.38, 0.207 * h + 0.02, -0.013),
            (0.345, 0.2 * h + 0.022, -0.029),
            (0.321, 0.173 * h + 0.022, -0.035),
            (0.321, 0.155 * h + 0.022, -0.033),
        ]
        radii = [0.075, 0.078, 0.07, 0.061, 0.055, 0.048, 0.044, 0.038, 0.033, 0.03, 0.026, 0.018, 0]
        pts = [pt(r, z, flip * b) for r, z, b in path]
        s = Sculpt()
        s.strand(pts, radii, body, 8, tangent, side=[pink, body, body, body, body, body, body, pink])
        for j in [6, 8, 10]:
            v = (pts[j + 1] - pts[j - 1]).normalized()
            d = tangent.cross(v).normalized()
            s.oval(pts[j] + d * radii[j] * 0.83, 0.023 - 0.002 * (j - 6), lip, 6, 3)
        s.build('Curl', arm)
    place(root, 0.20, 0.0, 0.9)


scallop()
clam()
shrimp()
urchin()
octopus()
oyster()
crab()
crab_string()
assert tris() <= 14000
done('shells', limit=14000)
