import { cancelSeek, seekMedia, ensureFrame } from './seeking.mjs'
import { cues, mixCues } from './foley.mjs'
import { prefs } from './settings.mjs'
import { slices, prepareKeys, encodeSlice, remuxSlice } from './prepared.mjs'
import { EncodedVideoPacketSource } from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
import { canonicalTime } from './model.mjs'
import { analyze, duckAt, gainAt, cameraTime, previewGain } from './audio.mjs'
import {
  Input,
  CustomSource,
  ALL_FORMATS,
  CanvasSink,
  AudioBufferSink,
  Output,
  Mp4OutputFormat,
  CanvasSource,
  AudioBufferSource,
  StreamTarget,
} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'
import { clamp, layout, duration, position, dimensions, planInput, mediaTime } from './model.mjs'
import { makeRenderer } from './render.mjs'
const call = (...args) => host.call(...args)
const wait = (el, event, ms = 15000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => bad('素材载入超时'), ms)
    function dispose() {
      clearTimeout(timer)
      el.removeEventListener(event, ok)
      el.removeEventListener('error', bad)
    }
    function ok() {
      dispose()
      resolve()
    }
    function bad(e) {
      dispose()
      reject(Error(typeof e === 'string' ? e : '无法解码该素材，请检查视频格式'))
    }
    el.addEventListener(event, ok)
    el.addEventListener('error', bad)
  })
export async function loadMedia(file) {
  const tag = /\.(png|jpg|jpeg|gif|webp)$/i.test(file.name)
    ? 'img'
    : /\.(m4a|wav|ogg|mp3|flac|weba)$/i.test(file.name)
      ? 'audio'
      : 'video'
  const el = document.createElement(tag),
    obj = { el, file, tag }
  if (tag === 'img') {
    el.src = file.url
    await el.decode()
    obj.thumb = el.src
    return { ...obj, w: el.naturalWidth, h: el.naturalHeight }
  }
  el.preload = 'auto'
  el.muted = true
  const loaded = wait(el, 'loadeddata')
  el.src = file.url
  await loaded
  const input = (obj.input = new Input({
    source: new CustomSource({
      getSize: () => file.bytes,
      read: (a, b) => call('read', file.id, a, b),
      prefetchProfile: 'fileSystem',
    }),
    formats: ALL_FORMATS,
  }))
  obj.duration = Number.isFinite(el.duration) ? el.duration : await input.computeDuration()
  if (!Number.isFinite(obj.duration) || obj.duration <= 0) throw Error('素材时长无效')
  if (tag === 'video') {
    obj.w = el.videoWidth
    obj.h = el.videoHeight
    const track = await input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw Error('当前系统不支持这个视频的解码器')
    obj.track = track
    obj.sink = new CanvasSink(track, { poolSize: 3, alpha: true })
    const c = document.createElement('canvas')
    c.width = 352
    c.height = 198
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height)
    obj.thumb = c.toDataURL('image/jpeg', 0.8)
  }
  const audio = await input.getPrimaryAudioTrack()
  if (audio) {
    obj.audio = new AudioBufferSink(audio)
    obj.audioTrack = audio
  }
  return obj
}
export async function filmstrip(rec) {
  if (!rec.track) return
  const n = clamp(Math.ceil(rec.duration / 1.5), 4, 48)
  const c = document.createElement('canvas')
  c.width = n * 104
  c.height = 58
  const sink = new CanvasSink(rec.track, { width: 104, height: 58, fit: 'cover', poolSize: 2 })
  let i = 0
  for await (const f of sink.canvasesAtTimestamps(
    Array.from({ length: n }, (_, k) => ((k + 0.3) * rec.duration) / n),
  )) {
    if (f) c.getContext('2d').drawImage(f.canvas, i * 104, 0, 104, 58)
    i++
  }
  rec.strip = c.toDataURL('image/jpeg', 0.75)
}
export const waveform = analyze
export function disposeMedia(media) {
  for (const m of media.values()) {
    m.gainNode?.disconnect()
    m.sourceNode?.disconnect()
    cancelSeek(m.el)
    m.el.onseeked = m.el.onloadeddata = null
    m.el.pause?.()
    m.el.removeAttribute('src')
    m.el.load?.()
    m.input?.dispose()
  }
  media.clear()
}
export async function getPlan(p, fps = 60) {
  const req = planInput(p, fps),
    plan = await call('plan', req)
  let visible = false,
    j = 0
  plan.visible = new Uint8Array(plan.count)
  for (let i = 0; i < plan.count; i++) {
    while (j < req.events.length && req.events[j][0] <= i / fps) visible = req.events[j++][3] !== 3
    plan.visible[i] = +visible
  }
  return plan
}
function companions(p, t) {
  const { c, source } = position(p, t),
    a = p.assets.find((a) => a.name === c.asset),
    s = p.settings
  const list = [[a.name, source, c.freeze ? 0 : c.rate, c.volume * s.gain]]
  if (a.camera)
    list.push([a.camera, Math.max(0, cameraTime(a, source, s.camOffset || 0)), c.freeze ? 0 : c.rate, 0])
  if (a.system) list.push([a.system, source, c.freeze ? 0 : c.rate, s.system * c.volume])
  if (a.mic) list.push([a.mic, source, c.freeze ? 0 : c.rate, s.mic * c.volume])
  for (const o of p.overlays)
    if (o.asset && o.start <= t && t < o.end && ['声音', '画中画'].includes(o.type))
      list.push([o.asset, mediaTime(o, t), o.rate ?? 1, o.volume ?? 1, o.id])
  return list
}
export function sync(p, media, t, playing, force = false, tempo = 1) {
  const { c } = position(p, t),
    a = p.assets.find((x) => x.name === c.asset)
  const live = new Set(),
    items = companions(p, t)
  const bg = media.get(p.settings.background)
  if (bg?.tag !== 'video' && media.get('@wallpaper')?.owner) {
    const clone = media.get('@wallpaper').el
    cancelSeek(clone)
    clone.onloadeddata = clone.onseeked = null
    clone.pause()
    clone.removeAttribute('src')
    clone.load()
    media.delete('@wallpaper')
  }
  if (bg?.tag === 'video') items.push([p.settings.background, t % bg.duration, 1, 0, '@wallpaper'])
  let reduction = 1
  if (p.settings.duck) {
    for (const [name, at, rate, gain, id] of items) {
      if (rate && gain && (name === a.mic || p.overlays.some((o) => o.id === id && o.role === '配音')))
        reduction = Math.min(reduction, duckAt(media.get(name), at))
    }
  }
  for (const [source, offset, rate, gain, instance] of items) {
    if (instance && media.has(instance) && media.get(instance).owner !== source) {
      cancelSeek(media.get(instance).el)
      const stale = media.get(instance)
      stale.el.onloadeddata = stale.el.onseeked = null
      stale.el.pause()
      stale.el.removeAttribute('src')
      stale.el.load()
      stale.sourceNode?.disconnect()
      stale.gainNode?.disconnect()
      media.delete(instance)
    }
    const key = instance || source
    if (instance && !media.has(instance)) {
      const origin = media.get(source)
      if (!origin) continue
      const el = origin.el.cloneNode()
      el.muted = true
      el.preload = 'auto'
      el.onseeked = origin.el.onseeked
      el.onloadeddata = origin.el.onseeked
      media.set(instance, { el, duration: origin.duration, tag: origin.tag, owner: source })
    }
    const rec = media.get(key)
    if (!rec) continue
    const el = rec.el
    if (offset >= rec.duration && rec.tag === 'audio') continue
    live.add(key)
    const vol =
      gain *
      (p.settings.normal ? gainAt(media.get(source), offset) : 1) *
      (source === a.mic || p.overlays.some((o) => o.id === instance && o.role === '配音') ? 1 : reduction)
    previewGain(rec, vol * Number(document.getElementById('monitorLevel')?.value ?? 1))
    el.muted = !gain || !rate || rate > 16
    const effective = clamp(rate * tempo, 0.25, 16)
    const rateChange = el.playbackRate !== effective
    if (rateChange) el.playbackRate = effective
    const target = clamp(offset, 0, Math.max(0, rec.duration - 0.003))
    const discontinuity = rec.lastClip !== c.id || target + 0.001 < rec.lastTarget
    rec.lastClip = c.id
    rec.lastTarget = target
    seekMedia(el, target, playing, force || rateChange || discontinuity, rate * tempo)
    if (playing && rate > 0 && rate <= 16 && offset < rec.duration) {
      if (el.paused) el.play().catch(() => {})
    } else if (!el.paused) el.pause()
  }
  for (const [name, m] of media) {
    if (live.has(name) || !m.el.pause) continue
    if (!m.el.paused) m.el.pause()
    if (m.lastClip != null) {
      cancelSeek(m.el)
      m.lastClip = null
      m.lastTarget = null
    }
  }
}
export async function waitForVisuals(p, media, t) {
  const items = companions(p, t)
  if (media.get(p.settings.background)?.tag === 'video')
    items.push([p.settings.background, 0, 0, 0, '@wallpaper'])
  await Promise.all(
    items.map(([source, , , , id]) => {
      const m = media.get(id || source)
      if (m?.tag === 'video') return ensureFrame(m.el)
    }),
  )
}
export function tracks(p, media) {
  const items = []
  for (const { c, start, end } of layout(p)) {
    if (c.freeze) continue
    const a = p.assets.find((a) => a.name === c.asset),
      s = p.settings
    for (const [key, gain, voice] of [
      [a.name, s.gain, false],
      [a.mic, s.mic, true],
      [a.system, s.system, false],
    ]) {
      const rec = media.get(key)
      if (rec?.audio && c.volume * gain > 0)
        items.push({ start, end, offset: c.start, rate: c.rate, gain: c.volume * gain, rec, voice })
    }
  }
  for (const o of p.overlays) {
    const rec = media.get(o.asset)
    if (rec?.audio && o.volume > 0)
      items.push({
        start: o.start,
        end: o.end,
        offset: o.offset || 0,
        rate: o.rate ?? 1,
        gain: o.volume,
        voice: o.role === '配音',
        rec,
        fade: o.fade,
        noFadeIn: o.noFadeIn,
        noFadeOut: o.noFadeOut,
      })
  }
  return items
}
const sr = 48000
export async function mix(items, s, t, dt) {
  const n = Math.round(dt * sr),
    buf = new AudioBuffer({ length: n, sampleRate: sr, numberOfChannels: 2 })
  const l = buf.getChannelData(0),
    r = buf.getChannelData(1),
    voice = new Float32Array(n).fill(1)
  if (s.normal || s.duck) await Promise.all([...new Set(items.map((i) => i.rec))].map(analyze))
  for (const a of items
    .filter((x) => x.start < t + dt && x.end > t)
    .sort((a, b) => Number(!!b.voice) - Number(!!a.voice))) {
    const from = Math.max(t, a.start),
      to = Math.min(t + dt, a.end)
    const srcStart = a.offset + (from - a.start) * a.rate,
      srcEnd = a.offset + (to - a.start) * a.rate
    if (srcStart >= a.rec.duration) continue
    for await (const b of a.rec.audio.buffers(
      Math.max(0, srcStart - 0.05),
      Math.min(a.rec.duration, srcEnd + 0.01),
    )) {
      const x = b.buffer.getChannelData(0),
        y = b.buffer.numberOfChannels > 1 ? b.buffer.getChannelData(1) : x,
        rate = b.buffer.sampleRate
      const first = Math.max(
        0,
        Math.round((from - t) * sr),
        Math.ceil((a.start + (b.timestamp - a.offset) / a.rate - t) * sr - 1e-5),
      )
      const last = Math.min(
        n,
        Math.round((to - t) * sr),
        Math.ceil((a.start + (b.timestamp + x.length / rate - a.offset) / a.rate - t) * sr - 1e-5),
      )
      for (let i = first; i < last; i++) {
        const at = t + i / sr,
          off = clamp((a.offset + (at - a.start) * a.rate - b.timestamp) * rate, 0, x.length - 1)
        const k = Math.floor(off),
          f = off - k,
          k2 = Math.min(x.length - 1, k + 1)
        const localTime = a.offset + (at - a.start) * a.rate
        const g =
          a.gain *
          (s.normal ? gainAt(a.rec, localTime) : 1) *
          (a.fade ? clamp(Math.min(a.noFadeIn ? 1 : at - a.start, a.noFadeOut ? 1 : a.end - at) * 5) : 1)
        const left = g * (x[k] * (1 - f) + x[k2] * f),
          right = g * (y[k] * (1 - f) + y[k2] * f)
        if (a.voice && s.duck) voice[i] = Math.min(voice[i], duckAt(a.rec, localTime))
        const drop = a.voice ? 1 : voice[i]
        l[i] += left * drop
        r[i] += right * drop
      }
    }
  }
  mixCues(items.foley, l, r, t)
  for (let i = 0; i < n; i++) {
    l[i] = clamp(l[i], -1, 1)
    r[i] = clamp(r[i], -1, 1)
  }
  return buf
}
export async function exportFilm(p, media, onProgress, abort) {
  const s = p.settings,
    only = s.codec === 'audio',
    fps = s.fps,
    total = duration(p),
    stems = tracks(p, media)
  const config = prefs(),
    cache = !only && config.cacheEnabled && s.codec === 'avc'
  if (only) stems.foley = await cues(p, s.motionVoice ? await getPlan(p, fps) : null)
  if (only && !stems.length && !stems.foley.length) throw Error('当前没有可导出的声音')
  if (!(await call('beginOutput', only ? 'm4a' : 'mp4'))) return
  let mux
  try {
    const target = new StreamTarget(
      new WritableStream({ write: ({ position, data }) => call('write', position, data) }),
      { chunked: true, chunkSize: 2 ** 20 },
    )
    mux = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
    let reused,
      bitrate,
      video,
      audio,
      plan,
      canvas = document.createElement('canvas')
    const render = makeRenderer()
    if (!only) {
      plan = await getPlan(p, fps)
      stems.foley = await cues(p, plan)
      ;[canvas.width, canvas.height] = dimensions(p, s.resolution)
      bitrate = Math.round(
        clamp(canvas.width * canvas.height * fps * [0.065, 0.14, 0.27][s.quality], 1200000, 120000000),
      )
      video = cache
        ? new EncodedVideoPacketSource(s.codec)
        : new CanvasSource(canvas, { codec: s.codec, bitrate, keyFrameInterval: 2 })
      mux.addVideoTrack(video, { frameRate: fps })
    }
    if (stems.length || stems.foley?.length) {
      audio = new AudioBufferSource({ codec: 'aac', bitrate: 192000 })
      mux.addAudioTrack(audio)
    }
    await mux.start()
    const n = plan?.count ?? Math.ceil(total * fps)
    let nextAudio = 0
    async function feed(t) {
      if (audio && t >= nextAudio - 1e-6 && total - nextAudio > 1 / sr) {
        const d = Math.min(1, total - nextAudio)
        await audio.add(await mix(stems, s, nextAudio, d))
        nextAudio += d
      }
    }
    if (only) {
      while (nextAudio < total - 1 / sr) {
        if (abort()) throw Error('已取消导出')
        await feed(nextAudio)
        onProgress(nextAudio / total)
      }
    } else {
      const keyFor = cache ? await prepareKeys(p, media, plan, canvas, 'export') : null
      let hits = 0
      for (const seg of slices(p, fps, n, cache ? 2 : Infinity)) {
        if (abort()) throw Error('已取消导出')
        const draw = (consume) => drawSegment({ p, media, canvas, plan, render, seg, abort, consume })
        if (!cache) {
          await draw(async (j) => {
            await feed(j / fps)
            await video.add(j / fps, 1 / fps)
            if (j % 5 === 0) onProgress(j / n)
          })
          continue
        }
        const key = await keyFor(seg)
        let data = await call('cacheGet', key).catch(() => null)
        if (data) hits += seg.hi - seg.lo
        else {
          data = await encodeSlice(canvas, s.codec, bitrate, fps, seg, (consume) =>
            draw(async (j) => {
              await consume(j)
              if (j % 5 === 0) onProgress(j / n, hits / n)
            }),
          )
          await call('cachePut', key, data, +config.cacheGB).catch(() => false)
        }
        await remuxSlice(data, seg, fps, video, feed, abort)
        onProgress(seg.hi / n, hits / n)
      }
      if (cache) reused = hits / n
    }
    video?.close()
    audio?.close()
    await mux.finalize()
    onProgress(1, reused)
    return await call('finishOutput', true)
  } catch (e) {
    if (mux) await mux.cancel().catch(() => {})
    await call('finishOutput', false)
    throw e
  }
}

async function drawSegment({ p, media, canvas, plan, render, seg, abort, consume }) {
  const { lo, hi, c, start, end } = seg,
    rec = media.get(c.asset),
    s = p.settings,
    fps = plan.fps
  const stamps = function* (duration, offset = 0) {
    for (let j = lo; j < hi; j++)
      yield clamp(
        c.start + offset + (c.freeze ? 0 : (j / fps - start) * c.rate),
        0,
        Math.max(0, duration - 0.001),
      )
  }
  const cams = new Map()
  const camera = p.assets.find((a) => a.name === c.asset).camera
  const aux = p.overlays.filter((o) => o.type === '画中画' && o.end > start && o.start < end)
  const frameMedia = new Map(media)
  if (camera) {
    const cm = media.get(camera)
    const asset = p.assets.find((a) => a.name === c.asset)
    function* cameraStamps() {
      for (const src of stamps(rec.duration))
        yield clamp(cameraTime(asset, src, s.camOffset || 0), 0, cm.duration - 0.001)
    }
    cams.set(camera, cm.sink.canvasesAtTimestamps(cameraStamps()))
  }
  const wall = media.get(s.background)
  if (wall?.tag === 'video') {
    const values = function* () {
      for (let j = lo; j < hi; j++) yield (j / fps) % wall.duration
    }
    cams.set('@wallpaper', new CanvasSink(wall.track, { poolSize: 2 }).canvasesAtTimestamps(values()))
  }
  for (const o of aux) {
    const cm = media.get(o.asset)
    const stamps = function* () {
      for (let j = lo; j < hi; j++) yield clamp(mediaTime(o, j / fps), 0, Math.max(0, cm.duration - 0.001))
    }
    const sink = new CanvasSink(cm.track, { poolSize: 2, alpha: true })
    cams.set(o.id, sink.canvasesAtTimestamps(stamps()))
  }
  let j = lo
  try {
    for await (const f of rec.sink.canvasesAtTimestamps(stamps(rec.duration))) {
      if (abort()) throw Error('已取消导出')
      const t = j / fps
      for (const [key, it] of cams) {
        const frame = (await it.next()).value
        if (frame) frameMedia.set(key, { el: frame.canvas })
      }
      const frame = f || (await rec.sink.getCanvas(Math.min(rec.duration - 0.001, 0.1)))
      if (!frame) throw Error('无法解码主轨第 ' + j + ' 帧')
      render(canvas, p, t, frameMedia, plan, frame.canvas)
      await consume(j)
      j++
    }
  } finally {
    for (const it of cams.values()) await it.return()
  }
  if (j !== hi) throw Error('视频帧数不完整')
}
export async function prepareRanges(ctx, ranges, abort, ready) {
  const p = structuredClone(ctx.p),
    media = ctx.media,
    config = prefs(),
    fps = 30
  const plan = await getPlan(p, fps),
    canvas = document.createElement('canvas'),
    render = makeRenderer()
  ;[canvas.width, canvas.height] = dimensions(p, '960')
  const keyFor = await prepareKeys(p, media, plan, canvas, 'preview')
  for (const seg of slices(p, fps, plan.count)) {
    if (abort()) return
    if (!ranges.some((r) => r.end > seg.lo / fps && r.start < seg.hi / fps)) continue
    const key = await keyFor(seg)
    if (!(await call('cacheGet', key))) {
      const data = await encodeSlice(canvas, 'avc', 2900000, fps, seg, (consume) =>
        drawSegment({
          p,
          media,
          canvas,
          plan,
          render,
          seg,
          abort,
          consume: async (j) => {
            await consume(j)
            if (j % 3 === 0) await new Promise((r) => setTimeout(r, ctx.playing ? 35 : 1))
          },
        }),
      )
      if (abort()) return
      if (!(await call('cachePut', key, data, +config.cacheGB))) throw Error('磁盘可用空间不足，已停止预渲染')
    }
    ready({ key, start: seg.lo / fps, end: seg.hi / fps })
  }
}
