import { layout, position, uid, redaction, speed } from './model.mjs'

// Convert a supported Windows timeline to the corresponding RecorderCore data
// contract. Never drop tracks that have no lossless counterpart in this adapter.
export function asRequest(p, op) {
  if (
    p.notes?.length ||
    p.exclusions?.length ||
    p.clips.some((c) => c.freeze) ||
    p.overlays.some((o) => !['柔化', '聚光', '缩放'].includes(o.type))
  )
    return null
  const sources = new Map(),
    durations = {}
  for (const a of p.assets.filter((a) => a.kind === 'video')) {
    const id = sources.size ? uid() : '00000000-0000-0000-0000-000000000001'
    sources.set(a.name, id)
    durations[id] = a.duration
  }
  if (p.clips.some((c) => !sources.has(c.asset))) return null
  const segment = (c) => ({
    id: c.id,
    sourceID: sources.get(c.asset),
    sourceStart: c.start,
    sourceDuration: c.length,
    playbackRate: c.rate,
  })
  const timing = (o) => ({ startTime: o.start, duration: o.end - o.start })
  const timeline = {
    sourceSequence: { kind: 'edited', segments: p.clips.map(segment) },
    subtitleCues: p.captions.map((o) => ({ id: o.id, timing: timing(o), text: o.text })),
    mosaicClips: p.overlays
      .filter((o) => o.type !== '缩放')
      .map((o) => ({
        id: o.id,
        timing: timing(o),
        sourceRect: { x: o.x - o.w / 2, y: o.y - o.h / 2, width: o.w, height: o.h },
        cornerRadius: 0,
        intensity: 0.6,
        spotlightDimming: 0.5,
        style: o.type === '聚光' ? 'spotlight' : 'blur',
        transitionStyle: 'none',
        transitionInDuration: 0,
        transitionOutDuration: 0,
      })),
    zoomClips: p.overlays
      .filter((o) => o.type === '缩放')
      .map((o) => ({
        id: o.id,
        startTime: o.start,
        endTime: o.end,
        scale: o.scale,
        focus: { x: o.x, y: o.y },
        origin: 'manual',
        easing: '弹簧',
        enterDuration: Math.min(o.end - o.start, p.settings.transition),
        exitDuration: p.settings.transition,
      })),
  }
  const operations = op.map((x) => (x.kind === 'insert' ? { ...x, segments: x.segments.map(segment) } : x))
  return { timeline, durations, operations }
}
export function fromReply(p, result, ops) {
  const norm = (s) => s.toLowerCase()
  const originals = new Map(p.clips.map((c) => [norm(c.id), c]))
  for (const o of ops) {
    if (o.kind === 'split') originals.set(norm(o.id), position(p, o.value).c)
    if (o.kind === 'insert') for (const c of o.segments) originals.set(norm(c.id), c)
  }
  const clips = result.sourceSequence.segments.map((s) => {
    const c = originals.get(norm(s.id))
    if (!c) throw Error('原版返回了未知片段，未修改工程')
    return {
      ...structuredClone(c),
      id: norm(s.id),
      start: s.sourceStart,
      length: s.sourceDuration,
      rate: s.playbackRate,
    }
  })
  const old = new Map([...p.captions, ...p.overlays].map((o) => [norm(o.id), o]))
  function timed(o) {
    const prev = old.get(norm(o.id))
    if (!prev) throw Error('出现了尚未映射的轨道对象，未修改工程')
    const start = o.timing?.startTime ?? o.startTime
    return { ...prev, start, end: o.timing ? start + o.timing.duration : o.endTime }
  }
  const mapped = new Map([...result.mosaicClips, ...result.zoomClips].map((o) => [norm(o.id), timed(o)]))
  let overlays = p.overlays.flatMap((o) => mapped.get(norm(o.id)) || [])
  if (ops.length === 1 && ops[0].kind === 'speed' && p.overlays.some(redaction)) {
    // DogSC preserves authored effect durations. A privacy mask must instead
    // follow both ends of the protected source interval when playback speeds up.
    const temp = {
      clips: p.clips.map((c) => ({ ...c })),
      overlays: p.overlays.filter(redaction),
      markers: [],
      captions: [],
    }
    speed(temp, ops[0].id, ops[0].value)
    overlays = overlays.filter((o) => !redaction(o)).concat(temp.overlays)
  }
  const captions = result.subtitleCues.map(timed)
  // Recording markers are not part of ProjectTimeline. Preserve the source
  // clock and occurrence so a repeated source does not duplicate a marker.
  const out = layout({ clips }),
    markers = []
  for (const t of p.markers) {
    const orig = position(p, t),
      span = [orig.c.id]
    for (const op of ops) {
      if (op.kind === 'split' && t >= op.value && position(p, op.value).c.id === orig.c.id) span.push(op.id)
      if (op.kind === 'merge' && op.other === orig.c.id) span.push(op.id)
    }
    const owner = out.find(
      ({ c }) =>
        span.includes(c.id) && orig.source >= c.start - 1e-7 && orig.source < c.start + c.length - 1e-7,
    )
    if (owner) markers.push(owner.start + (orig.source - owner.c.start) / owner.c.rate)
  }
  return { clips, captions, overlays, markers: markers.sort((a, b) => a - b) }
}
export async function nativeEdit(ctx, operations, fallback, selection) {
  const input = asRequest(ctx.p, operations)
  if (!input) {
    if (!fallback) throw Error('该操作尚不支持此轨道组合')
    ctx.edit(fallback)
    return
  }
  ctx.stop()
  const snapshot = JSON.stringify(ctx.p)
  const reply = await ctx.call('timeline', input)
  if (JSON.stringify(ctx.p) !== snapshot) throw Error('时间线已发生变化，请重新操作')
  const patch = fromReply(ctx.p, reply, operations)
  ctx.edit(() => {
    Object.assign(ctx.p, patch)
    ctx.selectQuiet(selection ?? null)
  })
}
