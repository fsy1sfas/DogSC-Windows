import { clamp } from './model.mjs'

// Translated from RecorderCore/ScreenFrameDefaults.swift and FrameScene.swift.
// Quantize only when writing to the output surface. Tests compare unrounded
// rectangles to the Swift evaluator for horizontal, vertical and square cards.
export const frames = {
  无: ['none', 1, 24, 24, 28],
  浅色窗口: ['windowLight', 0.96, 22, 0, 24],
  深色窗口: ['windowDark', 0.96, 22, 0, 32],
  浅色浏览器: ['browserLight', 1.08, 22, 0, 22],
  深色浏览器: ['browserDark', 1.08, 22, 0, 30],
  手机设备: ['devicePhone', 1, 64, 40, 24],
  平板设备: ['deviceTablet', 1, 48, 24, 24],
}
export function selectFrame(s, style) {
  const [, toolbar, outer, content, shadow] = frames[style] || frames['无']
  Object.assign(s, {
    chrome: style,
    frameScale: 1,
    toolbarScale: toolbar,
    outerRadius: outer,
    contentRadius: content,
    radius: content,
    shadow,
    border: 0,
    borderColor: '#ffffff',
  })
}
export function frameLayout(s, w, h, aspect, z = 1, dx = 0, dy = 0) {
  const name = s.chrome || '无'
  const [kind, defaultToolbar, defaultOuter, defaultContent] = frames[name] || frames['无']
  const phone = kind === 'devicePhone',
    tablet = kind === 'deviceTablet',
    device = phone || tablet
  const chrome = kind !== 'none',
    browser = kind.startsWith('browser'),
    dark = kind.endsWith('Dark') || device
  const u = Math.min(w, h) / 1080,
    frameScale = clamp(s.frameScale ?? 1, 0.6, 1.6)
  const scale = frameScale * u * z,
    margin = clamp(s.padding, 0, 42) * 10.8 * u
  const bh = Math.min(Math.max(w - 2 * margin, 2) / aspect, Math.max(h - 2 * margin, 2)),
    bw = bh * aspect
  const edge = Math.min(bw, bh),
    toolbarScale = clamp(s.toolbarScale ?? defaultToolbar, 0.65, 1.6)
  const inset = device ? Math.max(edge * (phone ? 0.036 : 0.046) * frameScale, 2 * u) : 0
  const bezel = device ? Math.min(inset, edge * (phone ? 0.08 : 0.09)) * z : 0
  const top =
    chrome && !device ? clamp(46 * u * frameScale * toolbarScale, 4 * u, Math.max(bh * 0.25, 4 * u)) * z : 0
  const sw = bw * z,
    sh = bh * z,
    sx = (w - sw) / 2 + dx * bw,
    sy = (h - sh + top) / 2 + dy * bh
  const outer = [sx - bezel, sy - bezel - top, sw + bezel * 2, sh + bezel * 2 + top]
  const toolbarHeight = (top || bezel) + Math.min(2 * scale, (top || bezel) * 0.08)
  const oc = clamp(s.outerRadius ?? defaultOuter, 0, 160),
    ic = clamp(s.contentRadius ?? defaultContent, 0, 160)
  const native = edge * z * (phone ? 0.145 : 0.034)
  const outerRadius = chrome
    ? Math.min(device ? ((native + bezel) * oc) / defaultOuter : scale * oc, Math.min(outer[2], outer[3]) / 2)
    : s.radius * u * z
  const contentRadius = chrome
    ? Math.min(device ? (native * ic) / defaultContent : ic * scale, (edge * z) / 2)
    : s.radius * u * z
  return {
    kind,
    chrome,
    phone,
    tablet,
    device,
    browser,
    dark,
    u,
    top,
    bezel,
    scale,
    toolbarHeight,
    outer,
    outerRadius,
    contentRadius,
    sx,
    sy,
    sw,
    sh,
  }
}
function path(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, Math.max(1, w), Math.max(1, h), Math.max(0, r))
}
function fill(g, color) {
  g.fillStyle = color
  g.fill()
}
function gradient(g, y, h, top, bottom) {
  const v = g.createLinearGradient(0, y, 0, y + h)
  v.addColorStop(0, top)
  v.addColorStop(1, bottom)
  return v
}
function circle(g, x, y, r, color) {
  g.beginPath()
  g.arc(x, y, r, 0, 2 * Math.PI)
  fill(g, color)
}
function label(g, value, x, y, width, size, color, bold = 500) {
  if (!value || width <= size) return
  g.save()
  g.beginPath()
  g.rect(x - width / 2, y - size, width, 2 * size)
  g.clip()
  g.font = bold + ' ' + size + 'px "Segoe UI", "Microsoft YaHei UI", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  let text = String(value).slice(0, 240)
  if (g.measureText(text).width > width) {
    while (text.length && g.measureText(text + '…').width > width) text = text.slice(0, -1)
    text += '…'
  }
  g.fillText(text, x, y)
  g.restore()
}
function toolbar(g, q, s) {
  const {
    outer: [x, y, w],
    dark,
    browser,
    toolbarHeight: h,
  } = q
  const fg = dark ? '#a4a4ab' : '#6e6e76',
    half = y + h / 2
  g.fillStyle = browser
    ? dark
      ? '#2c2c30'
      : '#f7f7f8'
    : gradient(g, y, h, dark ? '#414147' : '#fff', dark ? '#2a2a2f' : '#ecedf1')
  g.fillRect(x, y, w, h)
  g.fillStyle = dark ? '#161618e6' : '#dddde18c'
  g.fillRect(x, y + h - Math.max(0.6, h * 0.022), w, Math.max(0.6, h * 0.022))
  const d = Math.min(Math.max(h * 0.245, 1.5), h * 0.32),
    margin = Math.max(h * 0.42, d),
    gap = d * 1.68
  const colors = [
    ['#ff786e', '#ed4a45'],
    ['#ffcc54', '#f5a61a'],
    ['#5cdb66', '#21ad3d'],
  ]
  for (const [i, pair] of colors.entries())
    circle(g, x + margin + d / 2 + i * gap, half, d / 2, gradient(g, half - d / 2, d, ...pair))
  const edge = margin + d + gap * 2
  if (!browser) {
    label(g, s.frameTitle, x + w / 2, half, w - 2 * (edge + margin), h * 0.32, fg, 600)
    return
  }
  if (w < h * 7.8) return
  g.save()
  g.translate(x, half)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = h * 0.037
  g.strokeStyle = fg
  const side = edge + h * 0.52,
    a = h * 0.38
  path(g, side, -a * 0.43, a, a * 0.86, a * 0.16)
  g.stroke()
  g.beginPath()
  g.moveTo(side + a * 0.34, -a * 0.4)
  g.lineTo(side + a * 0.34, a * 0.4)
  g.stroke()
  for (const dir of [-1, 1]) {
    g.globalAlpha = dir > 0 ? 0.45 : 1
    const cx = side + a * (dir === -1 ? 2.3 : 3.6)
    g.beginPath()
    g.moveTo(cx - dir * a * 0.17, -a * 0.32)
    g.lineTo(cx + dir * a * 0.17, 0)
    g.lineTo(cx - dir * a * 0.17, a * 0.32)
    g.stroke()
  }
  g.globalAlpha = 1
  const plus = w - margin - a / 2
  g.beginPath()
  g.moveTo(plus - a * 0.36, 0)
  g.lineTo(plus + a * 0.36, 0)
  g.moveTo(plus, -a * 0.36)
  g.lineTo(plus, a * 0.36)
  g.stroke()
  path(g, plus - 2.3 * a, -a * 0.31, a * 0.68, a * 0.67, a * 0.12)
  g.stroke()
  g.beginPath()
  g.moveTo(plus - 2.12 * a, -a * 0.52)
  g.lineTo(plus - 1.4 * a, -a * 0.52)
  g.lineTo(plus - 1.4 * a, a * 0.12)
  g.stroke()
  g.restore()
  const left = side + 4.9 * a,
    right = plus - 3.4 * a,
    available = right - left
  if (available <= h) return
  const fh = h * 0.52,
    font = Math.max(5, fh * 0.4),
    address = (s.browserAddress || '').trim()
  g.font = '500 ' + font + 'px "Segoe UI"'
  const fw = Math.min(available, Math.max(w * 0.38, g.measureText(address).width + fh * 2.1))
  const cx = clamp(w / 2, left + fw / 2, right - fw / 2)
  path(g, x + cx - fw / 2, half - fh / 2, fw, fh, fh * 0.32)
  fill(g, dark ? '#3b3b40' : '#e8e8ec')
  label(g, address, x + cx, half, fw - fh, font, fg)
}
// Called inside the same transform and clip as the recording. The camera
// opening belongs in the foreground of this layer, before the 3D projection.
export function body(g, q, s, z) {
  const {
    outer: [x, y, w, h],
    outerRadius: r,
    contentRadius: ir,
    device,
    chrome,
    u,
    bezel,
  } = q
  const border = (s.border || 0) * u * z
  path(g, x - border, y - border, w + 2 * border, h + 2 * border, r + border)
  g.shadowColor = 'rgba(0,0,0,' + s.shadow / 100 + ')'
  g.shadowBlur = 46 * u
  g.shadowOffsetY = 18 * u
  fill(g, border ? s.borderColor : q.dark ? '#1e1e21' : '#eeeef0')
  g.shadowColor = 'transparent'
  path(g, x, y, w, h, r)
  g.clip()
  if (device) {
    const rim = g.createLinearGradient(x, y, x + w, y + h)
    for (const [t, c] of [
      [0, '#a4a5ac'],
      [0.08, '#39393e'],
      [0.32, '#92949b'],
      [0.57, '#26272c'],
      [0.92, '#808389'],
      [1, '#48494e'],
    ])
      rim.addColorStop(t, c)
    fill(g, rim)
    const gap = bezel * 0.14
    path(g, x + gap, y + gap, w - gap * 2, h - gap * 2, r - gap)
    fill(g, '#101013')
  } else if (chrome) toolbar(g, q, s)
  if (chrome) {
    path(g, q.sx, q.sy, q.sw, q.sh, ir)
    g.clip()
  }
}
export function foreground(g, q) {
  if (!q.phone) return
  const { sx, sy, sw, sh } = q
  const a = Math.min(sw, sh)
  if (a <= 4 || Math.max(sw, sh) / a < 1.75) return
  const length = 0.32 * a,
    thickness = 0.095 * a,
    gap = 0.028 * a,
    landscape = sw >= sh
  const x = landscape ? sx + gap : sx + (sw - length) / 2,
    y = landscape ? sy + (sh - length) / 2 : sy + gap
  const w = landscape ? thickness : length,
    h = landscape ? length : thickness
  path(g, x, y, w, h, thickness / 2)
  fill(g, '#030304')
  const cx = x + w - thickness * 0.5,
    cy = y + thickness * 0.5
  circle(g, cx, cy, thickness * 0.26, '#11131e')
  circle(g, cx, cy, thickness * 0.17, '#141c35')
  circle(g, cx - thickness * 0.04, cy - thickness * 0.045, thickness * 0.044, '#53639a')
}
