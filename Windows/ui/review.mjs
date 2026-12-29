import { duration, clamp, position, time } from './model.mjs'
export function audioSignature(p) {
  const { mic, system, normal, duck, gain } = p.settings
  return JSON.stringify([
    p.clips.map(({ asset, start, length, rate, volume, freeze }) => [
      asset,
      start,
      length,
      rate,
      volume,
      freeze,
    ]),
    p.assets
      .filter((a) => p.clips.some((c) => c.asset === a.name))
      .map(({ name, mic, system }) => [name, mic, system]),
    p.overlays
      .filter((o) => ['声音', '画中画'].includes(o.type) && o.volume)
      .map(({ asset, start, end, volume, offset, rate, fade, role, noFadeIn, noFadeOut }) => [
        asset,
        start,
        end,
        volume,
        offset,
        rate,
        fade,
        role,
        noFadeIn,
        noFadeOut,
      ]),
    mic,
    system,
    normal,
    duck,
    gain,
  ])
}
export function previewCuts(p, a, args) {
  if (!a || a.id !== args.analysisId || a.signature !== audioSignature(p))
    throw Error('声音发生变化，请重新分析')
  const total = duration(p),
    words = a.words,
    intervals = [],
    blockedCuts = []
  const add = (start, end) => {
    if (!(
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      end <= total + 0.0001 &&
      end > start
    ))
      throw Error('剪切时间无效')
    intervals.push({ start, end: Math.min(end, total) })
  }
  for (const r of args.ranges || []) add(r.start, r.end)
  for (const r of args.wordRanges || []) {
    if (!words[r.from] || !words[r.to] || r.from > r.to) throw Error('词序号错误')
    add(r.start ?? words[r.from].start, r.end ?? words[r.to].end)
  }
  function trim(g, keep = 2 / p.settings.fps) {
    if (!g || !Number.isFinite(keep) || keep < 0) throw Error('停顿参数无效')
    if (g.end - g.start > keep + 0.001) add(g.start + keep / 2, g.end - keep / 2)
  }
  for (const key of ['pauses', 'pauseGroups'])
    for (const row of args[key] || [])
      trim(
        a[key]?.find((o) => o.id === row.id),
        row.keep,
      )
  for (const r of args.tightenPausesIn || [])
    for (const gap of a.pauses) if (gap.start >= r.start && gap.end <= r.end) trim(gap)
  const cuts = []
  for (const r of intervals.sort((x, y) => x.start - y.start)) {
    const prev = cuts.at(-1)
    if (prev && prev.end >= r.start) prev.end = Math.max(prev.end, r.end)
    else cuts.push({ ...r })
  }
  const remainingWords = [],
    fragmentJoins = [],
    looseJoins = [],
    remainingFillers = [],
    remainingTakes = [],
    pauses = []
  let removed = 0,
    j = 0
  for (const [id, w] of words.entries()) {
    while (j < cuts.length && cuts[j].end <= w.start) {
      removed += cuts[j].end - cuts[j].start
      j++
    }
    const r = cuts[j]
    if (r && r.start < w.end && r.end > w.start) {
      if (r.start > w.start + 0.01 || r.end < w.end - 0.01) blockedCuts.push({ ...r, word: id, text: w.text })
      continue
    }
    const row = { ...w, id, start: w.start - removed, end: w.end - removed }
    const prev = remainingWords.at(-1)
    if (prev) {
      const gap = row.start - prev.end
      if (gap > 0.35) pauses.push({ start: prev.end, end: row.start, duration: gap })
      if (prev.id + 1 !== row.id) {
        if (gap < 0.02) fragmentJoins.push([prev.id, id])
        if (gap > 0.42) looseJoins.push([prev.id, id])
      }
      if (prev.text === row.text && row.text.length > 1) remainingTakes.push([prev.id, id])
    }
    if (/^(嗯+|呃+|那个|然后|um|uh)$/i.test(row.text)) remainingFillers.push(row)
    remainingWords.push(row)
  }
  const estimatedDuration = total - cuts.reduce((n, r) => n + r.end - r.start, 0)
  if (estimatedDuration < 0.08) blockedCuts.push({ reason: '至少保留一段主轨' })
  return {
    ranges: cuts,
    estimatedDuration,
    remainingWords,
    blockedCuts,
    fragmentJoins,
    looseJoins,
    remainingFillers,
    remainingTakes,
    longestRemainingPauses: pauses.sort((x, y) => y.duration - x.duration).slice(0, 8),
  }
}
export function progress(ctx, at, label) {
  const { $, p } = ctx,
    box = $('lanes')
  if (!box) return
  let head = $('assistantHead')
  if (!head) {
    head = document.createElement('div')
    head.id = 'assistantHead'
    box.append(head)
  }
  head.style.left = 94 + clamp(at / duration(p)) * (box.clientWidth - 112) + 'px'
  const status = $('assistantProgress')
  if (status) status.textContent = label + ' · ' + time(at)
  clearTimeout(ctx.progressTimeout)
  ctx.progressTimeout = setTimeout(() => {
    head.remove()
    if (status) status.textContent = ''
  }, 3000)
}
export async function contactSheet(ctx, args) {
  const { times } = args
  if (
    !Array.isArray(times) ||
    times.length < 2 ||
    times.length > 9 ||
    times.some((t) => !Number.isFinite(t) || t < 0 || t > duration(ctx.p))
  )
    throw Error('提供 2 到 9 个有效时间')
  const revision = ctx.revision
  if (!(await ctx.call('sourceConsent'))) throw Error('已取消原始画面共享')
  const canvas = document.createElement('canvas'),
    cols = times.length > 4 ? 3 : 2
  canvas.width = cols * 416
  canvas.height = 268 * Math.ceil(times.length / cols)
  const g = canvas.getContext('2d')
  g.fillStyle = '#141519'
  g.fillRect(0, 0, canvas.width, canvas.height)
  for (const [i, t] of times.entries()) {
    if (ctx.revision !== revision) throw Error('工程已修改，已停止共享')
    progress(ctx, t, '检查画面 ' + (i + 1) + ' / ' + times.length)
    const { c, source } = position(ctx.p, t),
      rec = ctx.media.get(c.asset)
    const frame = await rec.sink.getCanvas(Math.max(0, Math.min(source, rec.duration - 0.001)))
    const x = (i % cols) * 416,
      y = Math.floor(i / cols) * 268
    if (frame) {
      const f = frame.canvas,
        k = Math.min(408 / f.width, 230 / f.height)
      g.drawImage(f, x + (416 - k * f.width) / 2, y + (232 - k * f.height) / 2, k * f.width, k * f.height)
    }
    g.fillStyle = 'white'
    g.font = '15px Consolas'
    g.fillText('#' + (i + 1) + '  ' + time(t) + (frame ? '' : '   unavailable'), x + 10, y + 253)
  }
  if (ctx.revision !== revision) throw Error('工程已修改，已停止共享')
  return { preview: canvas.toDataURL('image/jpeg', 0.9).split(',')[1] }
}
