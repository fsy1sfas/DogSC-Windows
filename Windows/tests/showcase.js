const ctx = document.querySelector('canvas').getContext('2d'),
  W = 1440,
  H = 810
let mode = 1,
  current = 1,
  wind = 1,
  clock = 0
const palettes = [
  [
    '#256591',
    '#53b1d0',
    '#ffde9d',
    '#eaffde',
    '#729bad',
    '#3c7c8d',
    '#198697',
    '#054555',
    '#ccffeb',
    '#94aa69',
    '#184453',
    '#082a42',
  ],
  [
    '#263859',
    '#b06677',
    '#ffb06d',
    '#fff1ad',
    '#9d6872',
    '#714f69',
    '#82647f',
    '#143c55',
    '#ffbd82',
    '#b67748',
    '#38455a',
    '#132b40',
  ],
  [
    '#071733',
    '#1c4366',
    '#628597',
    '#d7f5fb',
    '#325875',
    '#253957',
    '#174563',
    '#071e3b',
    '#78bdd5',
    '#345976',
    '#152d49',
    '#071529',
  ],
]
const controls = [...document.querySelectorAll('.buttons button')]
controls.forEach(
  (b, i) =>
    (b.onclick = () => {
      mode = i
      controls.forEach((x, j) => x.classList.toggle('on', i === j))
    }),
)
document.querySelector('#wind').onclick = () => {
  wind = wind === 1 ? 3 : 1
  document.querySelector('#wind em').textContent = wind === 1 ? '微风' : '海风'
}
let seed = 13
const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const fill = (c, x, y, w, h) => {
  ctx.fillStyle = c
  ctx.fillRect(x, y, w, h)
}
function gradient(y, y1, cols) {
  const g = ctx.createLinearGradient(0, y, 0, y1)
  cols.forEach((v, i) => g.addColorStop(i / (cols.length - 1), v))
  return g
}
function poly(c, ...pts) {
  ctx.beginPath()
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1])
  ctx.closePath()
  ctx.fillStyle = c
  ctx.fill()
}
function dot(c, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = c
  ctx.fill()
}
const line = (c, x, y, a, b, d = 1) => {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(a, b)
  ctx.strokeStyle = c
  ctx.lineWidth = d
  ctx.stroke()
}
const interpolate = (i) => {
  const a = palettes[Math.floor(current)][i],
    b = palettes[Math.ceil(current)][i],
    k = current % 1
  return (
    '#' +
    [1, 3, 5]
      .map((j) =>
        Math.round(parseInt(a.slice(j, j + 2), 16) * (1 - k) + parseInt(b.slice(j, j + 2), 16) * k)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
function paint() {
  seed = 827
  current += (mode - current) * 0.032
  if (Math.abs(mode - current) < 0.00025) current = mode
  const t = clock,
    p = palettes[0].map((_, i) => interpolate(i))
  fill(gradient(0, 502, [p[0], p[1], p[2]]), 0, 0, W, 520)
  ctx.globalAlpha = Math.min(1, Math.max(0, current - 1))
  for (let i = 0; i < 310; i++) dot('#ffffff', rand() * W, rand() * 435, rand() * 1.65)
  ctx.globalAlpha = 1
  const sx = 740,
    sy = 234 + 145 * (1 - Math.abs(current - 1))
  let rays = ctx.createRadialGradient(sx, sy, 42, sx, sy, 446)
  rays.addColorStop(0, p[3] + 'a8')
  rays.addColorStop(0.53, p[2] + '45')
  rays.addColorStop(1, p[2] + '00')
  fill(rays, 0, 0, W, 512)
  dot(p[3], sx, sy, 76)
  for (let i = 0; i < 22; i++) {
    const x = ((rand() * 1850 + t * (1 + rand() * 4)) % 1850) - 225,
      y = 94 + rand() * 370,
      z = rand() * 120 + 45
    for (let j = 0; j < 16; j++) {
      const q = rand() * z * 2
      fill(p[3] + '18', x + q, y - Math.sin((q / z) * 1.6) * rand() * 24, z * rand(), 2 + rand() * 3)
    }
  }
  for (let j = 0; j < 3; j++) {
    const top = 434 + j * 32
    let pts = [-1, 530]
    for (let i = 0; i < W + 40; i += 18) {
      const y =
        top -
        (1 + Math.cos(i * 0.008 + j)) * (30 - j * 6) -
        16 * Math.cos(i * 0.019 + 2 * j) -
        12 * rand() +
        Math.max(0, 1 - Math.abs(i - 745) / 380) * 56
      pts.push(i, y)
    }
    poly([p[4] + 'a8', p[4], p[5]][j], ...pts, 1500, 540)
  }
  fill(gradient(492, 810, [p[6], p[7]]), 0, 492, W, 318)
  for (let i = 0; i < 2500; i++) {
    const y = rand() * 316,
      v = y / 315,
      x = rand() * W
    const px = x + Math.sin(t * 1.8 + x * 0.04 + v * 24) * v * 11
    const bright = Math.abs(x - sx) < 30 + v * 175 * rand()
    fill(
      bright ? p[3] + (rand() > 0.5 ? 'b5' : '71') : rand() > 0.6 ? p[8] + '5c' : p[7] + '5b',
      px,
      y + 492,
      1 + (3 + v * 26) * rand(),
      0.7 + v * 1.75,
    )
  }
  function fir(x, y, h, c) {
    fill(c, x - h * 0.018, y - h, h * 0.036, h)
    for (let j = 0; j < 8; j++) {
      const Y = y - h + j * h * 0.091,
        w = h * (0.043 + 0.013 * j)
      poly(c, x, Y, x - w, Y + h * 0.21, x, Y + h * 0.19, x + w, Y + h * 0.21)
    }
  }
  function island(x, y, z) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(z, z)
    for (let j = 0; j < 95; j++) fill(p[8] + '58', rand() * 570 - 285, rand() * 18, rand() * 42, 2)
    poly(
      p[11],
      -325,
      9,
      -275,
      -19,
      -220,
      -34,
      -202,
      -101,
      -136,
      -116,
      -93,
      -143,
      41,
      -152,
      148,
      -122,
      187,
      -85,
      252,
      -64,
      305,
      7,
    )
    for (let i = 0; i < 150; i++) {
      const X = rand() * 580 - 290,
        Y = -150 * Math.sqrt(Math.max(0, 1 - (X * X) / 84100)) * (0.2 + rand() * 0.75)
      const w = rand() * 28 + 5
      poly(i % 3 ? p[10] : p[11], X, Y, X + w, Y + 9, X + w + 1, 4, X - 12, 4)
      if (X < 0) poly(p[9] + '42', X, Y, X + w * 0.33, Y + 4, X - 7, Y + 30, X - 13, Y + 29)
    }
    poly(
      p[9],
      -255,
      -48,
      -204,
      -104,
      -169,
      -125,
      -114,
      -157,
      -65,
      -162,
      27,
      -157,
      93,
      -150,
      188,
      -109,
      235,
      -74,
      81,
      -121,
      24,
      -125,
      -158,
      -118,
    )
    poly(p[10], -182, -109, -71, -144, -18, -139, 149, -131, 201, -99, 136, -87, -20, -102)
    for (let j = 0; j < 58; j++) {
      const X = rand() * 370 - 180
      if (X > 54 || X < -123) fir(X, -130 + X * X * 0.001, rand() * 91 + 26, j % 4 ? p[10] : p[11])
    }
    for (let j = 0; j < 140; j++) {
      const X = rand() * 440 - 228
      dot(j % 4 ? p[9] : p[2], X, -149 + X * X * 0.0018 + rand() * 13, rand() * 3)
    }
    ctx.restore()
  }
  island(1084, 645, 1.2)
  const x = 1070,
    y = 457
  ctx.save()
  ctx.translate(x, y)
  poly('#ffe5bb', -35, 0, -19, -205, 20, -205, 37, 0)
  poly('#ba8574', 9, 0, 5, -205, 20, -205, 37, 0)
  for (const a of [0, 1]) {
    const Y = -155 + a * 103,
      w = 24 + a * 8
    poly('#c64634', -w, Y, w, Y, w + 4, Y + 47, -w - 4, Y + 47)
    poly('#822e36', 7, Y, w, Y, w + 3, Y + 47, 10, Y + 47)
  }
  fill(p[11], -33, -221, 66, 21)
  fill('#ffda6e', -20, -261, 40, 40)
  for (let j = 0; j < 4; j++) fill(p[11], -23 + j * 14, -261, 5, 42)
  poly(p[11], -34, -260, 0, -291, 34, -260)
  fill(p[11], -2, -310, 4, 25)
  dot('#ee8760', 0, -311, 4)
  fill(p[11], -42, -225, 84, 6)
  for (let j = -40; j <= 40; j += 10) fill(p[11], j, -238, 2, 16)
  fill(p[11], -42, -239, 84, 2)
  for (let j = 0; j < 3; j++) fill(p[11], -9, -191 + j * 66, 9, 15)
  ctx.restore()
  const angle = Math.sin(t * 0.48) * 0.16
  ctx.save()
  ctx.translate(x - 10, y - 240)
  ctx.rotate(angle)
  const beam = ctx.createLinearGradient(0, 0, -550, 0)
  beam.addColorStop(0, '#fff5c8a2')
  beam.addColorStop(1, '#ffefb700')
  poly(beam, 0, 0, -580, -73, -580, 73)
  ctx.restore()
  const lamp = ctx.createRadialGradient(x, y - 242, 1, x, y - 242, 74)
  lamp.addColorStop(0, '#fff9c7')
  lamp.addColorStop(0.24, '#ffd77981')
  lamp.addColorStop(1, '#ffcc7700')
  fill(lamp, x - 85, y - 327, 170, 170)
  function cottage(x, y, z) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(z, z)
    fill('#efe2c2', 0, 0, 80, 45)
    poly('#faf2d7', 0, 0, 23, -24, 47, 0)
    fill('#b4755c', 44, 0, 50, 45)
    poly('#c74d37', 20, -29, 72, -29, 101, 4, 46, 4)
    line(p[11], -6, 4, 21, -29, 5)
    line(p[11], 20, -29, 46, 3, 5)
    for (let i = 0; i < 3; i++) fill('#ffe38e', 52 + i * 14, 12, 7, 12)
    fill('#4a4250', 16, 17, 12, 28)
    ctx.restore()
  }
  cottage(943, 427, 1.07)
  cottage(1122, 472, 0.92)
  for (let j = 0; j < 9; j++) {
    const x = 480 + j * 32 + t * 8,
      y = 172 + Math.sin(j * 0.53) * 32 + (j % 3) * 18,
      d = 5 + (j % 4) * 2,
      wing = Math.sin(t * 2 + j) * 5 - 3
    line(p[11], x - d, y + wing, x, y, 2)
    line(p[11], x, y, x + d, y + wing, 2)
  }
  for (let i = 0; i < 2; i++) {
    const X = 380 + t * 7 - i * 110,
      Y = 582 + i * 51 + Math.sin(t + i) * 2
    poly('#ffe6c2', X, Y, X + 2, Y - 45 * i - 42, X + 22 + i * 8, Y)
    poly('#ffe6c2', X - 4, Y, X - 6, Y - 33, X - 23, Y)
    poly(p[11], X - 29, Y + 3, X + 28, Y + 3, X + 16, Y + 11, X - 17, Y + 11)
  }
  for (let i = 0; i < 48; i++) {
    const X = rand() * 1550 - 60
    if (X < 350 || X > 1210) fir(X, 903, 120 + rand() * 155 + Math.abs(X - 745) * 0.11, p[11])
  }
  fill(gradient(657, 810, [p[11] + '00', p[11] + 'aa']), 0, 657, W, 153)
  clock += 0.016 * wind
  requestAnimationFrame(paint)
}
paint()
