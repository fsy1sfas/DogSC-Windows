import { replaceOptions, checkDevice, audioDeviceConstraints } from './devices.mjs'
import { playCues, stopCues } from './foley.mjs'
import { installTools, quickControls } from './studio.mjs'
import { previewStore } from './prepared.mjs'
import { prepareRanges } from './media.mjs'
import { createGuides } from './geometry.mjs'
import { prefs, setup, newDefaults } from './settings.mjs'
import { language } from './language.mjs'
import { nativeEdit } from './native-edit.mjs'
import { hotkeys, cut, join, rangeProject, shortcutSheet } from './commands.mjs'
import { tool } from './tools.mjs'
import { motion } from './motion.mjs'
import { assistant, resetAssistant } from './assistant.mjs'
import { speech } from './speech.mjs'
import {
  uid,
  clamp,
  time,
  project,
  newClip,
  insertClip,
  duration,
  position,
  layout,
  seconds,
  split,
  ripple,
  remove,
  speed,
  freeze,
  parseSrt,
  srt,
  dimensions,
} from './model.mjs'
import { loadMedia, disposeMedia, filmstrip, waveform, sync, getPlan, exportFilm } from './media.mjs'
import { makeRenderer, palettes } from './render.mjs'
import { inspector, timeline, library } from './editor.mjs'
const $ = (id) => document.getElementById(id),
  call = host.call,
  draw = makeRenderer(),
  media = new Map()
const icons = () => {
  lucide.createIcons({ attrs: { 'aria-hidden': true } })
  for (const el of document.querySelectorAll('button[title]'))
    if (!el.textContent.trim()) el.setAttribute('aria-label', el.title)
}
const icon = (n) => '<i data-lucide="' + n + '"></i>'
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v],
  )
let timer,
  mode = 'screen',
  target,
  rect,
  recStarted = 0,
  elapsed = 0,
  paused = false,
  recTimer,
  cam,
  camRec,
  camData = [],
  cameraAnchors = [],
  recording = false,
  stopping = false
let p = project(),
  t = 0,
  selected = null,
  plan = null,
  playing = false,
  anchor = 0,
  raf = 0,
  catchUp = 0,
  version = 0,
  undo = [],
  redo = [],
  page = '素材',
  busy = false
let saved = '',
  ticket = 0,
  revision = uid()
const multi = new Set()
const state = {
  peek,
  get revision() {
    return revision
  },
  addFile,
  pickAssets: async () => {
    const chosen = await call('pickAssets')
    if (!chosen?.length) return
    for (const f of chosen) await addFile(f, f.kind)
    dirty()
    refresh()
    previews()
  },
  audioExport() {
    askExport()
    $('out-codec').value = 'audio'
  },
  multi,
  convertAuto(z) {
    const [start, end, tail, x, y, scale] = z
    const id = uid()
    edit(() => {
      ;(p.exclusions ??= []).push({ start, end })
      p.overlays.push({
        type: '缩放',
        id,
        start,
        end: Math.min(end, duration(p)),
        x,
        y,
        scale,
        autoOrigin: true,
      })
      selected = id
    })
    seek(start)
  },
  importFavorite: async (file) => {
    await addFile(
      file,
      /\.(png|jpg|jpeg|webp|gif)$/i.test(file.name)
        ? 'image'
        : /\.(mov|mp4|webm)$/i.test(file.name)
          ? 'video'
          : 'music',
    )
    dirty()
    refresh()
    previews()
  },
  selectMore(id, range) {
    const rows = [...p.clips, ...p.captions, ...p.overlays]
    const kind = rows.find((c) => c.id === id)?.type
    const ids = rows.filter((c) => c.type === kind).map((c) => c.id),
      i = ids.indexOf(selected),
      j = ids.indexOf(id)
    if (range && i !== -1 && j !== -1) {
      multi.clear()
      for (const x of ids.slice(Math.min(i, j), Math.max(i, j) + 1)) multi.add(x)
    } else {
      if (i !== -1) multi.add(selected)
      if (multi.has(id)) multi.delete(id)
      else multi.add(id)
    }
    selected = [...multi].at(-1) || null
    refresh()
  },
  insert: (a, at) =>
    edit(() => {
      selected = insertClip(p, a, at).id
    }),
  get busy() {
    return busy
  },
  blade: (at) => cut(state, 'split', at),
  cut: (op, t) => cut(state, op, t, true),
  join: (i) => join(state, i),
  motion: (qa) =>
    motion(
      state,
      async (f) => {
        const owner = p
        const a = await addFile(f, 'video', { motion: f.motion })
        if (owner !== p) return
        if (qa?.replace) {
          const prev = p.overlays.find((o) => o.id === qa.replace)
          if (prev)
            edit(() => {
              prev.asset = a.name
              prev.end = Math.min(duration(p), prev.start + a.duration)
            })
          return
        }
        if (qa?.start != null || f.preparedAt != null) seek(qa?.start ?? f.preparedAt)
        if (qa?.placement === 'main') return state.insert(a, t)
        addEffect('画中画', a)
        const o = p.overlays.at(-1)
        o.w = 1
        o.radius = 0
        o.fade = false
        o.volume = 0
        refresh()
      },
      qa,
    ),
  assistant: (box) => assistant(state, box),
  transcribe: () => speech(state),
  trimGaps: () => speech(state, 'gaps'),
  $,
  call,
  media,
  icons,
  icon,
  esc,
  get p() {
    return p
  },
  get t() {
    return t
  },
  get selected() {
    return selected
  },
  get plan() {
    return plan
  },
  get page() {
    return page
  },
  seek,
  select,
  selectQuiet: (id) => (selected = id),
  runEdit: (ops, fn, selection) => nativeEdit(state, ops, fn, selection),
  edit,
  refresh,
  draw: paint,
  toast,
  guard,
  addEffect,
  addAsset,
  importSrt,
  exportSrt,
  save,
  popup,
  hide,
  removeSelection,
  checkpoint,
  dirty,
  stop,
  updatePlan,
}
state.preview = previewStore(state, prepareRanges)
state.prepare = state.preview.prepare
Object.defineProperty(state, 'playing', { get: () => playing })
function estimate() {
  const hevc = $('format').value === 'HEVC',
    save = mode === 'window' && hevc
  $('saveSpaceLabel').hidden = !save
  $('captureDetails').hidden = ['recent', 'camera'].includes(mode)
  const width = target?.width || 1920,
    height = target?.height || 1080
  const ratios = [0.65, 1, 1.5],
    factor = ratios[+$('quality').value] * (save && $('saveSpace').checked ? 0.65 : 1)
  const bits = clamp(width * height * +$('rate').value * (hevc ? 0.16 : 0.25) * factor, 1800000, 110000000)
  if ($('format').value === 'ProRes 422') {
    $('estimate').textContent = 'ProRes 母版和 H.264 编辑副本，需 FFmpeg'
    return
  }
  $('estimate').textContent =
    (target?.width && mode === 'screen' ? '主画面' : '以 1080p 为例') +
    '　约 ' +
    Math.round((bits * 60) / 8 / 1e6) +
    ' MB / 分钟'
}
for (const id of ['quality', 'format', 'rate', 'saveSpace']) $(id).onchange = estimate
const guides = createGuides(state)
const options = setup({
  ...state,
  changed: () => {
    estimate()
    if (!$('editor').hidden) refresh()
    else if (!$('island').hidden) roll(0)
  },
})
function toast(text, ms = 3400) {
  clearTimeout(timer)
  $('toast').textContent = text
  $('toast').hidden = false
  timer = setTimeout(() => ($('toast').hidden = true), ms)
}
function failure(e) {
  console.error(e)
  toast((e?.message || String(e)).replace(/^Error invoking remote method .*?: Error: /, ''), 6500)
}
function guard(fn) {
  return (...a) => {
    try {
      return Promise.resolve(fn(...a)).catch(failure)
    } catch (e) {
      failure(e)
    }
  }
}
function bind(id, fn) {
  $(id).onclick = guard(fn)
}
function popup(html) {
  $('dialogContent').innerHTML = html
  if (!$('modal').open) $('modal').showModal()
  icons()
}
function hide() {
  $('modal').close()
}
function show(name) {
  document.body.dataset.mode = name
  if (name === 'island') {
    call('recent').then((rows) => {
      $('continueEdit').textContent = rows.length ? '继续剪辑' : '打开项目…'
      $('continueEdit').title = rows[0] || '打开项目'
    })
  }
  if (name === 'record') {
    $('record').classList.remove('small')
    $('clock').dataset.seconds = '0'
    $('liveMic').disabled = !$('mic').checked
    $('liveMic').classList.toggle('active', $('mic').checked)
    $('liveMic').innerHTML = icon($('mic').checked ? 'mic' : 'mic-off')
    $('recKeys').style.display = prefs().keyHints && mode !== 'camera' ? 'inline-block' : 'none'
  }
  for (const id of ['home', 'record', 'editor', 'island']) $(id).hidden = id !== name
  $('top').hidden = name === 'record' || name === 'island'
  $('headerEdit').hidden = $('max').hidden = name !== 'editor'
  $('title').tabIndex = name === 'editor' ? 0 : -1
  if (name === 'editor') $('title').setAttribute('role', 'button')
  else $('title').removeAttribute('role')
  $('title').textContent = name === 'editor' ? p.title : 'Windows　/　非官方移植'
  $('toast').hidden = true
}
function applyTheme() {
  document.documentElement.classList.toggle('dark', localStorage.theme === 'dark')
}
applyTheme()
language()
// The toolbar and the motion inspector are views of the same user preference.
// Applying it to a project is non-destructive: never remove manual zooms or click events.
let zoomChoice = await call('autoZoom').catch((error) => {
  failure(error)
  return false
})
let zoomRequest = 0
function syncAutoZoom() {
  if (zoomChoice !== null) p.settings.auto = zoomChoice
  const on = p.settings.auto
  for (const button of [$('islandZoom'), $('autoZoom')]) {
    if (button.getAttribute('aria-checked') === String(on)) continue
    button.setAttribute('aria-checked', String(on))
    button.querySelector('b').textContent = on ? '开' : '关'
  }
}
function applyAutoZoom(value) {
  const was = p.settings.auto
  const editing = !$('editor').hidden && p.clips.length
  const clean = editing && saved === JSON.stringify(p)
  zoomChoice = value
  syncAutoZoom()
  if (!editing || was === p.settings.auto) return
  // This is an application preference. Keep existing edits and undo history intact.
  if (clean) saved = JSON.stringify(p)
  state.preview.reset()
  revision = uid()
  plan = null
  if (playing) stopCues()
  refresh()
  guard(async () => {
    const active = revision
    await updatePlan()
    if (active === revision && playing && plan) await playCues(state)
  })()
}
async function setAutoZoom(value) {
  const request = ++zoomRequest
  const previous = p.settings.auto
  applyAutoZoom(value)
  try {
    await call('autoZoom', value)
  } catch (error) {
    if (request !== zoomRequest) return
    const persisted = await call('autoZoom').catch(() => null)
    if (request === zoomRequest) applyAutoZoom(persisted ?? previous)
    throw error
  }
}
state.setAutoZoom = setAutoZoom
syncAutoZoom()
for (const id of ['islandZoom', 'autoZoom']) {
  bind(id, () => setAutoZoom(!p.settings.auto))
  // Keep the editor's spacebar play shortcut after a mouse click.
  $(id).onmousedown = (e) => e.preventDefault()
  $(id).onkeydown = (e) => {
    if (e.key === ' ') e.stopPropagation()
  }
}
// A second recording window can change the same setting while this one is inactive.
window.addEventListener(
  'focus',
  guard(async () => {
    const request = zoomRequest
    if (busy || recording) return
    const value = await call('autoZoom')
    if (request === zoomRequest && !busy && !recording && value !== null && value !== zoomChoice)
      applyAutoZoom(value)
  }),
)
bind('theme', () => {
  localStorage.theme = localStorage.theme === 'dark' ? 'light' : 'dark'
  applyTheme()
})
for (const id of ['mini', 'close', 'folder', 'note', 'credit', 'max'])
  if ($(id)) bind(id, () => call({ credit: 'upstream', max: 'maximize' }[id] || id))
bind('releasePage', () => call('releasePage'))
bind('memo', () => call('note'))
bind('recNote', () => call('note'))
bind('clock', () => call('compactLive', $('record').classList.toggle('small')))
bind('liveMic', () => {
  const live = $('liveMic').classList.toggle('active')
  $('liveMic').innerHTML = icon(live ? 'mic' : 'mic-off')
  if (mode === 'camera') cam?.getAudioTracks().forEach((track) => (track.enabled = live))
  else call('command', live ? 'u' : 's')
  icons()
})
function stopCam() {
  cam?.getTracks().forEach((tr) => tr.stop())
  cam = null
}
async function camera(only) {
  stopCam()
  checkDevice($('camDevice'))
  const audio = only && $('mic').checked ? await audioDeviceConstraints($('micDevice')) : false
  cam = await navigator.mediaDevices.getUserMedia({
    video: {
      ...($('camDevice').value ? { deviceId: { exact: $('camDevice').value } } : {}),
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      frameRate: { ideal: 30 },
    },
    audio,
  })
  for (const track of cam.getTracks()) {
    const current = cam
    track.addEventListener(
      'ended',
      guard(async () => {
        if (cam !== current) return
        if (recording && !stopping) {
          await stopRec()
          toast('设备已断开，已停止录制。未切换到其他设备。', 6500)
        } else if (!stopping) {
          stopCam()
          $('start').disabled = mode === 'camera'
          toast('设备已断开，请重新选择。', 6000)
        }
      }),
      { once: true },
    )
  }
  return cam
}
function leaveApplicationAudio(kind) {
  if (kind === 'window' || kind === 'recent' || !$('onlyApp').checked) return
  // Changing the visual target must never broaden app-only audio to the
  // entire desktop. An explicit click is required to turn system sound on.
  $('onlyApp').checked = false
  $('system').checked = false
  $('systemDevice').disabled = false
}
async function list(kind = mode) {
  leaveApplicationAudio(kind)
  mode = kind
  target = null
  rect = null
  stopCam()
  estimate()
  const seq = ++ticket
  const win = kind === 'window'
  $('scopeBar').hidden = ['camera', 'recent'].includes(kind)
  $('appScope').hidden = !win
  $('systemDevice').disabled = win && $('onlyApp').checked
  $('blankDesktop').hidden = win
  $('noTaskbar').hidden = kind !== 'screen'
  const supported = await call('processSupport')
  $('onlyApp').disabled = !supported
  if (!supported && $('onlyApp').checked) leaveApplicationAudio('screen')
  if (!supported && win) $('appScope').title = '当前 Windows 版本不支持按应用录音，需系统版本 20348 或以上'
  if (seq !== ticket) return
  for (const b of document.querySelectorAll('[data-tab]'))
    b.classList.toggle('active', b.dataset.tab === kind)
  const box = $('targets')
  box.className = 'solo'
  box.textContent = '正在读取…'
  $('inputSelect').hidden = $('devices').hidden = kind === 'recent'
  refreshDevices().catch(failure)
  $('start').disabled = true
  $('system').disabled = $('camera').disabled = $('format').disabled = kind === 'camera'
  $('start').innerHTML = '<b></b>' + (kind === 'region' ? '选择区域' : '开始录制')
  if (kind === 'recent') {
    const recent = await call('recent')
    if (seq !== ticket) return
    if (!recent.length) {
      box.textContent = '还没有保存过工程'
      return
    }
    box.className = ''
    box.innerHTML = recent
      .map(
        (x) =>
          '<button data-recent="' +
          esc(x) +
          '" class="card">' +
          icon('folder') +
          esc(x.slice(0, 19)) +
          '</button>',
      )
      .join('')
    for (const b of box.querySelectorAll('button'))
      b.onclick = guard(async () => loadProject(await call('recentOpen', b.dataset.recent)))
    icons()
    return
  }
  if (kind === 'camera') {
    box.innerHTML = '<button id="enable" class="card">' + icon('video') + '打开摄像头预览</button>'
    icons()
    bind('enable', async () => {
      const s = await camera(true)
      if (seq !== ticket) {
        stopCam()
        return
      }
      box.innerHTML =
        '<video style="max-height:100%;max-width:100%;border-radius:12px" muted autoplay></video>'
      box.querySelector('video').srcObject = s
      $('start').disabled = false
    })
    return
  }
  const rows = await call('targets', kind)
  if (seq !== ticket) return
  if (!rows.length) {
    box.textContent = '未找到可录制的来源，请刷新或切换模式'
    return
  }
  box.className = rows.length === 1 ? 'solo' : ''
  box.innerHTML = rows
    .map(
      (r, i) =>
        '<button class="target" data-id="' +
        i +
        '"><img src="' +
        r.thumb +
        '" alt=""><span>' +
        esc(r.name) +
        (r.width ? '　' + r.width + ' × ' + r.height : '') +
        '</span></button>',
    )
    .join('')
  for (const b of box.querySelectorAll('button'))
    b.onclick = () => {
      for (const other of box.querySelectorAll('button')) other.classList.toggle('active', other === b)
      target = rows[b.dataset.id]
      estimate()
      $('start').disabled = false
    }
  box.querySelector('button').click()
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = guard(() => list(b.dataset.tab))
bind('refresh', () => list())
bind('macSave', async () => {
  stop()
  await save(false)
  const path = await call('macExport', p)
  if (path) toast('已保存交换副本 ' + path)
})
bind('macOpen', async () => {
  const data = await call('macImport')
  if (!data) return
  clearProject()
  for (const raw of data.assets) {
    const a = await addFile(
      data.files.find((f) => f.name === raw.screen),
      'video',
      { events: raw.events, label: raw.label },
    )
    for (const key of ['camera', 'mic'])
      if (raw[key]) {
        await addFile(
          data.files.find((f) => f.name === raw[key]),
          key,
        )
        a[key] = raw[key]
      }
  }
  p = await call('convertMac', data.mac, data.assets, p)
  syncAutoZoom()
  await save(false)
  await enter()
})
bind('open', async () => loadProject(await call('open')))
bind('import', () => addAsset('video', true))
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
async function begin() {
  if (recording || busy) return
  busy = true
  try {
    if (mode !== 'window') leaveApplicationAudio(mode)
    if ($('mic').checked) checkDevice($('micDevice'))
    if (mode !== 'camera' && $('system').checked && !(mode === 'window' && $('onlyApp').checked))
      checkDevice($('systemDevice'))
    if (mode === 'region') {
      rect = await call('area', target.key)
      if (!rect) return
    }
    if (mode === 'camera' || $('camera').checked) {
      if (mode !== 'camera' || !cam || $('mic').checked !== !!cam.getAudioTracks().length)
        await camera(mode === 'camera')
      camData = []
      camRec = new MediaRecorder(cam, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : 'video/webm',
        videoBitsPerSecond: 10000000,
      })
      camRec.ondataavailable = (e) => {
        if (e.data.size) camData.push(e.data)
      }
    }
    if ($('countdown').checked) {
      popup(
        '<h2 style="text-align:center;font-size:52px" id="count"></h2><button id="cancelCount">取消</button>',
      )
      bind('cancelCount', hide)
      for (let i = +prefs().countSeconds === 5 ? 5 : 3; i > 0; i--) {
        $('count').textContent = i
        await sleep(1000)
        if (!$('modal').open) {
          stopCam()
          camRec = null
          return
        }
      }
      hide()
    }
    show('record')
    recording = true
    paused = false
    stopping = false
    elapsed = 0
    recStarted = 0
    $('record').classList.remove('paused')
    $('clock').textContent = '准备中…'
    $('stop').disabled = false
    $('pause').innerHTML = icon('pause')
    icons()
    if (mode === 'camera') {
      await call('solo')
      ready()
    } else
      await call('capture', {
        key: target.key,
        keyHints: prefs().keyHints,
        rect,
        hideBar: mode === 'screen' && $('hideBar').checked,
        hideIcons: ['screen', 'region'].includes(mode) && $('hideIcons').checked,
        onlyApp: mode === 'window' && $('onlyApp').checked,
        quality: +$('quality').value,
        saveSpace: $('saveSpace').checked,
        fps: Number($('rate').value),
        mic: $('mic').checked,
        system: $('system').checked,
        hevc: $('format').value === 'HEVC',
        softwareAVC: prefs().softwareAVC,
        prores: $('format').value === 'ProRes 422',
        systemDevice: $('systemDevice').value,
        micDevice: $('micDevice').value,
      })
  } catch (e) {
    resetRecording()
    throw e
  } finally {
    busy = false
  }
}
function recTime() {
  return elapsed + (paused || !recStarted ? 0 : (performance.now() - recStarted) / 1000)
}
function ready() {
  if (stopping) return
  recStarted = performance.now()
  cameraAnchors = []
  camRec?.start(1000)
  recTimer = setInterval(() => {
    const t = recTime()
    $('clock').dataset.seconds = t
    $('clock').textContent =
      String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0')
  }, 80)
}
function resetRecording() {
  clearInterval(recTimer)
  recording = false
  stopping = false
  stopCam()
  camRec = null
  camData = []
  show('home')
}
function pauseRec() {
  if (!recording || !recStarted || stopping) return
  elapsed = recTime()
  recStarted = performance.now()
  paused = !paused
  if (camRec) cameraAnchors.push({ paused, time: elapsed })
  if (mode !== 'camera') call('command', paused ? 'p' : 'r')
  if (camRec) camRec[paused ? 'pause' : 'resume']()
  $('record').classList.toggle('paused', paused)
  $('pause').innerHTML = icon(paused ? 'play' : 'pause')
  icons()
}
function mark() {
  if (recording && !stopping && !paused && mode !== 'camera') {
    call('command', 'm')
    $('mark').classList.add('active')
    setTimeout(() => $('mark').classList.remove('active'), 340)
  }
}
async function stopRec() {
  if (!recording || stopping) return
  stopping = true
  clearInterval(recTimer)
  $('clock').textContent = '保存中…'
  $('stop').disabled = true
  if (camRec && camRec.state !== 'inactive') {
    const end = new Promise((r) => (camRec.onstop = r))
    camRec.stop()
    await end
  }
  if (mode === 'camera') {
    await call('soloEnd')
    await complete({ events: [], media: [] })
  } else await call('command', 'q')
}
window.addEventListener(
  'keydown',
  guard((e) => {
    if (!recording || !e.ctrlKey || !e.altKey || e.repeat) return
    const fn = { m: mark, p: pauseRec, s: stopRec }[e.key.toLowerCase()]
    if (fn) {
      e.preventDefault()
      return fn()
    }
  }),
)
bind('start', begin)
bind('stop', stopRec)
bind('pause', pauseRec)
bind('mark', mark)
async function addFile(file, kind, extra = {}) {
  const owner = p
  const rec = await loadMedia(file)
  if (owner !== p) {
    rec.input?.dispose()
    throw Error('项目已切换，未追加素材')
  }
  media.set(file.name, rec)
  const a = {
    name: file.name,
    label: file.label || file.name,
    bytes: file.bytes,
    kind,
    duration: rec.duration,
    w: rec.w,
    h: rec.h,
    ...extra,
  }
  p.assets.push(a)
  rec.el.onseeked = () => {
    if (!playing && !busy) paint()
  }
  return a
}
async function complete(result) {
  if (camRec && camRec.state !== 'inactive') {
    const end = new Promise((r) => (camRec.onstop = r))
    camRec.stop()
    await end
  }
  stopCam()
  let cameraFile
  try {
    if (camData.length) cameraFile = await call('cam', new Uint8Array(await new Blob(camData).arrayBuffer()))
  } finally {
    resetRecording()
  }
  clearProject()
  const screen = result.media.find((m) => m.name === 'screen.mp4')
  const primary = screen || cameraFile
  if (!primary) throw Error('没有录到画面')
  const a = await addFile(primary, 'video', {
    events: result.events.filter((e) => e[3] < 5),
    ...(screen && result.avc ? { encoder: result.avc, health: result.health || null } : {}),
    ...(screen && result.frames && result.fps ? { duration: result.frames / result.fps } : {}),
    label: screen ? '屏幕录制' : '摄像头录制',
  })
  for (const f of result.media.filter((f) => f !== primary)) {
    const kind = f.name.split('.')[0]
    await addFile(f, kind)
    a[kind] = f.name
  }
  if (screen && cameraFile) {
    const cameraAsset = await addFile(cameraFile, 'camera')
    if (
      Number.isFinite(cameraAsset.duration) &&
      Math.abs(cameraAsset.duration - a.duration) < Math.max(2, a.duration * 0.04)
    ) {
      const samples = [{ time: 0, offset: 0 }]
      for (const [i, event] of (result.sync || []).entries()) {
        const anchor = cameraAnchors[i]
        if (
          !event.paused &&
          anchor &&
          !anchor.paused &&
          event.time > samples.at(-1).time + 0.01 &&
          event.time < a.duration - 0.01 &&
          Math.abs(anchor.time - event.time) < 1
        )
          samples.push({ time: event.time, offset: anchor.time - event.time })
      }
      samples.push({ time: a.duration, offset: cameraAsset.duration - a.duration })
      a.sync = samples
    }
    a.camera = cameraFile.name
  }
  if (prefs().pointer === false) {
    p.settings.cursorType = '隐藏'
    p.settings.click = '无'
  }
  p.clips = [newClip(a)]
  p.settings.fps = result.fps || 30
  let lastHint
  for (const [at, , , kind] of result.events) {
    if (kind < 5 || kind > 11 || at >= a.duration) continue
    const text = ['正在输入', 'Ctrl + C', 'Ctrl + V', 'Ctrl + Z', 'Ctrl + S', 'Ctrl + A', 'Ctrl + X'][
      kind - 5
    ]
    if (kind === 5 && lastHint?.typing && at <= lastHint.end) {
      lastHint.end = Math.min(a.duration, at + 0.85)
      lastHint.ticks.push(at - lastHint.start)
      continue
    }
    if (lastHint && lastHint.end > at) lastHint.end = at
    lastHint = {
      id: uid(),
      type: '按键',
      text,
      typing: kind === 5,
      ticks: [0],
      start: at,
      end: Math.min(a.duration, at + (kind === 5 ? 0.85 : 1.25)),
      x: 0.5,
      y: 0.82,
      size: 4,
      opacity: 1,
      hidden: false,
      muted: false,
    }
    p.overlays.push(lastHint)
  }
  p.markers = result.events.filter((e) => e[3] === 4 && e[0] < a.duration).map((e) => e[0])
  p.title =
    (result.recovered ? '恢复录屏 ' : '录屏 ') + new Date().toLocaleTimeString('zh-CN', { hour12: false })
  await save(false)
  if (prefs().card && location.search !== '?qa' && !result.recovered) await completionCard(a)
  else await enter()
  if (result.overloaded) toast('编码器持续过载，已提前停止并保留可用画面。请降低帧率或缩小录制区域。', 10500)
  else if (result.health) toast(captureAdvice(a), 11000)
  else if (result.sourceLost) toast('录制窗口已关闭。已保存关闭前的画面。', 6800)
  else if (result.masterFailed)
    toast('ProRes 编码失败，已保留 H.264 编辑副本，请检查工程中的 prores.log', 8000)
  else if (result.prores) toast('工程中已保存 screen-master.mov 母版，编辑器使用 H.264 副本', 6200)
  if (result.audioLost) toast('音频设备中断，已停止并保留此前录制内容。未切换到其他设备。', 9000)
  if (result.resized) toast('窗口尺寸发生变化，已保存变化前的片段', 6500)
}
function captureAdvice(asset) {
  const h = asset.health
  return (
    (h.sparse ? '录屏分片稀疏，拖动可能较慢。' : '') +
    (h.excessive ? '实测码率偏高（' + h.mbps + ' Mbps）。' : '') +
    (asset.encoder?.software ? '建议降低录制帧率或分辨率。' : '建议在设置中启用 H.264 兼容模式后试录。')
  )
}
async function completionCard(asset) {
  const thumb = media.get(asset.name)?.thumb
  popup(
    '<div class="row"><h2>录制完成</h2><button id="discardRec" title="删除录屏">' +
      icon('trash-2') +
      '</button></div>' +
      (asset.health ? '<p class="muted">' + esc(captureAdvice(asset)) + '</p>' : '') +
      '<img alt="" style="display:block;width:390px;max-width:100%;border-radius:10px" src="' +
      esc(thumb || '') +
      '"><div class="row"><span>' +
      asset.w +
      ' × ' +
      asset.h +
      '</span><span>' +
      time(asset.duration) +
      '</span></div><div class="row"><button id="keepRec">保存项目</button><button class="accent" id="editRec">进入编辑</button></div>',
  )
  const dlg = $('modal')
  let choice = 'keep'
  await new Promise((resolve) => {
    const onclose = () => {
      dlg.removeEventListener('keydown', handle)
      resolve()
    }
    const choose = (v) => {
      choice = v
      hide()
    }
    function handle(e) {
      if (e.key === 'Enter') {
        e.preventDefault()
        choose('edit')
      }
    }
    dlg.addEventListener('close', onclose, { once: true })
    dlg.addEventListener('keydown', handle)
    bind('editRec', () => choose('edit'))
    bind('keepRec', () => choose('keep'))
    bind('discardRec', () => choose('trash'))
    $('editRec').focus()
  })
  if (choice === 'edit') return enter()
  if (choice === 'trash') {
    popup('<h2>删除录屏</h2><p id="remaining"></p><button id="undoTrash" class="accent">撤销删除</button>')
    let seconds = 5
    let restored = false
    $('undoTrash').onclick = () => {
      restored = true
      hide()
    }
    while (seconds > 0 && dlg.open) {
      $('remaining').textContent = seconds + ' s'
      await sleep(1000)
      seconds--
    }
    if (!dlg.open || restored) return completionCard(asset)
    hide()
    disposeMedia(media)
    await call('trashRecording')
  }
  clearProject()
  await call('new')
  show('home')
  await list('recent')
}
function clearProject() {
  state.baking?.cancel()
  peek(null)
  revision = uid()
  state.preview.reset()
  state.copiedGroup = null
  state.copied = null
  resetAssistant()
  state.analysis = null
  multi.clear()
  stop()
  disposeMedia(media)
  // A retained preview must never escape its owning project.
  const view = $('view')
  view.getContext('2d', { alpha: false }).clearRect(0, 0, view.width, view.height)
  delete view.dataset.waiting
  clearTimeout(holdTimer)
  holdTimer = null
  $('stage').classList.remove('waiting')
  p = newDefaults(project())
  syncAutoZoom()
  selected = null
  t = 0
  page = '素材'
  plan = null
  undo = []
  redo = []
  saved = ''
  version++
}
async function enter() {
  stopCam()
  await call('editor')
  show('editor')
  $('zoom').value = 1
  refresh()
  seek(0)
  await updatePlan()
  previews()
}
async function previews() {
  const project = p
  for (const rec of [...media.values()].filter((r) => !r.owner)) {
    try {
      await filmstrip(rec)
      if (project !== p) return
      timeline(state)
      await waveform(rec)
      if (project !== p) return
      timeline(state)
    } catch (e) {
      if (project !== p) return
      console.warn(e)
    }
  }
}
async function loadProject(data) {
  if (!data) return
  await call('mcpClose')
  clearProject()
  p = data.state
  p.settings = { ...project().settings, ...p.settings }
  syncAutoZoom()
  for (const file of data.media) {
    const rec = await loadMedia(file)
    media.set(file.name, rec)
    rec.el.onseeked = () => {
      if (!playing && !busy) paint()
    }
  }
  saved = JSON.stringify(p)
  await enter()
}
async function addAsset(kind, fresh = false) {
  stop()
  const f = await call('addMedia', kind)
  if (!f) return
  if (fresh) clearProject()
  const a = await addFile(f, kind)
  if (fresh) {
    p.title = a.label
    p.clips = [newClip(a)]
    await save(false)
    await enter()
  } else {
    dirty()
    refresh()
    previews()
  }
  return a
}
async function save(feedback = true) {
  const tag = JSON.stringify(p)
  await call('save', p)
  saved = tag
  $('title').textContent = p.title
  if (feedback) toast('工程已保存')
}
function dirty() {
  state.preview.reset()
  revision = uid()
  call('dirty')
  $('title').textContent = p.title + '  ·'
}
function checkpoint() {
  const next = JSON.stringify(p)
  if (undo.at(-1) !== next) {
    undo.push(next)
    if (undo.length > 40) undo.shift()
  }
  redo = []
  dirty()
}
function edit(fn, changePlan = true) {
  stop()
  checkpoint()
  fn()
  t = clamp(t, 0, duration(p))
  refresh()
  seek(t)
  if (changePlan) guard(updatePlan)()
}
function history(from, to) {
  if (!from.length) return
  stop()
  to.push(JSON.stringify(p))
  p = JSON.parse(from.pop())
  selected = null
  dirty()
  refresh()
  seek(t)
  guard(updatePlan)()
}
function select(id) {
  multi.clear()
  selected = id
  refresh()
}
function removeSelection() {
  if (!selected) return
  if (multi.size > 1) {
    const ids = p.clips.map((c) => c.id).filter((id) => multi.has(id))
    if (ids.length >= p.clips.length) throw Error('至少保留一个主轨片段')
    edit(() => {
      for (const id of multi) if (!ids.includes(id)) remove(p, id)
      for (const id of ids.reverse()) remove(p, id)
      multi.clear()
      selected = null
    })
    return
  }
  if (p.clips.some((c) => c.id === selected))
    return state.runEdit([{ kind: 'remove', id: selected }], () => {
      remove(p, selected)
      selected = null
    })
  edit(() => {
    remove(p, selected)
    selected = null
  })
}
function refresh() {
  if (!p.clips.length) return
  syncAutoZoom()
  for (const id of multi)
    if (![...p.clips, ...p.overlays, ...p.captions].some((o) => o.id === id)) multi.delete(id)
  $('scrub').max = duration(p)
  $('showCuts').classList.toggle('active', p.settings.showCuts !== false)
  if (!multi.has(selected)) multi.clear()
  $('undo').disabled = !undo.length
  $('redo').disabled = !redo.length
  for (const key of ['snap', 'showWave', 'showThumb']) $(key).classList.toggle('active', p.settings[key])
  $('aspect').innerHTML = icon('rectangle-horizontal') + esc(p.settings.aspect)
  $('title').textContent = p.title + (saved === JSON.stringify(p) ? '' : '  ·')
  const [w, h] = dimensions(p, prefs().preview)
  const view = $('view')
  if (view.width !== w || view.height !== h) {
    const carry = document.createElement('canvas')
    carry.width = view.width
    carry.height = view.height
    if (view.width && view.height) carry.getContext('2d').drawImage(view, 0, 0)
    view.width = w
    view.height = h
    if (carry.width && carry.height) view.getContext('2d', { alpha: false }).drawImage(carry, 0, 0, w, h)
    carry.width = 0
  }
  library(state)
  inspector(state)
  timeline(state)
  icons()
  paint()
}
async function updatePlan() {
  const v = ++version
  if (!p.clips.length) return
  const result = await getPlan(p)
  if (v !== version) return
  plan = result
  timeline(state)
  paint()
}
let holdTimer
function paint() {
  if (!p.clips.length || $('editor').hidden) return
  const d = duration(p)
  const prepared = state.preview.frame(t, playing && (!state.tempo || state.tempo === 1))
  let map = null
  if (prepared) {
    const v = $('view')
    delete v.dataset.waiting
    v.getContext('2d').drawImage(prepared, 0, 0, v.width, v.height)
  } else map = draw($('view'), p, t, media, plan)
  guides.show(map, playing ? null : p.overlays.find((o) => o.id === selected && t >= o.start && t < o.end))
  const monitor = $('view')
  if (monitor.dataset.waiting === 'true') {
    if (!holdTimer && !$('stage').classList.contains('waiting'))
      holdTimer = setTimeout(() => {
        holdTimer = null
        if (monitor.dataset.waiting === 'true') $('stage').classList.add('waiting')
      }, 280)
  } else {
    clearTimeout(holdTimer)
    holdTimer = null
    $('stage').classList.remove('waiting')
  }
  $('position').textContent = time(t) + ' / ' + time(d)
  $('scrub').value = t
  $('scrub').style.setProperty('--progress', (100 * t) / d + '%')
  const head = $('head')
  if (head) {
    const x = 94 + (($('lanes').clientWidth - 112) * t) / d
    head.style.left = x + 'px'
    if (
      playing &&
      (x > $('timeline').scrollLeft + $('timeline').clientWidth - 12 || x < $('timeline').scrollLeft + 94)
    )
      $('timeline').scrollLeft = x - 115
  }
}
function seek(v) {
  t = clamp(v, 0, duration(p))
  if (playing) anchor = performance.now() - (t * 1000) / (state.tempo || 1)
  if (playing) playCues(state).catch(failure)
  sync(p, media, t, playing, true, state.tempo || 1)
  paint()
}
function stop() {
  stopCues()
  state.endVoice?.()
  state.preview.stop()
  const wasPlaying = playing
  playing = false
  clearTimeout(catchUp)
  cancelAnimationFrame(raf)
  if (wasPlaying && p.clips.length && !$('editor').hidden) {
    const now = clamp(((performance.now() - anchor) * (state.tempo || 1)) / 1000, 0, duration(p))
    if (Math.abs(now - t) > 1 / Math.max(1, p.settings.fps)) seek(now)
  }
  for (const m of media.values()) m.el.pause?.()
  $('play').innerHTML = icon('play')
  icons()
}
function play() {
  peek(null)
  if (playing) return stop()
  if (t >= duration(p) - 0.002) seek(0)
  playing = true
  playCues(state).catch(failure)
  anchor = performance.now() - (t * 1000) / (state.tempo || 1)
  $('play').innerHTML = icon('pause')
  icons()
  // Hidden or occluded windows may stop receiving animation callbacks.
  // A single timer advances the same clock, so audio, narration and cuts
  // keep their positions without running a second playback loop.
  function schedule() {
    raf = requestAnimationFrame(tick)
    catchUp = setTimeout(() => {
      cancelAnimationFrame(raf)
      if (playing) tick(performance.now())
    }, 120)
  }
  function tick(now) {
    clearTimeout(catchUp)
    if (!playing) return
    t = clamp(((now - anchor) / 1000) * (state.tempo || 1), 0, duration(p))
    sync(p, media, t, true, false, state.tempo || 1)
    paint()
    if (t >= duration(p) && $('loop').classList.contains('active') && !$('dub').classList.contains('live')) {
      seek(0)
      schedule()
    } else if (t >= duration(p)) stop()
    else schedule()
  }
  schedule()
}
async function importSrt() {
  const text = await call('addMedia', 'srt')
  if (!text) return
  const captions = parseSrt(text, duration(p))
  if (!captions.length) throw Error('未读到有效的 SRT 时间码')
  edit(() => p.captions.push(...captions), false)
}
async function exportSrt() {
  if (!p.captions.length) throw Error('还没有字幕')
  if (!(await call('beginOutput', 'srt'))) return
  try {
    await call('write', 0, new TextEncoder().encode(srt(p.captions)))
    await call('finishOutput', true)
    toast('字幕已导出')
  } catch (e) {
    await call('finishOutput', false)
    throw e
  }
}
function addEffect(type, asset, span) {
  if (type === '追加') {
    const c = newClip(asset)
    return state.runEdit(
      [{ kind: 'insert', id: c.id, value: duration(p), segments: [c] }],
      () => {
        p.clips.push(c)
        selected = c.id
      },
      c.id,
    )
  }
  if (type === '背景') {
    edit(() => (p.settings.background = asset.name), false)
    return
  }
  if (type === '标记') {
    edit(() => p.markers.push(t), false)
    return
  }
  const start = clamp(t, 0, Math.max(0, duration(p) - 0.1))
  const o = {
    type,
    id: uid(),
    start,
    end: Math.min(
      duration(p),
      start + (span || (asset?.outPoint != null ? asset.outPoint - asset.inPoint : asset?.duration) || 2.5),
    ),
    x: 0.5,
    y: 0.5,
    w: 0.34,
    h: 0.22,
    strength: 20,
    scale: type === '推进' ? 1.25 : 1.8,
    color: '#ffffff',
    size: 5,
    asset: asset?.name,
    offset: asset?.inPoint || 0,
    volume: 1,
    text: type === '字幕' ? '输入字幕' : '双击修改文字',
    rx: 5,
    ry: -14,
    rz: type === '屏幕 3D' ? -3 : 0,
    fade: true,
    radius: 12,
  }
  edit(() => {
    if (type === '画面效果') o.optics = { ...p.settings.optics, focusOn: true, depth: 0.55 }
    if (['缩放', '屏幕 3D'].includes(type) && localStorage['optics-' + type])
      o.optics = JSON.parse(localStorage['optics-' + type])
    ;(type === '字幕' ? p.captions : p.overlays).push(o)
    selected = o.id
    if (type === '字幕') page = '字幕'
  })
}
function openEffects() {
  const types = ['缩放', '屏幕 3D', '推进', '文字', '字幕', '柔化', '聚光', '马赛克', '标记', '画面效果']
  popup(
    '<h2>添加到播放头</h2><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' +
      types.map((x) => '<button class="fx" data-kind="' + x + '">' + x + '</button>').join('') +
      '</div><p class="muted" style="margin:15px 0 0">在素材栏导入图片、音频和画中画视频。</p>',
  )
  for (const b of document.querySelectorAll('.fx'))
    b.onclick = guard(() => {
      hide()
      addEffect(b.dataset.kind)
    })
}
function askExport(onlySelected = false) {
  stop()
  const target = onlySelected ? rangeProject(p, selected, multi) : p
  const s = target.settings
  const row = (label, key, items) =>
    '<label class="row"><span>' +
    label +
    '</span><select id="out-' +
    key +
    '">' +
    items
      .map(
        ([k, v]) => '<option value="' + k + '" ' + (k === s[key] ? 'selected' : '') + '>' + v + '</option>',
      )
      .join('') +
    '</select></label>'
  popup(
    '<h2>' +
      (onlySelected ? '导出选定的主轨片段' : '导出') +
      '</h2>' +
      row('格式', 'codec', [
        ['avc', 'MP4 · H.264'],
        ['hevc', 'MP4 · HEVC'],
        ['audio', 'M4A · 仅音频'],
      ]) +
      row(
        '分辨率',
        'resolution',
        ['原始素材', '720p', '1080p', '1440p', '4K'].map((k) => [k, k]),
      ) +
      row('帧率', 'fps', [
        [30, '30 FPS'],
        [60, '60 FPS'],
      ]) +
      row('画质', 'quality', [
        [0, '紧凑'],
        [1, '标准'],
        [2, '高画质'],
      ]) +
      '<div class="row"><button id="cancel">取消</button><button id="confirm" class="accent">选择保存位置</button></div>',
  )
  bind('cancel', hide)
  bind('confirm', async () => {
    for (const k of ['codec', 'resolution', 'fps', 'quality'])
      s[k] = ['quality', 'fps'].includes(k) ? Number($('out-' + k).value) : $('out-' + k).value
    let abort = false
    busy = true
    popup(
      '<h2>正在导出</h2><progress id="progress" value="0" max="1"></progress><div class="row"><span id="percent">准备中</span><button id="cancel">取消</button></div>',
    )
    bind('cancel', () => {
      abort = true
      $('cancel').disabled = true
    })
    try {
      let reuse = ''
      const filename = await exportFilm(
        target,
        media,
        (f, ratio) => {
          if (ratio != null) reuse = ' · 复用 ' + (ratio * 100).toFixed(1) + '%'
          $('progress').value = f
          $('percent').textContent = Math.round(f * 100) + '%' + reuse
        },
        () => abort,
      )
      hide()
      if (filename) {
        toast('已导出至 ' + filename + reuse, 6900)
        if (prefs().notify) {
          const audio = new AudioContext(),
            tone = audio.createOscillator(),
            gain = audio.createGain()
          gain.gain.value = 0.08
          tone.frequency.value = 740
          tone.connect(gain).connect(audio.destination)
          tone.start()
          tone.stop(audio.currentTime + 0.13)
          tone.onended = () => audio.close()
        }
      }
    } finally {
      busy = false
      hide()
      seek(t)
    }
  })
}
$('modal').oncancel = (e) => {
  if (busy && $('progress')) e.preventDefault()
}
bind('export', () => askExport())
bind('save', () => save())
bind('play', play)
bind('back', () => {
  stop()
  seek(t - 1 / p.settings.fps)
})
bind('next', () => {
  stop()
  seek(t + 1 / p.settings.fps)
})
bind('split', () => cut(state, 'split', t, true))
bind('freeze', () =>
  edit(() => {
    selected = freeze(p, t).id
  }),
)
bind('delete', removeSelection)
bind('selectTool', () => select(null))
bind('undo', () => history(undo, redo))
bind('redo', () => history(redo, undo))
bind('add', openEffects)
bind('aspect', () => {
  select(null)
  const el = $('layoutSettings')
  el.open = true
  el.scrollIntoView()
})
bind('homeButton', async () => {
  if ($('editor').hidden) return
  stop()
  await save(false)
  clearProject()
  await call('new')
  show('home')
  await list('screen')
})
for (const key of ['showThumb', 'showWave', 'snap'])
  bind(key, () => edit(() => (p.settings[key] = !p.settings[key]), false))
for (const b of document.querySelectorAll('[data-page]'))
  b.onclick = () => {
    page = b.dataset.page
    library(state)
    timeline(state)
    icons()
  }
$('scrub').oninput = () => {
  seek(+$('scrub').value)
  const rail = $('timeline'),
    v = 94 + (($('lanes').clientWidth - 112) * t) / duration(p)
  if (v < rail.scrollLeft + 94 || v > rail.scrollLeft + rail.clientWidth - 8)
    rail.scrollLeft = v - rail.clientWidth * 0.5
}
$('zoom').oninput = () => {
  timeline(state)
  paint()
}
for (const [id, d] of [
  ['zoomIn', 0.5],
  ['zoomOut', -0.5],
])
  bind(id, () => {
    $('zoom').value = +$('zoom').value + d
    $('zoom').oninput()
  })
let dragging
window.addEventListener('blur', () => {
  if (state.cancelDrag) state.cancelDrag()
})
$('view').onpointerdown = (e) => {
  const o = p.overlays.find((o) => o.id === selected)
  if (!o || t < o.start || t >= o.end || ['声音', '画面效果', '屏幕 3D', '推进'].includes(o.type)) return
  checkpoint()
  stop()
  dragging = guides.grab(o, e)
  $('view').setPointerCapture(e.pointerId)
}
$('view').onpointermove = (e) => {
  if (!dragging) return
  guides.drag(dragging, e)
  paint()
}
$('view').onlostpointercapture = () => {
  if (dragging) {
    dragging = null
    guides.clear()
    refresh()
    guard(updatePlan)()
  }
}
let hoverToken = 0,
  hoverTimer,
  pendingHover = null,
  readingHover = false
function peek(at, x) {
  const token = ++hoverToken,
    pop = $('peek')
  clearTimeout(hoverTimer)
  pendingHover = null
  if (at == null || playing || busy || $('editor').hidden) {
    pop.hidden = true
    return
  }
  hoverTimer = setTimeout(() => {
    pendingHover = { at, x, token, pop, project: p }
    drainHover()
  }, 115)
}
async function drainHover() {
  if (readingHover) return
  readingHover = true
  while (pendingHover) {
    const { at, x, token, pop, project } = pendingHover
    pendingHover = null
    if (project !== p || token !== hoverToken || playing || busy || $('editor').hidden) continue
    try {
      const pos = position(p, at),
        rec = media.get(pos.c.asset)
      const frame = await rec.sink.getCanvas(pos.source)
      if (!frame || token !== hoverToken || project !== p || playing || busy || $('editor').hidden) continue
      const c = pop.querySelector('canvas'),
        g = c.getContext('2d')
      g.clearRect(0, 0, 192, 108)
      const drawPreview = makeRenderer()
      drawPreview(c, p, at, media, plan, frame.canvas)
      pop.querySelector('span').textContent = time(at)
      pop.style.left = clamp(x - 100, 8, innerWidth - 208) + 'px'
      pop.style.top = Math.max(0, $('timeline').getBoundingClientRect().y - 146) + 'px'
      pop.hidden = false
    } catch {
      if (token === hoverToken) pop.hidden = true
    }
  }
  readingHover = false
}
const work = document.querySelector('.work')
function widthFor(side, n) {
  if (n == null) work.style.removeProperty('--' + side)
  else work.style.setProperty('--' + side, clamp(n, 190, 450) + 'px')
}
for (const side of ['left', 'right']) {
  const grip = document.querySelector('.sash.' + side)
  const key = 'width-' + side
  grip.tabIndex = 0
  grip.setAttribute('aria-orientation', 'vertical')
  grip.setAttribute('aria-label', side === 'left' ? '素材栏宽度' : '属性栏宽度')
  grip.setAttribute('aria-controls', side === 'left' ? 'library' : 'inspector')
  const sideEl = $(side === 'left' ? 'library' : 'inspector')
  const updateAria = () => {
    grip.setAttribute('aria-valuemin', '190')
    grip.setAttribute('aria-valuemax', String(Math.min(450, Math.floor(innerWidth * 0.31))))
    grip.setAttribute('aria-valuenow', String(sideEl.clientWidth))
  }
  new ResizeObserver(updateAria).observe(sideEl)
  grip.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === 'Home') {
      e.preventDefault()
      grip.ondblclick()
      return
    }
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    widthFor(
      side,
      sideEl.getBoundingClientRect().width +
        (side === 'left' ? 1 : -1) * (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 25 : 5),
    )
    localStorage[key] = String(sideEl.getBoundingClientRect().width)
  }
  if (localStorage[key]) widthFor(side, +localStorage[key])
  grip.ondblclick = () => {
    delete localStorage[key]
    widthFor(side, null)
  }
  grip.onpointerdown = (e) => {
    const x = e.clientX,
      base = $(side === 'left' ? 'library' : 'inspector').clientWidth
    grip.setPointerCapture(e.pointerId)
    grip.onpointermove = (evt) => widthFor(side, base + (evt.clientX - x) * (side === 'left' ? 1 : -1))
    grip.onlostpointercapture = () => {
      localStorage[key] = String($(side === 'left' ? 'library' : 'inspector').clientWidth)
      grip.onpointermove = null
    }
  }
}
function togglePanel(which) {
  const side = which === 'library' ? 'no-left' : 'no-right'
  document.querySelector('.work').classList.toggle(side)
  $('panel' + (side === 'no-left' ? 'Left' : 'Right')).classList.toggle('active')
  refresh()
}
function panel(name) {
  document.querySelector('.work').classList.remove('no-left')
  page = name
  library(state)
  icons()
}
async function importProject() {
  stop()
  const data = await call('importRecording')
  if (!data) return
  const offset = duration(p)
  for (const file of data.assets) {
    const rec = await loadMedia(file)
    media.set(file.name, rec)
    rec.el.onseeked = () => {
      if (!playing && !busy) paint()
    }
  }
  edit(() => {
    p.assets.push(...data.state.assets)
    p.clips.push(...data.state.clips)
    for (const key of ['overlays', 'captions'])
      p[key].push(...data.state[key].map((o) => ({ ...o, start: offset + o.start, end: offset + o.end })))
    ;(p.notes ??= []).push(
      ...(data.state.notes || []).map((n) => ({
        ...n,
        id: uid(),
        start: offset + n.start,
        end: offset + n.end,
      })),
    )
    p.markers.push(...data.state.markers.map((m) => offset + m))
  })
  seek(offset)
  previews()
}
installTools(state, play, panel, togglePanel)
bind('keys', () => shortcutSheet(state))
bind('another', () => call('another'))
$('onlyApp').onchange = () => {
  if ($('onlyApp').checked) $('system').checked = true
  $('systemDevice').disabled = $('onlyApp').checked
}
$('system').onchange = () => {
  if (!$('system').checked) {
    $('onlyApp').checked = false
    $('systemDevice').disabled = false
  }
}
bind('panelLeft', () => togglePanel('library'))
bind('panelRight', () => togglePanel('inspector'))
bind('showCuts', () => edit(() => (p.settings.showCuts = p.settings.showCuts === false), false))
hotkeys(state, {
  help: () => shortcutSheet(state),
  panel,
  toggle: togglePanel,
  importProject,
  cancel: () => {
    if (dragging) {
      dragging = null
      history(undo, redo)
    }
  },
  open: async () => {
    stop()
    await save(false)
    const data = await call('open')
    if (data) await loadProject(data)
  },
  settings: () => $('optionsEditor')?.click(),
  exportSelected: () => askExport(true),
  pasteImage: async () => {
    const file = await call('pastePng')
    if (file) addEffect('贴图', await addFile(file, 'image'))
  },
})
host.events(
  guard(async (op, data) => {
    if (op === 'mcp') {
      const { key, name, args } = data
      try {
        await call('mcpAnswer', key, await tool(state, name, args))
      } catch (e) {
        await call('mcpAnswer', key, { error: e.message })
      }
    }
    if (op === 'updateProgress') {
      const message = $('updateResult')
      if (message) message.textContent = '正在下载更新 ' + data + '%'
      else toast('下载更新 ' + data + '%')
    }
    if (op === 'ready') ready()
    if (op === 'pause') pauseRec()
    if (op === 'stop') await stopRec()
    if (op === 'mark') mark()
    if (op === 'finished') await complete(data)
    if (op === 'captureError') {
      resetRecording()
      toast(data, 6800)
    }
    if (op === 'error' || op === 'warning') toast(data)
    if (op === 'saveQuit') {
      await save(false)
      await call('close')
    }
  }),
)
onerror = (m, src, l, c, e) => failure(e || m)
onunhandledrejection = (e) => failure(e.reason)
icons()
if (location.search === '?qa') {
  window.qa = {
    state,
    roll,
    complete,
    loadProject,
    exportFilm,
    media,
    getPlan,
    enter,
    refresh,
    save,
    show,
    guard,
  }
} else if (sessionStorage.reopen) {
  delete sessionStorage.reopen
  guard(async () => {
    const state = await call('resume')
    if (state) await loadProject(state)
    else {
      show('island')
      roll(0)
    }
  })()
} else {
  show('island')
  roll(0)
  guard(offerRecovery)()
}
async function offerRecovery() {
  const candidates = await call('recoveryList')
  if (!candidates.length || recording || busy || !$('editor').hidden) return
  await call('home')
  show('home')
  popup(
    '<h2>发现未完成的录制</h2><p>仅恢复已完整写入的片段，末尾几秒或摄像头素材可能缺失。原始文件会保留。</p><div class="stack" style="max-height:250px;overflow:auto">' +
      candidates
        .map(
          (item, i) =>
            '<button data-restore="' +
            i +
            '">' +
            esc(item.name.slice(0, 19)) +
            ' · ' +
            (item.bytes / 1048576).toFixed(1) +
            ' MB　恢复副本</button>',
        )
        .join('') +
      '</div><div class="row"><button id="later">稍后再说</button></div>',
  )
  bind('later', () => {
    hide()
    return list('screen')
  })
  for (const btn of document.querySelectorAll('[data-restore]'))
    btn.onclick = guard(async () => {
      if (busy) return
      busy = true
      try {
        const data = await call('recoverProject', candidates[+btn.dataset.restore].name)
        hide()
        await complete(data)
        toast('已恢复到独立工程，原始文件保留')
      } finally {
        busy = false
      }
    })
}
function roll(d) {
  const options = [
    ['screen', 'monitor', '屏幕'],
    ['window', 'panels-top-left', '窗口'],
    ['region', 'scan', '区域'],
    ['camera', 'video', '摄像头'],
  ]
  const [val, symbol, label] =
    options[
      (Math.max(
        0,
        options.findIndex((a) => a[0] === mode),
      ) +
        d +
        options.length) %
        options.length
    ]
  leaveApplicationAudio(val)
  mode = val
  $('wheel').innerHTML = icon(symbol) + label
  for (const [id, key, yes, no] of [
    ['isMic', 'mic', 'mic', 'mic-off'],
    ['isCam', 'camera', 'video', 'video-off'],
    ['isSys', 'system', 'volume-2', 'volume-x'],
  ]) {
    const on = $(key).checked
    $(id).innerHTML = icon(on ? yes : no)
    $(id).classList.toggle('active', on)
    $(id).onclick = () => {
      $(key).checked = !on
      if (key === 'system') $('system').onchange()
      roll(0)
    }
  }
  icons()
}
let lastWheel = 0
$('wheel').onwheel = (e) => {
  if (performance.now() - lastWheel > 145) {
    lastWheel = performance.now()
    roll(e.deltaY > 0 ? 1 : -1)
  }
}
bind('wheel', () => roll(1))
bind('nextMode', () => roll(1))
bind('prevMode', () => roll(-1))
bind('continueEdit', async () => {
  const recent = await call('recent')
  const data = await (recent.length ? call('recentOpen', recent[0]) : call('open'))
  if (data) await loadProject(data)
})
bind('quit', () => call('close'))
async function chooseSource(tour = true) {
  await call('home')
  show('home')
  await list(mode)
  if (tour && !localStorage.toured && !$('modal').open) options.tour()
}
bind('arm', () => chooseSource())
bind('options', async () => {
  await call('quick')
  $('island').hidden = true
  quickControls(state, chooseSource, async () => {
    await call('island')
    show('island')
    roll(0)
  })
})
bind('compact', async () => {
  stopCam()
  ticket++
  show('island')
  roll(0)
  await call('island')
})
let deviceVersion = 0
async function refreshDevices() {
  const generation = ++deviceVersion
  const audio = await call('devices')
  const video = await navigator.mediaDevices.enumerateDevices().catch(() => [])
  if (generation !== deviceVersion) return
  for (const [id, rows] of [
    ['systemDevice', audio.filter((a) => a[0] === 'system')],
    ['micDevice', audio.filter((a) => a[0] === 'mic')],
    [
      'camDevice',
      video
        .filter((d) => d.kind === 'videoinput' && d.deviceId)
        .map((d, i) => ['cam', d.deviceId, d.label || '摄像头 ' + (i + 1)]),
    ],
  ]) {
    replaceOptions($(id), rows, prefs()[id])
  }
}
for (const id of ['systemDevice', 'micDevice', 'camDevice']) {
  $(id).addEventListener('change', () =>
    $(id).setAttribute('aria-invalid', String(!!$(id).selectedOptions[0]?.dataset.unavailable)),
  )
}
navigator.mediaDevices?.addEventListener('devicechange', () => {
  if (!$('home').hidden && !recording && !busy) refreshDevices().catch(failure)
})
$('camDevice').onchange = guard(async () => {
  if (cam && mode === 'camera') $('targets').querySelector('video').srcObject = await camera(true)
})

async function autoCheck() {
  if (
    !prefs().autoUpdates ||
    busy ||
    recording ||
    $('modal').open ||
    $('dub').classList.contains('live') ||
    document.hidden
  )
    return
  if (Number(localStorage.nextCheck || 0) > Date.now()) return
  localStorage.nextCheck = Date.now() + 86400000
  const status = await call('checkUpdates', false).catch(() => null)
  if (!status || /任务结束|暂时无法|录制或导出/.test(status)) localStorage.nextCheck = Date.now() + 600000
  else if (status.includes('下载完成')) toast(status)
}
if (location.search !== '?qa') {
  setTimeout(autoCheck, 4000)
  setInterval(autoCheck, 60000)
}
$('targets').addEventListener('keydown', (e) => {
  if (mode !== 'window' || !e.target.closest('.target')) return
  const buttons = [...$('targets').querySelectorAll('.target')]
  if (e.key === 'Tab') {
    e.preventDefault()
    const next =
      buttons[(buttons.indexOf(e.target) + buttons.length + (e.shiftKey ? -1 : 1)) % buttons.length]
    next.focus()
    next.click()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    e.target.click()
    $('start').click()
  }
})
