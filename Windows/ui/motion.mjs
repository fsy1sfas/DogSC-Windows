import {
  Output,
  BufferTarget,
  WebMOutputFormat,
  CanvasSource,
} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
import { prefs } from './settings.mjs'
export async function motion(ctx, attach, qa) {
  if (ctx.baking) throw Error('正在准备动效，可在时间线工具栏取消')
  const origin = ctx.p,
    requestedTime = ctx.t
  const { call, stop, popup, hide, $, esc, guard } = ctx
  stop()
  const config = qa || (await call('motionOpen'))
  if (!config) return
  const fields = Object.entries(config.params || {})
    .filter(([k, v]) => ['string', 'number'].includes(typeof v))
    .slice(0, 20)
  popup(
    '<h2>HTML 动效</h2><p>' +
      esc(config.name) +
      '</p><canvas id="motionEdit" tabindex="0" width="1280" height="720" aria-label="位置预览"></canvas><p class="muted">拖动标题或用方向键微调 · Delete 隐藏 · 双击空白还原</p><div class="stack" style="max-height:190px;overflow:auto">' +
      fields
        .map(
          ([k, v], i) =>
            '<label class="row"><span>' +
            esc(k) +
            '</span><input id="param' +
            i +
            '" type="text" value="' +
            esc(v) +
            '"></label>',
        )
        .join('') +
      '</div><div class="row"><span>时长（秒）</span><input id="motionLength" type="number" min=".1" max="60" value="' +
      Number(config.duration) +
      '"></div><label class="row"><input type="checkbox" id="allowBackground">在后台渲染，继续剪辑</label><div class="row"><button id="dismiss">取消</button><button class="accent" id="bake">渲染为透明视频</button></div>',
  )
  const layout = structuredClone(config.params?.__layout || {})
  const viewport = $('motionEdit')
  let boxes = [],
    version = 0,
    selected = null,
    drag = null,
    baking = false
  const values = () => ({
    ...Object.fromEntries(
      fields.map(([k, v], i) => [
        k,
        typeof v === 'number' ? Number($('param' + i)?.value) : $('param' + i)?.value,
      ]),
    ),
    __layout: layout,
  })
  async function preview() {
    if (baking || !viewport.isConnected) return
    const tag = ++version
    const result = await call('motionPreview', values())
    if (tag !== version || baking) return
    boxes = result.boxes
    viewport.dataset.regions = JSON.stringify(boxes)
    const image = await createImageBitmap(new Blob([result.png], { type: 'image/png' }))
    if (!baking && tag === version) {
      const g = viewport.getContext('2d')
      g.clearRect(0, 0, 1280, 720)
      g.drawImage(image, 0, 0)
      const b = boxes.find((o) => o.i === selected)
      if (b) {
        g.strokeStyle = '#53f6bc'
        g.lineWidth = 4
        g.strokeRect(1280 * b.x, 720 * b.y, 1280 * b.w, 720 * b.h)
      }
    }
    image.close()
  }
  const point = (e) => {
    const r = viewport.getBoundingClientRect()
    return [(e.clientX - r.x) / r.width, (e.clientY - r.y) / r.height]
  }
  viewport.onpointerdown = (e) => {
    const [x, y] = point(e)
    const hit = [...boxes].reverse().find((b) => b.x <= x && b.y <= y && x < b.x + b.w && y < b.y + b.h)
    if (!hit) {
      selected = null
      guard(preview)()
      return
    }
    selected = hit.i
    const v = (layout[selected] ??= { x: 0, y: 0 })
    drag = { x, y, left: v.x, top: v.y }
    viewport.setPointerCapture(e.pointerId)
    viewport.focus()
    guard(preview)()
  }
  viewport.onpointermove = (e) => {
    if (!drag) return
    const [x, y] = point(e),
      o = layout[selected]
    o.x = Math.round(drag.left + 1280 * (x - drag.x))
    o.y = Math.round(drag.top + 720 * (y - drag.y))
  }
  viewport.onlostpointercapture = () => {
    drag = null
    guard(preview)()
  }
  viewport.ondblclick = () => {
    for (const key of Object.keys(layout)) delete layout[key]
    selected = null
    guard(preview)()
  }
  viewport.onkeydown = (e) => {
    if (selected == null) return
    const o = layout[selected],
      step = e.shiftKey ? 10 : 1
    if (e.key === 'Delete') o.hidden = !o.hidden
    else if (e.key === 'ArrowLeft') o.x -= step
    else if (e.key === 'ArrowRight') o.x += step
    else if (e.key === 'ArrowUp') o.y -= step
    else if (e.key === 'ArrowDown') o.y += step
    else return
    e.preventDefault()
    guard(preview)()
  }
  for (const [i] of fields.entries()) $('param' + i).onchange = guard(preview)
  await preview()
  $('dismiss').onclick = () => {
    hide()
    call('motionClose')
  }
  $('bake').onclick = guard(async () => {
    let cancelled = false
    baking = true
    const params = Object.fromEntries(
      fields.map(([k, v], i) => [
        k,
        typeof v === 'number' ? Number($('param' + i).value) : $('param' + i).value,
      ]),
    )
    params.__layout = layout
    const fps = 30,
      n = Math.ceil(Math.min(60, Math.max(0.1, Number($('motionLength').value) || 1)) * fps)
    const background = $('allowBackground').checked
    const job = (ctx.baking = {
      origin,
      cancel: () => {
        cancelled = true
      },
    })
    const target = qa?.replace && origin.overlays.find((o) => o.id === qa.replace)
    const previousAsset = target?.asset
    let badge
    if (background) {
      hide()
      badge = document.createElement('button')
      badge.id = 'motionProgress'
      badge.textContent = '动效准备中 · 取消'
      $('tools').prepend(badge)
      badge.onclick = job.cancel
    } else
      popup(
        '<h2>正在逐帧渲染</h2><progress id="progress" max="' +
          n +
          '" value="0"></progress><div class="row"><button id="cancelMotion">取消</button></div>',
      )
    if (!background)
      $('cancelMotion').onclick = () => {
        cancelled = true
        hide()
      }
    const c = document.createElement('canvas')
    c.width = 1280
    c.height = 720
    const g = c.getContext('2d')
    const out = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() })
    const video = new CanvasSource(c, { codec: 'vp9', alpha: 'keep', bitrate: 5500000 })
    out.addVideoTrack(video, { frameRate: fps })
    const active = () =>
      ctx.p === origin && !cancelled && (background || $('modal').open) && ctx.baking === job
    try {
      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(JSON.stringify(['motion-v043', config.source, params, n, fps])),
      )
      const key = Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('')
      const cache = config.source && prefs().cacheEnabled
      let data = cache ? await call('cacheGet', key).catch(() => null) : null
      if (!data) {
        await out.start()
        for (let i = 0; i < n; i++) {
          if (!active()) {
            await out.cancel()
            return
          }
          if (background && ctx.playing) await new Promise((resolve) => setTimeout(resolve, 40))
          const png = await call('motionFrame', i / fps, params)
          const img = await createImageBitmap(new Blob([png], { type: 'image/png' }))
          g.clearRect(0, 0, c.width, c.height)
          g.drawImage(img, 0, 0)
          img.close()
          await video.add(i / fps, 1 / fps)
          if (background) badge.textContent = '动效 ' + Math.round(((i + 1) * 100) / n) + '% · 取消'
          else if ($('progress')) $('progress').value = i + 1
        }
        video.close()
        await out.finalize()
        data = new Uint8Array(out.target.buffer)
        if (cache && active()) await call('cachePut', key, data, +prefs().cacheGB).catch(() => false)
      }
      if (background) {
        badge.textContent = '动效已就绪 · 取消'
        while (active() && (ctx.playing || ctx.busy || $('modal').open))
          await new Promise((resolve) => setTimeout(resolve, 170))
      }
      if (!active()) return
      if (qa?.replace && origin.overlays.find((o) => o.id === qa.replace)?.asset !== previousAsset)
        throw Error('原动效已更改，请重新选择')
      const file = await call('cam', data)
      if (!active()) return
      await attach({
        ...file,
        preparedAt: background ? requestedTime : undefined,
        label: config.name,
        motion: config.source
          ? { source: config.source, params, duration: n / fps, name: config.name }
          : null,
      })
    } finally {
      badge?.remove()
      if (ctx.baking === job) {
        ctx.baking = null
        if (!background && ctx.p === origin) hide()
        await call('motionClose')
      }
    }
  })
}
