import { uid, clamp, duration, remove, layout, speed, insertClip, projectedEvents } from './model.mjs'
import { marker } from './annotations.mjs'
const check = (condition, message) => {
  if (!condition) throw Error(message)
}
const num = (n, a, b) => {
  check(Number.isFinite(n) && n >= a && n <= b, '数值应在 ' + a + ' 至 ' + b + ' 之间')
  return n
}
const text = (s, max = 4096) => {
  check(typeof s === 'string' && s.length <= max, '文字格式错误')
  return s
}
const list = (s, max = 2000) => {
  check(Array.isArray(s) && s.length <= max, '列表长度超限')
  return s
}
const limits = {
  padding: [0, 30],
  radius: [0, 90],
  shadow: [0, 100],
  border: [0, 24],
  gridSize: [10, 200],
  gridOpacity: [1, 100],
  scale: [1, 4],
  transition: [0, 2],
  cursorSize: [0.5, 4],
  system: [0, 2],
  mic: [0, 2],
  gain: [0, 2],
  capSize: [1, 15],
  capHeight: [0, 100],
  capBG: [0, 100],
  tiltX: [-50, 50],
  tiltY: [-50, 50],
  tiltZ: [-50, 50],
  perspective: [0, 2],
  cameraSize: [0, 80],
  cameraX: [0, 100],
  cameraY: [0, 100],
  preset: [-1, 11],
  opacity: [0, 1],
  x: [0, 1],
  y: [0, 1],
  w: [0.01, 1],
  h: [0.01, 1],
  volume: [0, 2],
  strength: [1, 80],
  size: [1, 20],
  rx: [-60, 60],
  ry: [-60, 60],
  rz: [-180, 180],
}
const choices = {
  codec: ['avc', 'hevc', 'audio'],
  fps: [30, 60],
  quality: [0, 1, 2],
  aspect: ['适应', '16:9', '9:16', '4:3', '3:4', '1:1', '2.39:1', '1:2.39'],
  resolution: ['原始素材', '720p', '1080p', '1440p', '4K'],
  mask: ['矩形', '圆角矩形', '圆形'],
  layer: ['视频在上', '摄像头在上'],
}
function patch(target, data) {
  const keys = Object.keys(data)
  check(keys.length > 0 && keys.length <= 64, '需要有效的修改')
  for (const k of keys) {
    const v = data[k]
    check(Object.hasOwn(target, k), '此对象不支持 ' + k)
    if (Object.hasOwn(limits, k)) num(v, ...limits[k])
    else if (Object.hasOwn(choices, k)) check(choices[k].includes(v), '无效选项 ' + k)
    else if (['color', 'borderColor', 'clickColor', 'capColor'].includes(k))
      check(/^#[0-9a-f]{6}$/i.test(v), '无效色值')
    else if (['auto', 'animated', 'hideIdle', 'duck', 'normal', 'mirror', 'fade', 'snap'].includes(k))
      check(typeof v === 'boolean', '需要开关值')
    else if (k === 'text') text(v)
    else throw Error('不支持的字段 ' + k)
    target[k] = v
  }
}
function interval(p, a) {
  const length = duration(p)
  const start = num(a.start, 0, length),
    end = num(a.end, start + 0.001, length + 0.00001)
  return { start, end: Math.min(end, length) }
}
export function describe(ctx, name, a) {
  const { p } = ctx
  if (name === 'project_summary')
    return {
      title: p.title,
      duration: duration(p),
      time: ctx.t,
      clips: p.clips.length,
      overlays: p.overlays.length,
      captions: p.captions.length,
      revision: ctx.revision,
    }
  if (name === 'timeline_get')
    return {
      main: layout(p),
      overlays: p.overlays,
      markers: p.markers,
      notes: p.notes || [],
      zoom: ctx.plan?.zones,
      revision: ctx.revision,
    }
  if (name === 'timeline_inspect')
    return {
      revision: ctx.revision,
      objects: [...p.clips, ...p.overlays, ...p.captions]
        .filter((o) => !a.ids || a.ids.includes(o.id))
        .map((o) => ({ id: o.id, kind: o.type || 'main', value: o })),
    }
  if (name === 'media_list') {
    if (a.scope && a.scope !== 'project') throw Error('只开放当前工程素材')
    return p.assets
      .filter(
        (x) =>
          !a.kind || x.kind === a.kind || (a.kind === 'audio' && ['music', 'mic', 'system'].includes(x.kind)),
      )
      .map(({ name, label, duration, w, h, kind }) => ({ id: name, path: name, label, duration, w, h, kind }))
  }
  if (name === 'settings_get') return structuredClone(p.settings)
  if (name === 'subtitles_get') return { revision: ctx.revision, cues: p.captions }
  if (name === 'pointer_events')
    return projectedEvents(p)
      .filter((ev) => ev[3] < 3 && ev[0] >= (a.from ?? a.start ?? 0) && ev[0] <= (a.to ?? a.end ?? Infinity))
      .map(([time, x, y, k]) => ({ time, x, y, kind: ['move', 'leftClick', 'rightClick'][k] }))
      .filter((o) => (a.kinds ? a.kinds.includes(o.kind) : o.kind !== 'move'))
      .slice(0, 500)
  if (name === 'app_help')
    return 'Windows 操作：空格播放，S 分割，Q/W 修剪，Ctrl+S 保存，Ctrl+E 导出，Ctrl+/ 快捷键。时间单位秒。读取限当前项目，写入须在编辑器内审阅。'
}
export function applyOp(p, name, a, analysis) {
  const s = p.settings
  if (name === 'marker_add') {
    marker(p, a.start, a.end, a.name)
    return
  }
  if (name === 'settings_set') {
    patch(s, a.patch)
    return
  }
  if (name === 'subtitles_style') {
    if (a.fontScale != null) s.capSize = num(a.fontScale, 0.01, 0.15) * 100
    if (a.bottomMargin != null) s.capHeight = (1 - num(a.bottomMargin, 0, 0.95)) * 100
    if (a.backgroundOpacity != null) s.capBG = num(a.backgroundOpacity, 0, 1) * 100
    if (a.showsSecondary != null) {
      check(typeof a.showsSecondary === 'boolean', '双语选项格式错误')
      s.showSecondary = a.showsSecondary
    }
    return
  }
  if (name === 'subtitles_set' || name === 'subtitles_set_from_words') {
    const ids = new Set()
    p.captions = list(a.cues)
      .map((raw) => {
        let c = raw
        if (name === 'subtitles_set_from_words') {
          check(analysis && a.analysisId === analysis.id, '请先读取当前语音分析')
          const { words } = analysis
          const from = num(raw.from, 0, words.length - 1),
            to = num(raw.to, from, words.length - 1)
          c = {
            start: raw.start ?? words[from].start,
            end: raw.end ?? words[to].end,
            text:
              raw.text ??
              words
                .slice(from, to + 1)
                .map((x) => x.text)
                .join(''),
          }
        }
        const id = c.id || uid()
        check(typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) && !ids.has(id), '字幕编号重复或无效')
        ids.add(id)
        return {
          id,
          type: '字幕',
          ...interval(p, c),
          text: text(c.text) + (c.secondary ? '\n' + text(c.secondary) : ''),
        }
      })
      .sort((x, y) => x.start - y.start)
    check(
      p.captions.every((o, i) => !i || p.captions[i - 1].end <= o.start + 0.00001),
      '字幕区间重叠',
    )
    return
  }
  if (name === 'subtitles_update_text') {
    for (const c of list(a.cues)) {
      const o = p.captions.find((x) => x.id === c.id)
      check(o, '未找到字幕')
      const [first, ...rest] = o.text.split('\n')
      o.text = [
        c.text == null ? first : text(c.text),
        c.secondary == null ? rest.join('\n') : text(c.secondary),
      ]
        .filter(Boolean)
        .join('\n')
    }
    return
  }
  if (name === 'subtitles_align_to_speech') {
    check(
      analysis?.cues.length && analysis.cues.length === p.captions.length,
      '请先识别语音，逐句校准要求句数一致',
    )
    p.captions.forEach((c, i) => Object.assign(c, interval(p, analysis.cues[i])))
    return
  }
  if (name === 'timeline_remove') {
    for (const id of list(a.ids)) {
      check(
        [...p.clips, ...p.overlays, ...p.captions].some((o) => o.id === id),
        '未找到对象',
      )
      remove(p, id)
    }
    return
  }
  if (name === 'timeline_update') {
    for (const change of list(a.changes)) {
      const target = [...p.clips, ...p.overlays, ...p.captions].find((o) => o.id === change.id)
      check(target, '未找到对象')
      const values = { ...change.patch }
      if (values.source && p.clips.includes(target)) {
        check(
          Object.keys(values.source).length === 1 && Number.isFinite(values.source.speed),
          '仅支持主轨速度属性',
        )
        speed(p, target.id, num(values.source.speed, 1, 100))
        delete values.source
      }
      if (values.start != null || values.end != null) {
        check(!p.clips.includes(target), '请用剪切命令修改主轨时间')
        Object.assign(
          target,
          interval(p, { start: values.start ?? target.start, end: values.end ?? target.end }),
        )
        delete values.start
        delete values.end
      }
      if (Object.keys(values).length) patch(target, values)
    }
    return
  }
  const o = {
    id: uid(),
    fade: false,
    x: num(a.x ?? 0.5, 0, 1),
    y: num(a.y ?? 0.5, 0, 1),
    w: num(a.width ?? 0.35, 0.01, 1),
    h: num(a.height ?? 0.3, 0.01, 1),
    opacity: 1,
    rz: 0,
    radius: 12,
    volume: 1,
  }
  if (name === 'zoom_add') {
    Object.assign(o, interval(p, a), {
      type: '缩放',
      scale: num(a.scale ?? s.scale, 1, 4),
      target: a.target === 'overlayVideo' ? '叠加视频' : '录屏',
    })
  } else if (name === 'highlight_add') {
    Object.assign(o, interval(p, a), {
      type: a.style === 'spotlight' ? '聚光' : '柔化',
      strength: a.dim != null ? 40 * num(a.dim, 0.1, 0.96) : 22,
    })
  } else if (name === 'motion3d_add') {
    Object.assign(o, interval(p, a), {
      type: '屏幕 3D',
      rx: num(a.rotationX ?? 0, -60, 60),
      ry: num(a.rotationY ?? 0, -60, 60),
      rz: num(a.rotationZ ?? 0, -60, 60),
      scale: num(a.scale ?? 1, 1, 4),
    })
  } else if (['timeline_add_audio', 'timeline_add_video', 'timeline_add_sticker'].includes(name)) {
    const asset = p.assets.find((x) => x.name === a.path)
    check(asset, '请先导入工程素材')
    const type = { timeline_add_audio: '声音', timeline_add_video: '画中画', timeline_add_sticker: '贴图' }[
      name
    ]
    check(
      type === '声音'
        ? asset.kind !== 'image'
        : type === '画中画'
          ? asset.kind === 'video'
          : asset.kind === 'image',
      '素材类型不匹配',
    )
    Object.assign(
      o,
      interval(p, { start: a.start, end: a.end ?? Math.min(duration(p), a.start + asset.duration) }),
      {
        asset: asset.name,
        type,
        volume: num(a.volume ?? 1, 0, 2),
        opacity: num(a.opacity ?? 1, 0, 1),
        mask: a.maskShape ?? '圆角矩形',
        layer: a.cameraMode === 'pictureInPicture' ? '摄像头在上' : '视频在上',
        radius: num(a.maskCornerRadius ?? 0.04, 0, 0.5) * 300,
        rate: 1,
        fade: !!(a.fadeIn || a.fadeOut),
      },
    )
  } else throw Error('此工具未启用')
  p.overlays.push(o)
}
export function proposal(ctx, name, args) {
  if (args.revision && ctx.revision !== args.revision) throw Error('工程已经修改，拒绝过期建议')
  const next = structuredClone(ctx.p)
  applyOp(next, name, args, ctx.analysis?.revision === ctx.revision ? ctx.analysis : null)
  return next
}
