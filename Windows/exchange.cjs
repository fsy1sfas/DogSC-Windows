'use strict'
// Open a copy, never write back to an Apple package. Canonicalize source data
// with the same RecorderProject decoder and ProjectValidator as the Mac app.
const path = require('node:path'),
  fs = require('node:fs/promises'),
  { randomUUID } = require('node:crypto')
const { spawn } = require('node:child_process')
const primary = '00000000-0000-0000-0000-000000000001'
function swift(option, model) {
  return new Promise((resolve, reject) => {
    const ch = spawn(path.join(__dirname, 'bin', 'DogPlanner.exe'), [option], { windowsHide: true })
    const out = [],
      errors = []
    ch.on('error', reject)
    ch.stdin.on('error', () => {})
    ch.stdout.on('data', (b) => out.push(b))
    ch.stderr.on('data', (b) => errors.push(b))
    ch.on('close', (code) => {
      try {
        if (code) throw Error(Buffer.concat(errors).toString().slice(0, 300) || '原版工程校验失败')
        resolve(JSON.parse(Buffer.concat(out)))
      } catch (e) {
        reject(e)
      }
    })
    ch.stdin.end(model ? JSON.stringify(model) : '')
  })
}
async function inside(root, relative, pattern) {
  if (
    !relative ||
    path.isAbsolute(relative) ||
    /[:\\]/.test(relative) ||
    relative.split('/').some((s) => !s || s === '..' || s === '.') ||
    !pattern.test(relative)
  )
    throw Error('不支持的素材路径')
  const full = await fs.realpath(path.join(root, relative))
  if (!full.toLowerCase().startsWith(root.toLowerCase() + path.sep) || !(await fs.stat(full)).isFile())
    throw Error('素材必须在工程包内')
  return full
}
async function readMac(file, dest) {
  if (path.basename(file) !== 'project.json') throw Error('请选择 Mac 工程包内的 project.json')
  const root = await fs.realpath(path.dirname(file))
  const mac = await swift('--validate', JSON.parse(await fs.readFile(file, 'utf8')))
  const tl = mac.timeline,
    assets = []
  if (tl.sourceSequence.segments?.some((s) => s.media))
    throw Error('主轨含插入媒体，暂不支持直接转换，请先在 Mac 上导出。')
  if (!mac.media?.screen) throw Error('未找到主轨录屏')
  const sources = [{ id: primary, media: mac.media, name: mac.title }, ...(mac.additionalSources || [])]
  for (const source of sources) {
    const a = { events: [], id: source.id, label: source.name }
    for (const k of ['screen', 'camera', 'microphone', 'pointerEvents']) {
      const r = source.media[k]
      if (!r) continue
      const pointer = k === 'pointerEvents'
      const src = await inside(root, r.relativePath, pointer ? /\.jsonl$/i : /\.(mp4|mov|m4a|wav|webm)$/i)
      if (pointer) {
        const lines = (await fs.readFile(src, 'utf8')).split(/\r?\n/)
        for (const line of lines)
          if (line.trim()) {
            const evt = JSON.parse(line)
            if (![evt.time, evt.location?.x, evt.location?.y].every(Number.isFinite))
              throw Error('指针轨迹数据无效')
            a.events.push([
              evt.time,
              evt.location.x,
              evt.location.y,
              evt.kind === 'leftClick' ? 1 : evt.kind === 'rightClick' ? 2 : 0,
            ])
          }
      } else {
        const name = randomUUID() + path.extname(src).toLowerCase()
        await fs.copyFile(src, path.join(dest, name), 1)
        a[k === 'microphone' ? 'mic' : k] = name
      }
    }
    assets.push(a)
  }
  return { mac, assets }
}
const voices = {
  click: { quiet: 'QuietSwitch', crisp: 'CrispSwitch', trackpad: 'Trackpad' },
  typing: { felt: 'FeltKeys', walnut: 'Walnut', laptop: 'Laptop', typewriter: 'Typewriter' },
  motion: { original: 'push.soft', bass: 'BassPush' },
}
const textureNames = {
  none: '无',
  crt: '显像管',
  vhs: '录像带',
  fisheye: '鱼眼',
  film: '胶片',
  macro: '微距',
  prism: '棱镜',
}
const frameNames = {
  none: '无',
  windowLight: '浅色窗口',
  windowDark: '深色窗口',
  browserLight: '浅色浏览器',
  browserDark: '深色浏览器',
  devicePhone: '手机设备',
  deviceTablet: '平板设备',
}
function intoWindows(mac, assets, p) {
  const { timeline: tl, canvas, exportSettings } = mac,
    s = p.settings
  p.title = mac.title
  const lens = mac.motion?.lens
  if (lens)
    s.optics = {
      focusOn: !!lens.diagonalFocus,
      depth: lens.depth ?? 0.55,
      focusAngle: lens.focusAngle ?? -18,
      vignetteOn: !!lens.vignetteEnabled,
      vignette: lens.vignetteStrength ?? 0.3,
      texture: textureNames[lens.texture] ?? '无',
      textureStrength: lens.textureStrength ?? 0.55,
      scanline: lens.scanlineStrength ?? 0.5,
      scope: lens.effectScope === 'whole' ? '全片' : '仅运镜',
    }
  for (const [k, bank] of Object.entries(voices)) {
    const mix = mac.audio.soundMix
    if (mac.audio[k + 'Sounds'] && mix) {
      s[k + 'Voice'] = bank[mix[k]]
      s[k + 'Volume'] = mix[k + 'Volume']
    }
  }
  const screens = new Map(assets.map((a) => [a.id, a.screen]))
  const segments = tl.sourceSequence.segments || [
    {
      id: randomUUID(),
      sourceStart: 0,
      sourceDuration: p.assets.find((a) => a.name === assets[0].screen).duration,
      playbackRate: 1,
    },
  ]
  let t = 0
  p.clips = segments.map((c) => {
    const id = c.sourceID || primary,
      name = screens.get(id)
    if (!name) throw Error('找不到主轨片段对应的素材')
    for (const m of mac.recordingMarkers || [])
      if (
        (m.sourceID || primary) === id &&
        m.sourceTime >= c.sourceStart &&
        m.sourceTime < c.sourceStart + c.sourceDuration
      ) {
        const start = t + (m.sourceTime - c.sourceStart) / c.playbackRate
        if (m.name || m.duration)
          (p.notes ??= []).push({
            id: randomUUID(),
            name: m.name || '',
            start,
            end: start + (m.duration || 0),
          })
        else p.markers.push(start)
      }
    t += c.sourceDuration / c.playbackRate
    return {
      id: c.id,
      asset: name,
      start: c.sourceStart,
      length: c.sourceDuration,
      rate: c.playbackRate,
      volume: 1,
    }
  })
  for (const n of p.notes || []) n.end = Math.min(n.end, t)
  p.captions = tl.subtitleCues.map((c) => ({
    id: c.id,
    type: '字幕',
    start: c.timing.startTime,
    end: c.timing.startTime + c.timing.duration,
    text: [c.text, c.secondaryText].filter(Boolean).join('\n'),
  }))
  p.overlays = tl.mosaicClips.map((c) => ({
    id: c.id,
    type: c.style === 'spotlight' ? '聚光' : '柔化',
    start: c.timing.startTime,
    end: c.timing.startTime + c.timing.duration,
    x: c.sourceRect.x + c.sourceRect.width / 2,
    y: c.sourceRect.y + c.sourceRect.height / 2,
    w: c.sourceRect.width,
    h: c.sourceRect.height,
    strength: c.intensity * 50,
  }))
  for (const z of tl.zoomClips.filter((c) => c.origin === 'manual'))
    p.overlays.push({
      id: z.id,
      type: '缩放',
      start: z.startTime,
      end: z.endTime,
      scale: z.scale,
      x: z.focus.x,
      y: z.focus.y,
    })
  Object.assign(s, {
    auto: tl.zoomClips.some((c) => c.origin === 'automatic'),
    scale: mac.motion.defaultZoomScale || tl.zoomClips[0]?.scale || 1.6,
    transition: mac.motion.defaultZoomTransitionDuration,
    cursor: mac.motion.cursor,
    hideIdle: mac.cursorStyle.hideWhenIdle,
    cursorSize: mac.cursorStyle.size,
    aspect: canvas.aspectRatio === '自定义' ? '适应' : canvas.aspectRatio,
    padding: Math.min(30, canvas.padding / 10.8),
    radius: canvas.cornerRadius,
    chrome: frameNames[(canvas.screenFrame || 'none').replace(/(Portrait|Landscape)$/, '')] || '无',
    frameScale: canvas.screenFrameScale ?? 1,
    toolbarScale: canvas.screenFrameToolbarScale ?? 1,
    frameTitle: canvas.screenFrameTitle || '',
    browserAddress: canvas.screenFrameBrowserAddress || '',
    outerRadius: canvas.screenFrameOuterCornerRadius,
    contentRadius: canvas.screenFrameContentCornerRadius,
    shadow: canvas.shadowStrength * 100,
    cropX: canvas.crop.x * 100,
    cropY: canvas.crop.y * 100,
    cropW: canvas.crop.width * 100,
    cropH: canvas.crop.height * 100,
    fps: exportSettings.frameRate === 60 ? 60 : 30,
    mic: mac.audio.microphoneVolume,
    system: mac.audio.systemVolume,
  })
  return p
}
async function toMac(p, source, dest) {
  const mac = await swift('--template'),
    tl = mac.timeline,
    s = p.settings
  const template = tl.zoomClips[0],
    mask = tl.mosaicClips[0],
    m = mac.media.screen
  mac.title = p.title
  mac.capture.captureFrameRate = s.fps
  mac.exportSettings.frameRate = s.fps
  mac.capture.recordsSystemAudio = false
  mac.capture.recordsMicrophone = false
  mac.canvas.padding = s.padding * 10.8
  mac.canvas.shadowStrength = s.shadow / 100
  mac.canvas.cornerRadius = s.radius
  mac.canvas.screenFrame = Object.keys(frameNames).find((k) => frameNames[k] === s.chrome) || 'none'
  mac.canvas.screenFrameScale = s.frameScale ?? 1
  mac.canvas.screenFrameToolbarScale = s.toolbarScale ?? 1
  mac.canvas.screenFrameTitle = String(s.frameTitle || '').slice(0, 120)
  mac.canvas.screenFrameBrowserAddress = String(s.browserAddress || '').slice(0, 240)
  mac.canvas.screenFrameOuterCornerRadius = s.outerRadius
  mac.canvas.screenFrameContentCornerRadius = s.contentRadius
  mac.canvas.crop = {
    x: s.cropX / 100,
    y: s.cropY / 100,
    width: Math.min(s.cropW, 100 - s.cropX) / 100,
    height: Math.min(s.cropH, 100 - s.cropY) / 100,
  }
  mac.canvas.aspectRatio = s.aspect
  mac.motion.cursor = s.cursor
  const fx = s.optics
  if (fx)
    mac.motion.lens = {
      effectScope: fx.scope === '仅运镜' ? 'shotsOnly' : 'whole',
      diagonalFocus: !!fx.focusOn,
      depth: fx.depth ?? 0.55,
      focusAngle: fx.focusAngle ?? -18,
      focusDirection: '手动',
      vignetteEnabled: !!fx.vignetteOn,
      vignetteStrength: fx.vignette ?? 0.3,
      texture: Object.keys(textureNames).find((x) => textureNames[x] === fx.texture) || 'none',
      textureStrength: fx.textureStrength ?? 0.55,
      scanlineStrength: fx.scanline ?? 0.5,
    }
  const mix = {
    motion: 'bass',
    click: 'quiet',
    typing: 'walnut',
    motionVolume: 0.55,
    clickVolume: 0.4,
    typingVolume: 0.45,
  }
  for (const [k, bank] of Object.entries(voices)) {
    const name = Object.keys(bank).find((v) => bank[v] === s[k + 'Voice'])
    if (name) {
      mac.audio[k + 'Sounds'] = true
      mix[k] = name
      mix[k + 'Volume'] = s[k + 'Volume'] ?? mix[k + 'Volume']
    }
  }
  mac.audio.soundMix = mix
  mac.motion.defaultZoomTransitionDuration = s.transition
  mac.motion.defaultZoomScale = s.scale
  mac.cursorStyle.size = s.cursorSize
  mac.cursorStyle.hideWhenIdle = s.hideIdle
  const ids = new Map(),
    copies = [],
    files = []
  const active = p.assets.filter((a) => p.clips.some((c) => c.asset === a.name))
  let ix = 0
  for (const a of active) {
    if (a.camera || a.system || a.mic)
      throw Error('此交换格式暂不支持独立音视频轨。请导出 MP4 或保留 Windows 工程。')
    if (!/\.(mov|mp4)$/i.test(a.name)) throw Error('Mac 工程交换仅支持 MP4 / MOV 主轨')
    const id = ix ? randomUUID() : primary,
      ref = 'media/device-' + String(ix + 1).padStart(4, '0') + path.extname(a.name)
    const src = await inside(await fs.realpath(source), a.name, /\.(mov|mp4)$/i)
    copies.push([src, ref])
    const manifest = { screen: { ...m, relativePath: ref } }
    if (a.events?.length) {
      const rel = 'events/pointer-' + ix + '.jsonl'
      files.push([
        rel,
        a.events
          .filter((e) => e[3] < 3)
          .map((e) =>
            JSON.stringify({
              time: e[0],
              location: { x: e[1], y: e[2] },
              kind: ['move', 'leftClick', 'rightClick'][e[3]],
              modifiers: [],
            }),
          )
          .join('\n') + '\n',
      ])
      manifest.pointerEvents = { ...m, relativePath: rel }
    }
    ids.set(a.name, id)
    if (ix === 0) mac.media = manifest
    else
      (mac.additionalSources ??= []).push({
        id,
        name: a.label || '录屏',
        media: manifest,
        capture: mac.capture,
      })
    ix++
  }
  if (p.clips.some((c) => c.freeze)) throw Error('定格帧需要独立的静态素材，请先保留 Windows 工程。')
  tl.sourceSequence.segments = p.clips.map((c) => ({
    id: c.id,
    sourceID: ids.get(c.asset),
    sourceStart: c.start,
    sourceDuration: c.length,
    playbackRate: c.rate,
  }))
  const timing = (o) => ({ startTime: o.start, duration: o.end - o.start })
  tl.subtitleCues = p.captions.map((c) => ({ id: c.id, text: c.text, timing: timing(c) }))
  tl.mosaicClips = p.overlays
    .filter((o) => ['聚光', '柔化'].includes(o.type))
    .map((o) => ({
      ...mask,
      id: o.id,
      timing: timing(o),
      sourceRect: { x: o.x - o.w / 2, y: o.y - o.h / 2, width: o.w, height: o.h },
      intensity: Math.min(1, o.strength / 50),
      style: o.type === '聚光' ? 'spotlight' : 'blur',
    }))
  tl.zoomClips = p.overlays
    .filter((o) => o.type === '缩放')
    .map((o) => ({
      ...template,
      id: o.id,
      focus: { x: o.x, y: o.y },
      scale: o.scale,
      startTime: o.start,
      endTime: o.end,
      enterDuration: Math.min(s.transition, o.end - o.start),
      exitDuration: s.transition,
    }))
  let time = 0
  for (const c of p.clips) {
    for (const n of p.notes || [])
      if (n.start >= time && n.start < time + c.length / c.rate)
        mac.recordingMarkers.push({
          id: randomUUID(),
          sourceID: ids.get(c.asset),
          sourceTime: c.start + (n.start - time) * c.rate,
          number: mac.recordingMarkers.length + 1,
          name: n.name || undefined,
          duration: n.end > n.start ? n.end - n.start : undefined,
        })
    for (const mark of p.markers)
      if (mark >= time && mark < time + c.length / c.rate)
        mac.recordingMarkers.push({
          id: randomUUID(),
          sourceID: ids.get(c.asset),
          number: mac.recordingMarkers.length + 1,
          sourceTime: c.start + (mark - time) * c.rate,
        })
    time += c.length / c.rate
  }
  const valid = await swift('--validate', mac)
  await fs.mkdir(dest)
  for (const dir of ['media', 'events', 'recovery']) await fs.mkdir(path.join(dest, dir))
  for (const [from, to] of copies) await fs.copyFile(from, path.join(dest, to), 1)
  for (const [name, body] of files) await fs.writeFile(path.join(dest, name), body, { flag: 'wx' })
  await fs.writeFile(path.join(dest, 'project.json'), JSON.stringify(valid, null, 2), { flag: 'wx' })
  return dest
}
module.exports = { readMac, intoWindows, toMac, swift }
