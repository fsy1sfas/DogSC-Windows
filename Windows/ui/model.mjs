export const uid = () => crypto.randomUUID()
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const time = (t) => {
  let n = Math.round(Math.max(0, t) * 100)
  return [Math.floor(n / 6000), Math.floor(n / 100) % 60, n % 100]
    .map((x) => ('0' + x).slice(-2))
    .join(':')
    .replace(/:(\d\d)$/, '.$1')
}
export function project() {
  return {
    title: '未命名录屏',
    assets: [],
    clips: [],
    overlays: [],
    markers: [],
    notes: [],
    captions: [],
    settings: {
      aspect: '适应',
      customW: 5,
      customH: 4,
      border: 0,
      borderColor: '#ffffff',
      gridSize: 42,
      gridOpacity: 15,
      pattern: '无',
      introTime: 0.85,
      introDelay: 0,
      introOrder: '屏幕优先',
      padding: 6,
      radius: 18,
      shadow: 35,
      preset: 1,
      chrome: '无',
      frameScale: 1,
      frameTitle: '',
      browserAddress: '',
      opening: '无',
      color: '#263647',
      cursor: '平滑',
      cursorType: '箭头',
      click: '涟漪扩散',
      clickColor: '#ff8455',
      cursorSize: 1.3,
      hideIdle: true,
      auto: true,
      scale: 1.6,
      transition: 0.7,
      system: 1,
      mic: 1,
      mirror: false,
      soften: 0,
      camStroke: 0,
      camColor: '#ffffff',
      camOffset: 0,
      cameraSize: 22,
      cameraX: 85,
      cameraY: 77,
      shape: '圆形',
      beauty: 0,
      gain: 1,
      duck: false,
      normal: false,
      font: 'PuHui',
      capSize: 4,
      captionBold: true,
      showSecondary: true,
      captionAnimation: '无',
      capColor: '#ffffff',
      capHeight: 88,
      capBG: 81,
      cropX: 0,
      cropY: 0,
      cropW: 100,
      cropH: 100,
      fps: 30,
      quality: 1,
      codec: 'avc',
      resolution: '1080p',
      tiltX: 0,
      tiltY: 0,
      tiltZ: 0,
      perspective: 1,
      showCuts: true,
      snap: true,
      showWave: true,
      showThumb: true,
    },
  }
}
export function newClip(asset) {
  return {
    id: uid(),
    asset: asset.name,
    start: asset.inPoint || 0,
    length: (asset.outPoint ?? asset.duration) - (asset.inPoint || 0),
    rate: 1,
    volume: 1,
  }
}
export const seconds = (c) => c.freeze ?? c.length / c.rate
export function layout(p) {
  let end = 0
  return p.clips.map((c, i) => {
    const start = end
    end += seconds(c)
    return { c, i, start, end }
  })
}
export const duration = (p) => p.clips.reduce((t, c) => t + seconds(c), 0)
export function position(p, t) {
  const a = layout(p),
    seg = a.find((s) => s.end > t) || a.at(-1)
  if (!seg) return null
  const { c, start } = seg
  return {
    ...seg,
    source: c.start + (c.freeze ? 0 : clamp((t - start) * c.rate, 0, Math.max(0, c.length - 0.00001))),
  }
}
export function split(p, t) {
  const { c, i, start, end } = position(p, t)
  if (t - start < 0.04 || end - t < 0.04) return
  let next = { ...structuredClone(c), id: uid() }
  if (c.freeze) {
    c.freeze = t - start
    next.freeze = end - t
  } else {
    c.length = (t - start) * c.rate
    next.start += c.length
    next.length = (end - t) * c.rate
  }
  p.clips.splice(i + 1, 0, next)
  return next
}
export const timedMedia = (o) => o.type === '声音' || o.type === '画中画'
export const mediaTime = (o, t) => (o.offset || 0) + (t - o.start) * (o.rate ?? 1)
export const redaction = (o) => o.type === '柔化' || o.type === '马赛克'
// Each piece keeps its original source clock. Resizing an interval without
// splitting it would replay previously deleted audio and picture-in-picture.
function rippleMedia(o, start, end, to) {
  const size = end - start,
    delta = to - size,
    parts = []
  function keep(a, b, x, rate = 1) {
    if (b - a < 1e-8) return
    parts.push({
      ...o,
      id: parts.length ? uid() : o.id,
      start: x,
      end: x + (b - a) / rate,
      offset: mediaTime(o, a),
      rate: (o.rate ?? 1) * rate,
      noFadeIn: o.noFadeIn || a > o.start + 1e-8,
      noFadeOut: o.noFadeOut || b < o.end - 1e-8,
    })
  }
  keep(o.start, Math.min(o.end, start), o.start)
  if (size > 0 && to > 0) {
    const a = Math.max(start, o.start)
    keep(a, Math.min(end, o.end), start + ((a - start) * to) / size, size / to)
  }
  const c = Math.max(end, o.start)
  keep(c, o.end, c + delta)
  return parts
}
export function ripple(p, start, end, to) {
  const delta = to - (end - start)
  const warp = (t) => (t < start ? t : t >= end ? t + delta : start + ((t - start) * to) / (end - start))
  for (const k of ['overlays', 'captions']) {
    p[k] = p[k].flatMap((o) => {
      if (timedMedia(o)) return rippleMedia(o, start, end, to)
      const a = start === end && o.start === start && redaction(o) ? start : warp(o.start)
      const b = start === end && o.end === start ? start : warp(o.end)
      const ticks = o.ticks
        ?.map((v) => o.start + v)
        .filter((x) => to || x < start || x >= end)
        .map((x) => warp(x) - a)
      return b - a > 1e-8 ? [{ ...o, start: a, end: b, ...(ticks ? { ticks } : {}) }] : []
    })
  }
  if (p.exclusions)
    p.exclusions = p.exclusions
      .map((o) => ({ ...o, start: warp(o.start), end: warp(o.end) }))
      .filter((o) => o.end > o.start)
  if (p.notes)
    p.notes = p.notes.flatMap((n) => {
      if (!to && n.start >= start && n.start < end && n.end <= end) return []
      return [
        {
          ...n,
          start: warp(n.start),
          end: start === end && n.end === start && n.start < n.end ? n.end : warp(n.end),
        },
      ]
    })
  p.markers = p.markers.filter((t) => to || t < start || t >= end).map(warp)
}
// Inspector endpoints are in source seconds. A cut removes time at one edge.
// Speed changes stretch the entire interval and must remain a separate operation.
export function trim(p, id, edge, value) {
  const seg = layout(p).find((seg) => seg.c.id === id)
  if (!seg || seg.c.freeze || !['in', 'out'].includes(edge) || !Number.isFinite(value)) return false
  const { c, start, end } = seg,
    asset = p.assets.find((a) => a.name === c.asset)
  const oldIn = c.start,
    oldOut = c.start + c.length,
    min = Math.min(0.02, c.length)
  const nextIn = edge === 'in' ? clamp(value, 0, oldOut - min) : oldIn
  const nextOut = edge === 'out' ? clamp(value, oldIn + min, asset.duration) : oldOut
  const change = (edge === 'in' ? oldIn - nextIn : nextOut - oldOut) / c.rate
  if (Math.abs(change) < 1e-8) return false
  c.start = nextIn
  c.length = nextOut - nextIn
  if (change < 0) {
    if (edge === 'in') ripple(p, start, start - change, 0)
    else ripple(p, end + change, end, 0)
  } else {
    const at = edge === 'in' ? start : end
    // Half-open intervals ending exactly at the insertion stay on the left.
    for (const k of ['captions', 'overlays'])
      p[k] = p[k].flatMap((o) => {
        if (timedMedia(o)) return rippleMedia(o, at, at, change)
        return [
          {
            ...o,
            start: o.start >= at ? o.start + change : o.start,
            end: o.end > at ? o.end + change : o.end,
          },
        ]
      })
    if (p.notes)
      for (const n of p.notes) {
        if (n.end > at || n.start >= at) n.end += change
        if (n.start >= at) n.start += change
      }
    p.markers = p.markers.map((t) => (t >= at ? t + change : t))
  }
  return true
}
export function remove(p, id) {
  const seg = layout(p).find((x) => x.c.id === id)
  if (seg) {
    if (p.clips.length === 1) throw Error('至少保留一个主轨片段')
    ripple(p, seg.start, seg.end, 0)
    p.clips.splice(seg.i, 1)
  } else {
    for (const o of p.overlays) {
      if (o.link === id) delete o.link
      if (o.parent === id) delete o.parent
    }
    for (const key of ['overlays', 'captions']) p[key] = p[key].filter((x) => x.id !== id)
  }
}
export function speed(p, id, rate) {
  const seg = layout(p).find((x) => x.c.id === id)
  if (!seg || seg.c.freeze) return
  seg.c.rate = clamp(rate, 1, 100)
  ripple(p, seg.start, seg.end, seconds(seg.c))
}
export function freeze(p, t, hold = 1) {
  const { c, i, source, end } = position(p, t)
  const splitOff = split(p, t)
  const index = splitOff ? i + 1 : end - t < 0.04 ? i + 1 : i
  const still = { ...structuredClone(c), id: uid(), start: source, length: 0, freeze: hold }
  ripple(
    p,
    splitOff ? t : index === i + 1 ? end : layout(p)[i].start,
    splitOff ? t : index === i + 1 ? end : layout(p)[i].start,
    hold,
  )
  p.clips.splice(index, 0, still)
  return still
}
export function insertClip(p, asset, at) {
  const stamp = clamp(at, 0, duration(p)),
    seg = position(p, stamp)
  const c = newClip(asset),
    right = split(p, stamp)
  const index = right ? seg.i + 1 : stamp - seg.start < 0.04 ? seg.i : seg.i + 1
  const anchor = right ? stamp : index === seg.i ? seg.start : seg.end
  // A clip inserted before another must not inherit its masks or audio.
  for (const key of ['captions', 'overlays']) {
    p[key] = p[key].flatMap((o) => {
      if (o.start >= anchor) return [{ ...o, start: o.start + c.length, end: o.end + c.length }]
      if (o.end <= anchor) return [o]
      if (timedMedia(o)) return rippleMedia(o, anchor, anchor, c.length)
      return [
        { ...o, end: anchor },
        { ...o, id: uid(), start: anchor + c.length, end: o.end + c.length },
      ]
    })
  }
  if (p.notes)
    for (const n of p.notes) {
      if (n.end > anchor || n.start >= anchor) n.end += c.length
      if (n.start >= anchor) n.start += c.length
    }
  p.markers = p.markers.map((t) => (t >= anchor ? t + c.length : t))
  p.clips.splice(index, 0, c)
  return c
}
export function magneticTime(value, boundaries, pixelsPerSecond, enabled) {
  if (!enabled) return value
  let nearest = value,
    distance = 6
  for (const t of boundaries) {
    const diff = Math.abs(t - value) * pixelsPerSecond
    if (diff < distance) {
      distance = diff
      nearest = t
    }
  }
  return nearest
}
export function moveClips(p, ids, toIndex) {
  const selected = new Set(ids),
    before = layout(p),
    remaining = p.clips.filter((c) => !selected.has(c.id))
  remaining.splice(clamp(toIndex, 0, remaining.length), 0, ...p.clips.filter((c) => selected.has(c.id)))
  const after = layout({ clips: remaining }),
    starts = new Map(after.map((o) => [o.c.id, o.start]))
  const translate = (t, seg) => t + starts.get(seg.c.id) - seg.start
  p.markers = p.markers.map((t) => translate(t, position(p, t))).sort((a, b) => a - b)
  for (const k of ['overlays', 'captions', 'exclusions', 'notes']) {
    if (!p[k]) continue
    p[k] = p[k].flatMap((o) => {
      if (k === 'notes' && o.start === o.end) {
        const t = translate(o.start, position(p, o.start))
        return [{ ...o, start: t, end: t }]
      }
      const parts = []
      for (const seg of before) {
        const a = Math.max(o.start, seg.start),
          b = Math.min(o.end, seg.end)
        if (b - a < 1e-8) continue
        const shifted = { ...o, start: translate(a, seg), end: translate(b, seg) }
        if (o.id && parts.length) shifted.id = uid()
        if (timedMedia(o)) {
          shifted.offset = mediaTime(o, a)
          if (a > o.start) shifted.noFadeIn = true
          if (b < o.end) shifted.noFadeOut = true
        }
        parts.push(shifted)
      }
      return parts
    })
  }
  p.clips = remaining
}
export function projectedEvents(p) {
  const all = []
  for (const { start, c } of layout(p)) {
    const track = p.assets.find((a) => a.name === c.asset)?.events || []
    const before = all.length
    let seed = null
    for (const ev of track) {
      if (ev[3] === 4) continue
      if (ev[0] < c.start) {
        seed = ev
        continue
      }
      if (ev[0] >= c.start + c.length) break
      if (seed) {
        all.push([start, seed[1], seed[2], seed[3] === 3 ? 3 : 0])
        seed = null
      }
      all.push([start + (ev[0] - c.start) / c.rate, ...ev.slice(1)])
    }
    if (seed) all.push([start, seed[1], seed[2], seed[3] === 3 ? 3 : 0])
    if (before === all.length || all[before][0] > start + 1e-7) all.splice(before, 0, [start, 0, 0, 3])
  }
  return all
}
// Chromium exposes seconds at microsecond precision. A 30 fps, 89-frame
// file can report 2.966667 s and otherwise gain a spurious 90th frame.
export function canonicalTime(t, fps) {
  const exact = Math.round(t * fps) / fps
  return exact > 0 && Math.abs(t - exact) <= 0.0000011 ? exact : t
}
export function planInput(p, fps = 60) {
  const s = p.settings
  const events = projectedEvents(p)
  for (const z of p.exclusions || []) {
    for (const ev of events)
      if (ev[0] >= z.start - 1e-5 && ev[0] <= z.end + 1e-5 && (ev[3] === 1 || ev[3] === 2)) ev[3] = 0
  }
  return {
    duration: canonicalTime(duration(p), fps),
    recordingCuts: layout(p)
      .filter(({ c, i }) => i > 0 && p.clips[i - 1].asset !== c.asset)
      .map((x) => x.start),
    events,
    fps,
    scale: s.scale,
    transition: s.transition,
    hideIdle: s.hideIdle,
    auto: s.auto,
    cursor: s.cursor,
    manual: p.overlays
      .filter((o) => o.type === '缩放' && o.target !== '叠加视频')
      .map((o) => ({ start: o.start, end: o.end, x: o.x, y: o.y, scale: o.scale })),
  }
}
export function srt(items) {
  function stamp(t) {
    const n = Math.round(t * 1000)
    return (
      [Math.floor(n / 3600000), Math.floor(n / 60000) % 60, Math.floor(n / 1000) % 60]
        .map((x) => String(x).padStart(2, '0'))
        .join(':') +
      ',' +
      String(n % 1000).padStart(3, '0')
    )
  }
  return items
    .slice()
    .sort((a, b) => a.start - b.start)
    .map((c, i) => [i + 1, stamp(c.start) + ' --> ' + stamp(c.end), c.text, ''].join('\n'))
    .join('\n')
}
export function parseSrt(text, limit) {
  const stamp = (s) => s.split(/[:,.]/).reduce((sum, v, i) => sum + Number(v) * [3600, 60, 1, 0.001][i], 0)
  return text
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .flatMap((s) => {
      const m = s.match(
        /(\d+:\d{1,2}:\d{1,2}[.,]\d{3})\s*-->\s*(\d+:\d{1,2}:\d{1,2}[.,]\d{3})[^\n]*\n([\s\S]+)/,
      )
      if (!m) return []
      const start = stamp(m[1]),
        end = Math.min(limit, stamp(m[2]))
      return end > start ? [{ id: uid(), type: '字幕', start, end, text: m[3].trim() }] : []
    })
}
export function dimensions(p, res) {
  const a = p.assets.find((a) => a.name === p.clips[0].asset),
    s = p.settings
  const [x, y] = s.aspect.split(':').map(Number)
  const ratio =
    s.aspect === '自定义'
      ? clamp((s.customW || 5) / (s.customH || 4), 0.1, 10)
      : x && y
        ? x / y
        : (a.w * clamp(s.cropW, 1, 100 - s.cropX)) / (a.h * clamp(s.cropH, 1, 100 - s.cropY))
  const major =
    { 960: 960, '720p': 1280, '1080p': 1920, '1440p': 2560, '4K': 3840, 预览: 1280 }[res] ||
    Math.max(a.w, a.h)
  return [
    Math.max(2, 2 * Math.round((major * Math.min(1, ratio)) / 2)),
    Math.max(2, 2 * Math.round(major / Math.max(1, ratio) / 2)),
  ]
}
