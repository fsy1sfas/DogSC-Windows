import { clamp } from './model.mjs'
// The same perspective formula as ScreenProjection.swift, with normalized
// screen coordinates, including the source crop and animated entry.
export function projection({
  w,
  h,
  ax,
  ay,
  az,
  lens,
  sx,
  sy,
  sw,
  sh,
  cw,
  ch,
  cropX,
  cropY,
  inScale,
  vertical,
}) {
  const [rx, ry, rz] = [ax, ay, az].map((v) => (v * Math.PI) / 180)
  const [cx, cy, cz] = [rx, ry, rz].map(Math.cos)
  const [ix, iy, iz] = [rx, ry, rz].map(Math.sin)
  const k = lens / (2 * Math.max(w, h))
  const A = cy * cz,
    B = ix * iy * cz - cx * iz,
    C = cy * iz,
    D = ix * iy * iz + cx * cz,
    E = iy * k,
    F = -ix * cy * k
  return {
    at(x, y) {
      const u = (sx + ((x - cropX) * sw) / cw - w / 2) * inScale
      const v = (sy + ((y - cropY) * sh) / ch - h / 2) * inScale + vertical
      const scale = Math.max(0.12, 1 + E * u + F * v)
      return [0.5 + (A * u + B * v) / scale / w, 0.5 + (C * u + D * v) / scale / h]
    },
    invert(x, y) {
      const u = (x - 0.5) * w,
        v = (y - 0.5) * h
      const a = A - u * E,
        b = B - u * F,
        c = C - v * E,
        d = D - v * F,
        det = a * d - b * c
      if (Math.abs(det) < 1e-8) return null
      return [
        (((u * d - b * v) / det / inScale + w / 2 - sx) / sw) * cw + cropX,
        ((((a * v - u * c) / det - vertical) / inScale + h / 2 - sy) / sh) * ch + cropY,
      ]
    },
  }
}
export function bounds(o, media, aspect) {
  const a = media.get(o.asset)
  const w = o.w ?? 0.3,
    h = a?.w ? (w * aspect * a.h) / a.w : (o.h ?? 0.15)
  return { x: o.x, y: o.y, w, h }
}
export function snap(target, near, axis, v, epsilon) {
  const key = axis === 'x' ? 'w' : 'h',
    half = target[key] / 2,
    tags = [
      { value: 0.5, guides: [0.5] },
      { value: half, guides: [0] },
      { value: 1 - half, guides: [1] },
    ]
  let before = null,
    after = null
  for (const b of near) {
    const mid = b[axis],
      left = mid - b[key] / 2,
      right = mid + b[key] / 2
    for (const p of [left, mid, right])
      for (const offset of [-half, 0, half]) tags.push({ value: p + offset, guides: [p] })
    if (right < v - half + epsilon && (!before || right > before)) before = right
    if (left > v + half - epsilon && (!after || left < after)) after = left
  }
  if (before != null && after != null) {
    const value = (before + after) / 2
    tags.unshift({ value, guides: [before, value - half, value + half, after] })
  }
  const best = tags
    .filter((t) => Math.abs(t.value - v) < epsilon)
    .sort((a, b) => Math.abs(a.value - v) - Math.abs(b.value - v))[0]
  return best || { value: clamp(v), guides: [] }
}
export function isRegion(o) {
  return ['柔化', '聚光', '马赛克'].includes(o?.type)
}
export function sourceItem(o) {
  return isRegion(o) || o?.type === '缩放'
}
export function handles(o, view) {
  if (!isRegion(o) || !view) return []
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([dx, dy]) => ({
    dx,
    dy,
    pt: view.at(o.x + (dx * o.w) / 2, o.y + (dy * o.h) / 2),
  }))
}
export function createGuides(ctx) {
  const { $, media } = ctx
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.id = 'selection-guide'
  svg.setAttribute('aria-hidden', 'true')
  $('stage').append(svg)
  let guides = {},
    mapping = null
  function show(view, o) {
    mapping = view
    if (!o || !view) {
      svg.innerHTML = ''
      return
    }
    const b = $('view').getBoundingClientRect(),
      base = $('stage').getBoundingClientRect(),
      w = b.width,
      h = b.height
    Object.assign(svg.style, {
      left: b.left - base.left + 'px',
      top: b.top - base.top + 'px',
      width: w + 'px',
      height: h + 'px',
    })
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    const points = handles(o, view)
    let body = ''
    if (points.length) {
      const pairs = points.map(({ pt: [x, y] }) => x * w + ',' + y * h).join(' ')
      body =
        '<polygon points="' +
        pairs +
        '" fill="none" stroke="#ffc066" stroke-width="1.7" stroke-dasharray="5 3"/>'
      for (const {
        pt: [x, y],
      } of points)
        body +=
          '<circle cx="' +
          w * x +
          '" cy="' +
          h * y +
          '" r="5" stroke="#8b3c14" stroke-width="1.3" fill="white"/>'
    }
    if (o.type === '缩放') {
      const [x, y] = view.at(o.x, o.y)
      body +=
        '<circle cx="' + x * w + '" cy="' + y * h + '" r="9" stroke="#2876da" fill="none" stroke-width="2"/>'
    }
    for (const [axis, values] of Object.entries(guides))
      for (const v of values) {
        const d = axis === 'x' ? 'M ' + v * w + ' 0 V ' + h : 'M 0 ' + h * v + ' H ' + w
        body +=
          '<path d="' +
          d +
          '" stroke="#172233" stroke-width="3"/><path d="' +
          d +
          '" stroke="#fff2ae" stroke-width="1.5"/>'
      }
    svg.innerHTML = body
  }
  function clear() {
    guides = {}
    svg.innerHTML = ''
  }
  function local(ev, o) {
    const r = $('view').getBoundingClientRect(),
      x = (ev.clientX - r.left) / r.width,
      y = (ev.clientY - r.top) / r.height
    return sourceItem(o) ? mapping?.invert(x, y) : [x, y]
  }
  function grab(o, ev) {
    const r = $('view').getBoundingClientRect()
    const corner = handles(o, mapping).find(
      ({ pt: [x, y] }) =>
        Math.hypot(x * r.width + r.left - ev.clientX, y * r.height + r.top - ev.clientY) < 13,
    )
    const point = local(ev, o)
    if (!point) return
    const offset = point.map((p, i) => (i ? p - o.y : p - o.x))
    if (
      o.type !== '缩放' &&
      (Math.abs(offset[0]) > (o.w || 0.5) / 2 || Math.abs(offset[1]) > (o.h || 0.25) / 2)
    )
      offset.fill(0)
    return {
      o,
      corner,
      offset,
      anchor: corner ? [o.x - (corner.dx * o.w) / 2, o.y - (corner.dy * o.h) / 2] : null,
    }
  }
  function drag(state, ev) {
    const { o, corner, anchor, offset } = state,
      pt = local(ev, o)
    if (!pt) return
    const r = $('view').getBoundingClientRect(),
      s = ctx.p.settings
    guides = {}
    if (corner) {
      const x = clamp(pt[0]),
        y = clamp(pt[1])
      o.w = Math.max(0.01, Math.abs(x - anchor[0]))
      o.h = Math.max(0.01, Math.abs(y - anchor[1]))
      o.x = (x + anchor[0]) / 2
      o.y = (y + anchor[1]) / 2
      return
    }
    const visual = ctx.p.overlays.filter(
      (other) =>
        other !== o &&
        other.start <= ctx.t &&
        other.end > ctx.t &&
        ['贴图', '画中画', '文字'].includes(other.type),
    )
    for (const [j, k] of ['x', 'y'].entries()) {
      const v = clamp(pt[j] - offset[j])
      if (s.snap && !ev.altKey && !sourceItem(o)) {
        const hit = snap(
          bounds(o, media, r.width / r.height),
          visual.map((other) => bounds(other, media, r.width / r.height)),
          k,
          v,
          6 / (j ? r.height : r.width),
        )
        guides[k] = hit.guides
        o[k] = clamp(hit.value)
      } else o[k] = v
    }
  }
  return { show, clear, grab, drag }
}
