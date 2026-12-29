import { duration, layout, insertClip, uid, clamp } from './model.mjs'

// The clipboard owns copies, never live references to the project. A group
// operation is committed once, or not at all if a target would be lost.
export function copyGroup(p, ids) {
  const clips = layout(p).filter(({ c }) => ids.has(c.id))
  const effects = [...p.overlays, ...p.captions].filter((o) => ids.has(o.id))
  if (!clips.length && !effects.length) throw Error('请先选择片段')
  if (clips.length && effects.length && clips.some((c, i) => i && clips[i - 1].i + 1 !== c.i))
    throw Error('带叠加效果的复制需要连续主轨')
  const first = Math.min(...clips.map((s) => s.start), ...effects.map((o) => o.start))
  const after = Math.max(...clips.map((s) => s.end), ...effects.map((o) => o.end))
  return structuredClone({ clips: clips.map((c) => c.c), effects, first, after })
}
export function pasteGroup(p, group, at) {
  const project = structuredClone(p)
  const source = structuredClone(group)
  const copies = []
  let position = clamp(at, 0, duration(project)),
    origin = position
  for (const item of [...source.clips, ...source.effects]) {
    if (item.asset && !project.assets.some((a) => a.name === item.asset)) throw Error('剪贴板含有工程外素材')
  }
  for (const clip of source.clips) {
    const length = clip.freeze ?? clip.length / clip.rate
    const c = insertClip(project, { name: clip.asset, duration: length }, position)
    Object.assign(c, clip, { id: c.id })
    const span = layout(project).find((s) => s.c === c)
    if (!copies.length) origin = span.start
    position = span.end
    copies.push(c.id)
  }
  const mapping = new Map(source.effects.map((o) => [o.id, uid()]))
  for (const o of source.effects) {
    const start = origin + o.start - group.first,
      end = origin + o.end - group.first
    if (end > duration(project) + 0.00001 || end <= start)
      throw Error('片尾空间不足，未粘贴。请将播放头移到更早的位置。')
    o.id = mapping.get(o.id)
    for (const key of ['link', 'parent']) {
      if (mapping.has(o[key])) o[key] = mapping.get(o[key])
      else delete o[key]
    }
    o.start = start
    o.end = Math.min(end, duration(project))
    ;(o.type === '字幕' ? project.captions : project.overlays).push(o)
    copies.push(o.id)
  }
  return { project, copies }
}
export function pasteSelected(ctx, group, at) {
  const { project, copies } = pasteGroup(ctx.p, group, at)
  ctx.edit(() => {
    Object.assign(ctx.p, project)
    ctx.multi.clear()
    for (const id of copies) ctx.multi.add(id)
    ctx.selectQuiet(copies.at(-1))
  })
}
