import { cancelSeek, seekMedia, waitingForFrame } from './seeking.mjs'
import {
  BufferSource,
  BufferTarget,
  Input,
  Output,
  ALL_FORMATS,
  Mp4OutputFormat,
  EncodedPacketSink,
  CanvasSource,
} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
import { canonicalTime, layout, clamp, duration } from './model.mjs'
export function* slices(p, fps, n, steps = 2) {
  for (const seg of layout(p)) {
    const first = Math.ceil(canonicalTime(seg.start, fps) * fps - 1e-7)
    const last = Math.min(n, Math.ceil(canonicalTime(seg.end, fps) * fps - 1e-7))
    for (let lo = first; lo < last; lo += steps * fps)
      yield { ...seg, lo, hi: Math.min(last, lo + steps * fps) }
  }
}
async function digest(data) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
}
export async function prepareKeys(p, media, plan, canvas, kind) {
  const text = new TextEncoder()
  const { showWave, showCuts, showThumb, snap, normal, duck, gain, system, mic, interaction, ...visual } =
    p.settings
  const assets = p.assets
    .filter((a) => media.get(a.name)?.tag !== 'audio')
    .map(({ events, ...a }) => {
      const f = media.get(a.name)?.file
      return [a, f?.url, f?.bytes, f?.modified, f?.stamp]
    })
  const common = await digest(
    text.encode(
      JSON.stringify(['043.6', kind, visual, assets, canvas.width, canvas.height, plan.fps, duration(p)]),
    ),
  )
  return async (seg) => {
    const { lo, hi, start, c } = seg
    const active = (o) => o.start < hi / plan.fps && o.end > lo / plan.fps
    const rows = plan.rows.slice(Math.max(0, lo - 1) * 8, hi * 8)
    const key = [
      common,
      lo,
      hi,
      start,
      c,
      p.captions.filter(active),
      p.overlays.filter((o) => o.type !== '声音' && active(o)),
      await digest(rows),
      await digest(plan.visible.slice(Math.max(0, lo - 1), hi)),
    ]
    return digest(text.encode(JSON.stringify(key)))
  }
}
export async function encodeSlice(canvas, codec, bitrate, fps, seg, draw) {
  const target = new BufferTarget(),
    mux = new Output({ format: new Mp4OutputFormat(), target })
  const video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 })
  mux.addVideoTrack(video, { frameRate: fps })
  await mux.start()
  try {
    await draw(async (j) => video.add((j - seg.lo) / fps, 1 / fps))
    video.close()
    await mux.finalize()
    return new Uint8Array(target.buffer)
  } catch (e) {
    await mux.cancel().catch(() => {})
    throw e
  }
}
export async function remuxSlice(data, seg, fps, video, feed, abort) {
  const input = new Input({ formats: ALL_FORMATS, source: new BufferSource(data) })
  try {
    const track = await input.getPrimaryVideoTrack()
    const decoderConfig = await track.getDecoderConfig()
    const sink = new EncodedPacketSink(track)
    let i = 0
    for await (const packet of sink.packets()) {
      if (abort()) throw Error('已取消导出')
      const stamp = (seg.lo + Math.round(packet.timestamp * fps)) / fps
      await feed((seg.lo + i) / fps)
      await video.add(
        packet.clone({ timestamp: stamp, duration: 1 / fps }),
        i ? undefined : { decoderConfig },
      )
      i++
    }
    if (i !== seg.hi - seg.lo) throw Error('缓存帧数不完整，请清理缓存再试')
  } finally {
    input.dispose()
  }
}
export function previewStore(ctx, run) {
  let ready = [],
    generation = 0,
    current = null
  const videos = new Map()
  function dispose(key) {
    const v = videos.get(key)
    if (v) {
      cancelSeek(v)
      v.pause()
      URL.revokeObjectURL(v.src)
      v.removeAttribute('src')
      v.load()
      videos.delete(key)
    }
  }
  function reset() {
    generation++
    ready = []
    current = null
    for (const k of [...videos.keys()]) dispose(k)
    document.querySelectorAll('.prepared').forEach((x) => x.remove())
    ctx.$('prepStatus')?.remove()
  }
  function decorate() {
    const rail = document.querySelector('.ruler .rail')
    if (!rail) return
    rail.querySelectorAll('.prepared').forEach((x) => x.remove())
    const d = duration(ctx.p)
    for (const { start, end } of ready) {
      const bar = document.createElement('i')
      bar.className = 'prepared'
      bar.style.cssText = 'left:' + (start / d) * 100 + '%;width:' + ((end - start) / d) * 100 + '%'
      rail.append(bar)
    }
  }
  async function load(record) {
    if (!record || videos.has(record.key) || record.pending) return
    const id = generation
    record.pending = true
    try {
      const data = await ctx.call('cacheGet', record.key)
      if (id !== generation || !data) return
      const el = document.createElement('video')
      el.muted = true
      el.preload = 'auto'
      el.src = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }))
      el.onloadeddata = () => {
        if (id === generation) ctx.draw()
      }
      videos.set(record.key, el)
      while (videos.size > 4) dispose([...videos.keys()].find((k) => k !== current))
    } finally {
      record.pending = false
    }
  }
  function frame(t, playing) {
    const i = ready.findIndex((s) => s.start <= t && s.end > t)
    const row = ready[i]
    if (current !== row?.key) {
      videos.get(current)?.pause()
      current = row?.key
    }
    if (!row) return
    load(row)
    if (playing) load(ready[i + 1])
    const el = videos.get(current)
    if (!el || el.readyState < 2) return
    const target = t - row.start
    if (playing) seekMedia(el, target, true)
    if (playing && el.paused) el.play().catch(() => {})
    else if (!playing && !el.paused) el.pause()
    if (!waitingForFrame(el) && playing && Math.abs(target - el.currentTime) < 0.12) return el
  }
  async function prepare(ranges) {
    const id = ++generation
    const status = document.createElement('button')
    ctx.$('prepStatus')?.remove()
    status.id = 'prepStatus'
    status.textContent = '预渲染中 · 取消'
    ctx.$('tools').prepend(status)
    status.onclick = () => {
      generation++
      status.remove()
    }
    try {
      await run(
        ctx,
        ranges,
        () => generation !== id || ctx.busy,
        (record) => {
          if (id !== generation) return
          ready = ready.filter((x) => x.key !== record.key)
          ready.push(record)
          ready.sort((a, b) => a.start - b.start)
          decorate()
          status.textContent = '已准备 ' + ready.length + ' 段 · 取消'
          if (ready.length === 1) load(record)
        },
      )
      if (id === generation) ctx.toast('绿色区段已准备好 · 导出使用原画质')
    } catch (e) {
      if (id === generation) ctx.toast(e.message)
    } finally {
      status.remove()
    }
  }
  return {
    reset,
    decorate,
    prepare,
    frame,
    stop() {
      videos.get(current)?.pause()
    },
    get ranges() {
      return ready
    },
  }
}
