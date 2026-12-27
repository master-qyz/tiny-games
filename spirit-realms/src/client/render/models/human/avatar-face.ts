/** Transparent face decal. Use with flipY=true, sRGB and clamp-to-edge. */
export type Face = 'open' | 'closed' | 'effort' | 'hurt' | 'happy' | 'wow' | 'half' | 'chant'
export interface FaceSpec {
  eyes: 0 | 1 | 2 | 3
  brows: 0 | 1 | 2 | 3
  mouth: 0 | 1 | 2
  iris: string
  brow: string
  skin: string
  blush: 0 | 1 | 2
  mark: 0 | 1 | 2 | 3
  fem: boolean
  eyeSize: number
  eyeGap: number
  eyeTilt: number
}

export function drawFace(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  spec: FaceSpec,
  face: Face,
): void {
  // Local units are plate pixels. Plane spans 250 x 220 mm, positive y points down.
  const { eyes, fem, brows, iris, brow, mouth, blush, mark } = spec
  const clamp = (x: number) => Math.max(-1, Math.min(1, x))
  const line = '#301f2a',
    lip = '#7c322d'
  const ppm = fem ? 1.182 : 1.186
  const chin = fem ? 484.63 : 432.92
  const axis = fem ? 300.7 : 300.6
  const fill = (p: string, color: string | CanvasGradient) => {
    g.fillStyle = color
    g.fill(new Path2D(p))
  }
  const stroke = (p: string, color: string, width: number) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke(new Path2D(p))
  }
  function oval(x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
  }
  const happy = face === 'happy',
    wow = face === 'wow',
    hurt = face === 'hurt'
  const effort = face === 'effort',
    chant = face === 'chant',
    half = face === 'half'
  const shut = happy || face === 'closed' || hurt
  g.save()
  // Keep the caller’s tile transform when painting an expression atlas.
  g.clearRect(0, 0, w, h)
  // The decal is composited on a skin material. Its bleed colour is
  // transparent black in premultiplied space. Clear the gutter every frame.
  const pad = Math.min(4, w / 32, h / 32)
  g.beginPath()
  g.rect(pad, pad, w - 2 * pad, h - 2 * pad)
  g.clip()
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.transform(w / (250 * ppm), 0, 0, h / (220 * ppm), w / 2, (h * 210) / 220)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  // Concha and antihelix. Shared UV island below the left cheek.
  g.save()
  g.translate(-95 * ppm, -10 * ppm)
  g.scale((23 * ppm) / 40, (17 * ppm) / 36)
  // This independent island has the same transparent margin on its rim.
  const guardX = pad * 250 * 40 / (23 * w)
  const guardY = pad * 220 * 36 / (17 * h)
  g.beginPath()
  g.ellipse(0, 0, Math.max(1, 29 - guardX), Math.max(1, 32 - guardY), 0, 0, Math.PI * 2)
  g.clip()
  g.translate(-0.2, -0.5)
  g.scale(1, 0.945)
  const hollow = 'M-11 20 Q-11 14 -6 9 Q-3 4 -8 -2 C-14 -10 2 -25 7 -23 Q17 -20 15 -3 C14 11 9 15 -11 20Z'
  const tint = g.createLinearGradient(0, -25, 0, 19)
  tint.addColorStop(0, '#ab5146b8')
  tint.addColorStop(0.42, '#f1b7a387')
  tint.addColorStop(1, '#c56155bd')
  fill(hollow, tint)
  fill('M-9 -5 C-5 -17 6 -23 9 -18 Q7 -7 -9 -5', '#d17b6a8c')
  fill('M-9 -3 C-4 -11 10 -6 8 6 Q8 15 -10 20 Q5 12 -9 -3Z', '#c66a5b50')
  fill(
    'M-12 21 Q-11 14 -7 10 Q-3 5 -9 -1 Q-14 -9 0 -21 C11 -31 18 -13 15 -2 Q13 -23 6 -21 Q-2 -19 -7 -8 C-11 -1 -2 2 -5 9 Q-8 14 -10 18 Q7 15 7 5 Q8 -6 -7 -5 Q8 -10 9 4 Q10 16 -12 21',
    '#763c39',
  )
  fill('M-9 -8 Q-6 -16 5 -20 Q-1 -15 -9 -8 M10 -16 Q17 -7 14 2Z', '#fff0d99d')
  g.restore()
  g.translate((fem ? 301.1 : 301.8) - axis, 0)
  // Paths anchored on the pupil, right eye. Versions 1 and 2 use the corresponding
  // head-sheet coordinates, normalized by inter-pupil distance.
  const shapes = fem
    ? ([
        [
          'M-26 -5 C-13 -26 11 -25 32 -9 Q28 15 5 21 Q-19 24 -26 -5',
          'M-28 -3 C-16 -28 6 -35 29 -20 L34 -23 L32 -18 L44 -12 L35 -7 Q34 3 23 11 Q28 2 27 -7 Q7 -27 -22 -5 L-26 -1 L-21 -10Z',
          'M-26 -14 Q-15 -38 18 -32 Q-9 -34 -26 -14',
          16.5,
          21,
        ],
        [
          'M-24 -5 C-18 -21 0 -29 16 -21 Q28 -18 35 -6 Q34 17 4 22 Q-19 23 -24 -5',
          'M-25 -7 C-16 -29 2 -37 25 -25 Q31 -22 36 -25 L33 -21 Q38 -14 47 -10 L39 -4 Q36 6 28 13 Q33 3 31 -6 Q26 -14 14 -19 Q-10 -27 -23 -2 L-20 -11Z',
          'M-25 -18 Q-20 -40 13 -37 Q-14 -36 -25 -18',
          17.8,
          23,
        ],
        [
          'M-27 -5 C-15 -25 12 -29 33 -10 Q32 15 11 21 Q-19 28 -27 -5',
          'M-34 -10 Q-8 -40 26 -27 Q32 -23 38 -25 L35 -21 Q38 -15 44.8 -14.5 L40 -8 Q37 2 27 11 Q31 3 31 -7 C20 -23 -5 -30 -29 -5 L-22 -15Z',
          'M-29 -19 C-27 -34 -7 -39 13 -36 C-6 -36 -17 -31 -29 -19',
          17.2,
          22.5,
        ],
        [
          'M-28 -6 Q-4 -34 33 -4 Q26 24 -2 20 Q-21 19 -28 -6',
          'M-30 -4 Q-10 -39 24 -19 Q38 -8 45 -9 L36 -3 Q34 6 22 13 L28 0 Q5 -29 -30 -4',
          'M-27 -16 Q-12 -39 21 -25 Q-10 -36 -27 -16',
          17.3,
          22,
        ],
      ] as const)
    : ([
        [
          'M-25 -3 Q-5 -23 32 -10 Q29 14 3 17 Q-18 19 -25 -3',
          'M-27 -5 Q2 -37 42 -14 Q38 -1 25 9 L29 -9 Q6 -20 -25 -2 L-19 -9Z',
          'M-22 -13 Q-15 -28 14 -26 Q-10 -25 -22 -13',
          14.2,
          18,
        ],
        [
          'M-24 -2 C-13 -20 12 -21 34 -10 Q29 16 3 19 Q-18 20 -24 -2',
          'M-27 -4 C-10 -30 18 -31 43 -13 Q39 -1 28 7 Q33 -6 29 -10 C9 -19 -10 -16 -25 -1 L-20 -9Z',
          'M-24 -14 Q-11 -33 17 -29 Q-9 -28 -24 -14',
          15.5,
          19.5,
        ],
        [
          'M-27 0 C-16 -17 11 -22 34 -7 Q29 17 7 19 Q-20 23 -27 0',
          'M-34 -8 C-10 -33 21 -31 41.9 -12 L40 -7 Q36 2 25 10 Q31 0 31 -7 Q9 -26 -16 -10 L-28 2 L-22 -10Z',
          'M-28 -15 C-24 -29 -6 -33 17 -30 Q-12 -30 -28 -15',
          15.7,
          19,
        ],
        [
          'M-27 -1 Q-3 -28 32 -6 Q23 20 0 18 Q-20 17 -27 -1',
          'M-28 -2 Q-5 -35 42 -8 Q34 4 24 10 L30 -5 Q0 -22 -28 -2',
          'M-26 -10 Q-13 -28 14 -24 Q-9 -24 -26 -10',
          16,
          19,
        ],
      ] as const)
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side, 1)
    const x = (fem ? 57.2 : 55.9) + clamp(spec.eyeGap) * 5
    const y = (fem ? 350.3 : side < 0 ? 293.55 : 290.5) - chin
    if (blush || happy) {
      g.save()
      g.translate(x + 10, y + 34)
      g.scale(1, 0.48)
      g.globalAlpha = blush === 2 ? 0.48 : 0.28
      const color = g.createRadialGradient(0, 0, 0, 0, 0, 24)
      color.addColorStop(0, '#ff7775')
      color.addColorStop(1, '#ff8a7400')
      oval(0, 0, 24, 24, color)
      if (blush === 2) for (const u of [-8, 0, 8]) stroke(`M${u} 4l4 -9`, '#e95957', 1.2)
      g.restore()
    }
    if (mark === 3 && side === 1) {
      fill('M45 -79l23 8 -19 -3Z M42 -73l16 9 -14 -5Z', '#bb4742')
    }
    g.save()
    g.translate(x, y)
    const size = 1.0 * (1 + 0.105 * clamp(spec.eyeSize))
    const tilt = -0.14 * clamp(spec.eyeTilt) - (effort ? 0.16 : 0)
    g.transform(1, tilt, 0, 1, 0, 0)
    g.scale(size, size)
    if (shut) {
      g.scale(1.28, fem ? 1.17 : 1)
      if (hurt) {
        fill('M-22 -13 Q-1 0 27 3 Q-3 6 -23 13 L-14 2Z', line)
        stroke('M-14 0Q4 -4 21 -10', line, 2.4)
      } else {
        const arch = happy ? -24 : 16
        fill(`M-23 2Q-2 ${arch - 7} 23 -1L33 -3L23 4Q0 ${arch + 3} -23 2`, line)
        if (fem) fill('M15 2L29 6L19 5Z', line)
      }
    } else {
      const [opening, lash, crease, rx, ry] = shapes[eyes]
      const relaxed = !half && !effort && !wow && !chant
      const top = half ? 1 : effort ? -11 : wow ? -25 : -14
      const edge = half ? 0 : -9
      const root = half ? 4 : effort ? 5 : -4
      const bottom = (wow ? 23 : half ? 14 : 20) - (fem ? 0 : 3)
      const up = `M-27 ${root} C-19 ${top + 1} 9 ${top - 7} 32 ${edge}`
      const eye = new Path2D(
        relaxed ? opening : up + ` Q27 ${bottom} 0 ${bottom} Q-19 ${bottom} -27 ${root}Z`,
      )
      g.save()
      g.clip(eye)
      g.fillStyle = '#fffaf7'
      g.fillRect(-36, -40, 85, 80)
      const r = rx * (wow ? 0.78 : 1),
        h0 = ry * (wow ? 0.8 : 1)
      const dark = g.createLinearGradient(0, -h0, 0, h0)
      dark.addColorStop(0, '#171324df')
      dark.addColorStop(0.47, '#21182d94')
      dark.addColorStop(0.84, '#231f3508')
      dark.addColorStop(1, '#fff7da55')
      oval(0, -0.3, r + 1.65, h0 + 1.5, line)
      oval(0, -0.3, r, h0, iris)
      oval(0, -0.3, r, h0, dark)
      g.save()
      g.clip(new Path2D(`M${-r} 6 Q0 -5 ${r} 6 L${r} 23 L${-r} 23Z`))
      oval(0, -0.3, r - 0.4, h0, iris)
      g.globalAlpha = 0.44
      oval(0, h0 - 0.8, r * 0.53, h0 * 0.48, '#ffffd4')
      g.restore()
      oval(0, 0.1, 5.2, fem ? 7.4 : 7.1, '#241c29')
      fill(
        relaxed
          ? 'M-33 3 Q-10 -24 15 -13 Q24 -12 39 3 V-35 H-33Z'
          : `M-33 ${root + 10} Q-7 ${top - 4} 38 ${edge + 12}V-38H-33Z`,
        '#36243c38',
      )
      oval(-side * (fem ? 9.4 : 7.3), fem ? -12 : -10, fem ? 4 : 3.2, fem ? 4.6 : 3.7, '#fff')
      oval(side * 9, 5, 1.2, 1.4, '#fff7dcb0')
      g.restore()
      if (relaxed) {
        const topLash =
          eyes === 2 && side < 0
            ? fem
              ? lash.replace('44.8 -14.5', '52 -14').replace('-29 -5', '-28 -4').replace('31 -7', '33 -7')
              : lash.replace('41.9 -12', '46 -13').replace('31 -7', '32 -9').replace('-28 2', '-28.7 .22')
            : lash
        fill(topLash, line)
        fill(crease, '#913e35')
        fill(
          fem ? 'M-30 -15 Q-13 -36 7 -34 Q-25 -37 -30 -15' : 'M-32 -7 Q-23 -30 6 -28 Q-27 -28 -32 -7',
          '#df907eaa',
        )
        stroke(fem ? 'M-15 20 Q-3 24 10 21' : 'M-13 17 Q0 20 13 17', '#6d363579', 1)
      } else {
        fill(`${up} L28 8 Q36 0 43 ${edge - 3} C18 ${top - 9} -10 ${top - 14} -27 ${root}Z`, line)
        fill(`M-28 ${root - 7}Q-15 ${top - 21} 15 ${top - 9} Q-8 ${top - 16} -28 ${root - 7}`, '#a66053')
      }
    }
    if (mark === 2) fill('M20 13L38 -1Q31 13 20 13 M26 15L37 9L32 15Z', '#d83a37')
    g.restore()
    g.save()
    g.translate(x, y - (fem ? 54 : 42) - (wow ? 11 : 0) + (half ? 4 : 0))
    const slope =
      (effort ? -0.35 : hurt ? 0.37 : chant ? -0.22 : happy ? 0.09 : 0) +
      (fem || brows === 2 ? 0 : -0.09) +
      [-0.07, -0.11, 0, 0.11][brows]
    g.transform(1, slope, 0, 1, 0, 0)
    g.scale(brows === 2 ? 1 : 1.31, brows === 2 ? 1 : 1.22)
    fill(
      [
        'M-25 6Q-11 -11 30 1Q0 -2 -21 9Q-25 10 -25 6',
        'M-26 4Q-10 -8 10 -6L31 0Q0 -4 -24 10Z',
        fem
          ? side < 0
            ? 'M-32 13 C-22 -14 21 -15 47.35 7 Q17 -11 -32 13'
            : 'M-34 13 C-24 -14 21 -15 42 7 Q17 -11 -34 13'
          : side < 0
            ? 'M-40 13 Q-36 4 -21 -1 C2 -12 33 -21 53.25 -4.45 Q26 -16 -40 13'
            : 'M-37 15 Q-33 6 -21 1 C2 -10 29 -19 47 -4 Q24 -14 -37 15',
        'M-25 3Q-12 -7 6 -4L28 3Q-3 -3 -21 7Q-25 8 -25 3',
      ][brows],
      brow,
    )
    g.restore()
    g.restore()
  }
  if (mark === 1) fill('M0 -161Q7 -153 0 -150Q-7 -153 0 -161Z', '#cf3035')
  const nasal = (fem ? 389 : 327) - chin
  g.save()
  g.translate(0, nasal)
  fill(fem ? 'M0 0 Q-2 7 0 13 Q2 8 0 0' : 'M0 0 Q-3 18 0 21 Q2 16 0 0', '#b85243')
  g.restore()

  g.translate(0, (fem ? 430 : 377) - chin)
  g.scale((fem ? 1.28 : 1.5) * [0.9, 1.07, 1][mouth], 1)
  if (happy || chant || wow) {
    const p = wow
      ? 'M-9 2C-9 -15 9 -15 9 2C9 18 -9 18 -9 2Z'
      : chant
        ? 'M-14 3Q-10 -8 0 -7Q12 -8 14 3Q10 12 0 11Q-9 12 -14 3Z'
        : 'M-21 -6Q0 0 21 -6Q17 15 0 15Q-16 15 -21 -6Z'
    fill(p, '#81343b')
    g.save()
    g.clip(new Path2D(p))
    oval(1, 15, 17, 10, '#f1857d')
    if (happy) fill('M-22 -8H22L16 -1Q0 4 -16 -1Z', '#fffcf0')
    g.restore()
    stroke(p, lip, 1.45)
  } else if (effort) {
    const p = 'M-20 4Q-10 -8 14 -4L19 3Q1 0 -20 4Z'
    fill(p, '#fffaf1')
    stroke(p, lip, 1.6)
  } else if (!hurt && mouth === 2) {
    const lipInk = g.createLinearGradient(-20, 0, 20, 0)
    lipInk.addColorStop(0, line)
    lipInk.addColorStop(0.5, '#de826a')
    lipInk.addColorStop(1, line)
    g.lineWidth = 1.75
    g.strokeStyle = lipInk
    g.stroke(new Path2D('M-19.7 -3.4 C-13 5 13 5 19.7 -3.4'))
  } else {
    stroke(
      hurt
        ? 'M-17 3Q-10 -4 -4 -2T6 -2T17 2'
        : ['M-20 -2Q-9 5 0 2Q10 5 20 -2', 'M-19 1Q-1 -1 8 1Q16 1 20 -1', 'M-20 -3C-14 4 14 4 20 -3'][mouth],
      lip,
      1.55,
    )
  }
  g.restore()
}
