import { position, clamp } from './model.mjs'
export function limits(a, rect) {
  const x = Math.round(clamp(rect.x, 0, a.w - 8)),
    y = Math.round(clamp(rect.y, 0, a.h - 8))
  return { x, y, w: Math.round(clamp(rect.w, 8, a.w - x)), h: Math.round(clamp(rect.h, 8, a.h - y)) }
}
export function cropped(a, s) {
  return limits(a, {
    x: (a.w * s.cropX) / 100,
    y: (a.h * s.cropY) / 100,
    w: (a.w * s.cropW) / 100,
    h: (a.h * s.cropH) / 100,
  })
}
export function coordinates(a, r) {
  return {
    cropX: (100 * r.x) / a.w,
    cropY: (100 * r.y) / a.h,
    cropW: (100 * r.w) / a.w,
    cropH: (100 * r.h) / a.h,
  }
}
export async function cropStudio(ctx, c) {
  const { p, $, stop, hide, popup, guard, edit } = ctx
  stop()
  const at = position(p, ctx.t)
  const clip = c || at.c
  const asset = p.assets.find((a) => a.name === clip.asset)
  const rec = ctx.media.get(clip.asset)
  const t = clip.id === at.c.id ? at.source : clip.start
  const frame = await rec.sink.getCanvas(Math.min(t, Math.max(0, rec.duration - 0.002)))
  if (!frame || ctx.p !== p) throw Error('当前帧暂时不可用')
  let r = cropped(asset, c?.crop || p.settings),
    preview = false,
    drag
  const raw = document.createElement('canvas')
  raw.width = frame.canvas.width
  raw.height = frame.canvas.height
  raw.getContext('2d').drawImage(frame.canvas, 0, 0)
  popup(
    '<div class="row"><h2>' +
      (c ? '裁切所选片段' : '裁切全片') +
      '</h2><output id="cropSize"></output></div><canvas id="cropFrame" tabindex="0"></canvas><p class="muted">拖动选区或边角 · 方向键微调 · Shift 移动 10 像素 · 空格预览</p><div class="row"><button id="cropDefault">重置</button><button id="cropPreview">预览</button><span class="spacer"></span><button id="cropCancel">取消</button><button id="cropApply" class="accent">完成</button></div>',
  )
  const canvas = $('cropFrame'),
    g = canvas.getContext('2d')
  const scale = Math.min(1, 1440 / asset.w, 880 / asset.h)
  canvas.width = Math.round(asset.w * scale)
  canvas.height = Math.round(asset.h * scale)
  const sx = canvas.width / asset.w,
    sy = canvas.height / asset.h
  function draw() {
    $('cropSize').textContent = r.w + ' × ' + r.h + ' px'
    $('cropPreview').textContent = preview ? '继续裁切' : '预览'
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, canvas.width, canvas.height)
    if (preview) {
      const q = Math.min(canvas.width / r.w, canvas.height / r.h)
      g.drawImage(
        raw,
        r.x,
        r.y,
        r.w,
        r.h,
        (canvas.width - r.w * q) / 2,
        (canvas.height - r.h * q) / 2,
        r.w * q,
        r.h * q,
      )
      return
    }
    g.drawImage(raw, 0, 0, canvas.width, canvas.height)
    const x = r.x * sx,
      y = r.y * sy,
      w = r.w * sx,
      h = r.h * sy
    g.fillStyle = '#090e1db3'
    g.beginPath()
    g.rect(0, 0, canvas.width, canvas.height)
    g.rect(x, y, w, h)
    g.fill('evenodd')
    g.lineWidth = 2
    g.strokeStyle = '#5e9aff'
    g.strokeRect(x, y, w, h)
    g.strokeStyle = '#fffa'
    g.lineWidth = 1
    for (const t of [1 / 3, 2 / 3]) {
      g.beginPath()
      g.moveTo(x + w * t, y)
      g.lineTo(x + w * t, y + h)
      g.moveTo(x, y + h * t)
      g.lineTo(x + w, y + h * t)
      g.stroke()
    }
    g.fillStyle = '#fff'
    for (const a of [x, x + w]) for (const b of [y, y + h]) g.fillRect(a - 7, b - 7, 14, 14)
  }
  const point = (e) => {
    const b = canvas.getBoundingClientRect()
    return [
      Math.round(((e.clientX - b.x) * asset.w) / b.width),
      Math.round(((e.clientY - b.y) * asset.h) / b.height),
    ]
  }
  canvas.onpointerdown = (e) => {
    if (preview || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    const [x, y] = point(e),
      margin = (16 * asset.w) / canvas.clientWidth
    const hx = Math.abs(x - r.x) < margin ? -1 : Math.abs(x - r.x - r.w) < margin ? 1 : 0
    const hy = Math.abs(y - r.y) < margin ? -1 : Math.abs(y - r.y - r.h) < margin ? 1 : 0
    const inside = x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
    drag = { x, y, hx, hy, base: r, newBox: e.altKey || (!inside && !hx && !hy) }
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    const [x, y] = point(e),
      { base: b, hx, hy } = drag
    if (drag.newBox)
      r = limits(asset, {
        x: Math.min(x, drag.x),
        y: Math.min(y, drag.y),
        w: Math.abs(drag.x - x),
        h: Math.abs(drag.y - y),
      })
    else if (!hx && !hy)
      r = { ...b, x: clamp(b.x + x - drag.x, 0, asset.w - b.w), y: clamp(b.y + y - drag.y, 0, asset.h - b.h) }
    else {
      const l = hx < 0 ? clamp(x, 0, b.x + b.w - 8) : b.x,
        top = hy < 0 ? clamp(y, 0, b.y + b.h - 8) : b.y
      r = limits(asset, { x: l, y: top, w: (hx > 0 ? x : b.x + b.w) - l, h: (hy > 0 ? y : b.y + b.h) - top })
    }
    draw()
  }
  canvas.onlostpointercapture = () => (drag = null)
  canvas.onkeydown = (e) => {
    if (e.key === 'Escape' && drag) {
      e.preventDefault()
      r = drag.base
      drag = null
      draw()
      return
    }
    if (e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) $('cropPreview').click()
      return
    }
    if (!e.key.startsWith('Arrow') || preview) return
    e.preventDefault()
    const n = e.shiftKey ? 10 : 1
    r.x = clamp(r.x + n * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')), 0, asset.w - r.w)
    r.y = clamp(r.y + n * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp')), 0, asset.h - r.h)
    draw()
  }
  $('cropDefault').onclick = () => {
    r = { x: 0, y: 0, w: asset.w, h: asset.h }
    preview = false
    draw()
    canvas.focus()
  }
  $('cropPreview').onclick = () => {
    preview = !preview
    draw()
    canvas.focus()
  }
  $('cropCancel').onclick = hide
  $('cropApply').onclick = guard(() => {
    if (p !== ctx.p) throw Error('工程已切换')
    const values = coordinates(asset, r)
    hide()
    edit(() => {
      if (c) {
        for (const item of p.clips) if (c === item || ctx.multi.has(item.id)) item.crop = { ...values }
      } else Object.assign(p.settings, values)
    }, false)
  })
  draw()
  canvas.focus()
}
