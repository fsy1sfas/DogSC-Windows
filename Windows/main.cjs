'use strict'
const {
  app,
  clipboard,
  BrowserWindow,
  session,
  ipcMain,
  desktopCapturer,
  globalShortcut,
  screen,
  dialog,
  shell,
} = require('electron')
const path = require('node:path'),
  fs = require('node:fs'),
  fsp = fs.promises,
  { randomUUID } = require('node:crypto')
const { spawn, execFile } = require('node:child_process'),
  { pathToFileURL } = require('node:url'),
  readline = require('node:readline')
const modules = path.join(__dirname, 'bin')
const selfCheck = process.argv.includes('--self-check')
const testing = selfCheck || (!app.isPackaged && process.argv.includes('--qa'))
// Isolated Playwright mode for local regression only. The packaged app
// never accepts this switch. No desktop thumbnails or equipment are read.
const hiddenUI = !app.isPackaged && process.argv.includes('--test-ui-hidden')
if (hiddenUI) {
  app.commandLine.appendSwitch('mute-audio')
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
  dialog.showMessageBoxSync = () => 2
  dialog.showMessageBox = async () => ({ response: 1 })
  dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] })
  dialog.showSaveDialog = async () => ({ canceled: true })
  dialog.showErrorBox = (_, msg) => {
    console.error(msg)
    app.exit(2)
  }
  app.on('browser-window-created', (_, win) => {
    win.webContents.setAudioMuted(true)
    win.on('show', () => {
      win.hide()
      console.error('Noninteractive test attempted a window')
      app.exit(2)
    })
  })
}
if (testing) {
  const dir = selfCheck
    ? fs.mkdtempSync(path.join(app.getPath('temp'), 'DogSC-Check-'))
    : path.join(__dirname, 'qa', process.argv.includes('--long') ? 'long-run' : 'renderer-b3')
  fs.mkdirSync(dir, { recursive: true })
  app.setPath('userData', dir)
}
const processSupport = () => Number(require('os').release().split('.')[2]) >= 20348
const ui = (file) => path.join(__dirname, 'ui', file)
let main,
  note,
  crop,
  capture,
  folder,
  output,
  allowClose = false,
  dirty = false
const files = new Map(),
  choices = new Map()
const send = (...args) => {
  if (main && !main.isDestroyed()) main.webContents.send('event', ...args)
}
const preferences = require('./preferences.cjs')
const videos = () =>
  selfCheck
    ? app.getPath('userData')
    : testing
      ? path.join(__dirname, 'qa')
      : preferences.directory('projects')
const storage = require('./storage.cjs')
const recovery = require('./recovery.cjs')
const recovering = new Map()
let latestCapture = null
const enqueueSave = storage.saves()
let changes = 0
function fileInfo(name) {
  const { filename, stat } = storage.mediaPath(folder, name)
  const id = randomUUID()
  files.set(id, filename)
  return {
    name,
    id,
    url: pathToFileURL(filename).href,
    bytes: stat.size,
    modified: stat.mtimeMs,
    stamp: stat.ctimeMs,
  }
}
async function newProject() {
  let date = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  const before = testing ? '' : preferences.show().prefix
  const p = path.join(
    videos(),
    (before ? before + '-' : '') + date + '-' + randomUUID().slice(0, 6) + '.dogscwin',
  )
  await fsp.mkdir(p, { recursive: true })
  return p
}
async function save(state) {
  if (!folder || capture) throw Error('当前不能保存')
  const destination = folder,
    at = changes
  await enqueueSave(destination, state)
  if (recovering.has(destination)) {
    const orig = recovering.get(destination)
    recovering.delete(destination)
    await fsp
      .writeFile(path.join(orig, 'recovered.json'), JSON.stringify({ name: path.basename(destination) }), {
        flag: 'wx',
      })
      .catch(() => {})
  }
  if (folder === destination && changes === at) dirty = false
  return destination
}
async function openProject(loc) {
  if (!loc) {
    const pick = await dialog.showOpenDialog(main, {
      title: '打开 DogSC Windows 工程文件',
      filters: [{ name: 'Windows.json', extensions: ['json'] }],
    })
    if (pick.canceled) return
    loc = pick.filePaths[0]
  }
  if (path.basename(loc) !== 'Windows.json' || !path.dirname(loc).endsWith('.dogscwin'))
    throw Error('请在 .dogscwin 文件夹中选择 Windows.json')
  const obj = await storage.readProject(path.dirname(loc), async (asset) => {
    const pick = await dialog.showOpenDialog(main, {
      title: '重新连接原素材 · ' + path.basename(asset.label || asset.name),
      filters: [{ name: '原始文件', extensions: [path.extname(asset.name).slice(1)] }],
    })
    return pick.canceled ? null : pick.filePaths[0]
  })
  if (obj.damaged) {
    const choice = await dialog.showMessageBox(main, {
      type: 'warning',
      message: '最新保存的工程读取失败',
      detail: '可以打开上一版。保存恢复版时会保留损坏文件的副本。',
      buttons: ['打开上一版', '取消'],
      cancelId: 1,
    })
    if (choice.response) return
  }
  const old = folder
  folder = path.dirname(loc)
  try {
    const media = obj.state.assets.map((asset) => fileInfo(asset.name))
    dirty = false
    return { state: obj.state, media, folder }
  } catch (err) {
    folder = old
    throw err
  }
}
function contents(w) {
  return w && !w.isDestroyed() ? w.webContents : null
}
function protect(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  return win
}
let modeName = '',
  companion
function rounded(x, y, width, height, r) {
  const rows = [{ x, y: y + r, width, height: height - 2 * r }]
  for (let n = 0; n < r; n++) {
    const inset = Math.round(r - Math.sqrt(r * r - (r - n - 0.5) ** 2))
    for (const row of [n, height - 1 - n])
      rows.push({ x: x + inset, y: y + row, width: width - 2 * inset, height: 1 })
  }
  return rows
}
function setMode(kind) {
  const from = modeName,
    prev = main.getBounds()
  modeName = kind
  if (main.setShape) main.setShape([])
  main.setAlwaysOnTop(false)
  // Do not briefly expose the control bar during full/compact transitions.
  const live = kind === 'record' || kind === 'miniRecord'
  if (!live) main.setContentProtection(false)
  else if (!main.isContentProtected()) main.setContentProtection(true)
  main.setResizable(true)
  main.setMinimumSize(150, 40)
  if (main.isMaximized()) main.unmaximize()
  const { workArea: b } = screen.getDisplayMatching(main.getBounds())
  const [w, h] =
    kind === 'editor'
      ? [Math.min(1500, b.width), Math.min(950, b.height)]
      : kind === 'island'
        ? [358, 98]
        : kind === 'record'
          ? [300, 48]
          : kind === 'miniRecord'
            ? [162, 40]
            : kind === 'quick'
              ? [312, 362]
              : [Math.min(876, b.width), Math.min(626, b.height)]
  main.setBounds({
    x: Math.round(b.x + (b.width - w) / 2),
    y: Math.round(b.y + (['record', 'island'].includes(kind) ? b.height - h - 28 : (b.height - h) / 2)),
    width: w,
    height: h,
  })
  if (['miniRecord', 'record'].includes(kind) && ['miniRecord', 'record'].includes(from))
    main.setPosition(prev.x + (kind === 'miniRecord' ? 14 : -14), prev.y + Math.round((prev.height - h) / 2))
  main.setResizable(kind === 'editor')
  if (kind === 'island')
    main.setShape?.([
      ...rounded(0, 0, w, 56, 14),
      ...rounded(39, 64, 136, 34, 12),
      ...rounded(183, 64, 136, 34, 12),
    ])
  if (['record', 'miniRecord'].includes(kind)) main.setShape?.(rounded(0, 0, w, h, 12))
  if (!testing && !hiddenUI && kind === 'island') main.setAlwaysOnTop(true, 'floating')
  if (kind === 'editor') main.setMinimumSize(Math.min(b.width, 960), Math.min(b.height, 620))
  if (kind === 'record' || kind === 'miniRecord') {
    if (!testing && !hiddenUI) main.setAlwaysOnTop(true, 'floating')
  }
}
function create() {
  main = protect(
    new BrowserWindow({
      icon: app.isPackaged ? ui('app.ico') : undefined,
      title: 'DogSC · Windows 非官方移植',
      show: false,
      skipTaskbar: testing || hiddenUI,
      frame: false,
      backgroundColor: '#fafaf9',
      autoHideMenuBar: true,
      webPreferences: {
        preload: ui('bridge.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        spellcheck: false,
      },
    }),
  )
  setMode(testing ? 'home' : 'island')
  main.loadFile(ui('index.html'), testing ? { search: '?qa' } : {})
  main.on('ready-to-show', () => {
    if (!testing && !hiddenUI) main.show()
    else main.webContents.setAudioMuted(true)
  })
  main.on('close', (e) => {
    if (allowClose) return
    if (capture) {
      e.preventDefault()
      send('stop')
      return
    }
    if (output) {
      e.preventDefault()
      send('error', '请先完成或取消导出')
      return
    }
    if (dirty) {
      e.preventDefault()
      const choice = dialog.showMessageBoxSync(main, {
        type: 'question',
        message: '要保存当前修改吗？',
        buttons: ['保存并退出', '取消', '放弃修改'],
        defaultId: 0,
        cancelId: 1,
      })
      if (choice === 0) send('saveQuit')
      if (choice === 2) {
        allowClose = true
        main.close()
      }
    }
  })
  if (process.argv.includes('--recorder-companion')) {
    process.on('message', (message) => {
      if (message !== 'toggle-island' || capture || output) return
      if (modeName === 'island' && main.isVisible()) main.hide()
      else {
        main.show()
        main.focus()
      }
    })
    process.on('disconnect', () => {
      if (modeName === 'island' && !capture && !output) main.close()
    })
  }
  main.on('closed', () => {
    if (companion?.connected) companion.disconnect()
    mcp.close()
    motion.close()
    note?.destroy()
    crop?.destroy()
    app.quit()
  })
  main.webContents.on('render-process-gone', () => {
    capture?.stdin.end('q')
    app.exit(1)
  })
  if (selfCheck) {
    const timeout = setTimeout(() => app.exit(7), 120000)
    main.webContents.once('did-finish-load', async () => {
      try {
        const result = await main.webContents.executeJavaScript("import('./self-check.mjs').then(x=>x.run())")
        if (main.isVisible() || !result || !result.valid) throw Error('自检失败')
        console.log(JSON.stringify(result))
        clearTimeout(timeout)
        app.exit(0)
      } catch (e) {
        console.error(e.message)
        app.exit(1)
      }
    })
  } else if (testing)
    require('./tests/run.cjs')({
      main,
      app,
      send,
      startFolder: async () => (folder = await newProject()),
      videos,
      openProject,
      startCapture,
      command,
      fileInfo,
      folder: () => folder,
      setMode,
      calls,
    })
}
function toggleNote() {
  if (contents(note)) {
    note.close()
    return
  }
  note = protect(
    new BrowserWindow({
      show: !hiddenUI && !testing,
      skipTaskbar: hiddenUI || testing,
      width: 460,
      height: 264,
      minWidth: 260,
      minHeight: 150,
      alwaysOnTop: !hiddenUI && !testing,
      autoHideMenuBar: true,
      title: 'DogSC · 悬浮备忘录',
      webPreferences: { sandbox: true, backgroundThrottling: false },
    }),
  )
  note.setContentProtection(true)
  note.loadFile(ui('note.html'))
  note.on('closed', () => (note = null))
}
function area(display) {
  if (hiddenUI) return null
  return new Promise((resolve) => {
    if (crop) return resolve(null)
    let answer = null
    main.hide()
    const o = (crop = protect(
      new BrowserWindow({
        ...display.bounds,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        enableLargerThanScreen: true,
        resizable: false,
        webPreferences: { sandbox: true, preload: ui('bridge.cjs') },
      }),
    ))
    function done(e, r) {
      if (e.sender !== o.webContents) return
      answer = r
      o.close()
    }
    ipcMain.on('area', done)
    o.on('closed', () => {
      ipcMain.off('area', done)
      crop = null
      main.show()
      resolve(answer)
    })
    o.loadFile(ui('area.html'))
  })
}
async function targets(kind) {
  if (hiddenUI)
    return [
      {
        key: 'no-desktop',
        width: 960,
        height: 540,
        thumb: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
        name: 'Offline fixture',
      },
    ]
  const windows = kind === 'window'
  choices.clear()
  const sources = await desktopCapturer.getSources({
    types: [windows ? 'window' : 'screen'],
    thumbnailSize: { width: 320, height: 192 },
    fetchWindowIcons: false,
  })
  const ids = [main, note].filter(Boolean).map((w) => w.getNativeWindowHandle().readUInt32LE())
  const rows = []
  for (const s of sources) {
    const hwnd = windows ? Number(s.id.split(':')[1]) : 0
    if (windows && (!hwnd || ids.includes(hwnd))) continue
    const display = windows ? null : screen.getAllDisplays().find((d) => String(d.id) === s.display_id)
    if (!windows && !display) continue
    const key = randomUUID()
    choices.set(key, { hwnd, display })
    rows.push({
      key,
      name: s.name,
      thumb: s.thumbnail.toDataURL(),
      width: display ? Math.round(display.size.width * display.scaleFactor) : 0,
      height: display ? Math.round(display.size.height * display.scaleFactor) : 0,
    })
  }
  return rows
}
function captureFailure(error) {
  const reason = error.match(/\[([\w-]+)\]/)?.[1]
  const advice = {
    source: '所选窗口已关闭、最小化或不可捕获。请恢复窗口，再刷新并选择来源。',
    bounds: '录制区域已超出当前画面。请重新选择范围。',
    desktop: '无法在桌面图标上方建立隐私背景，已取消录制。',
    D3D11: '无法启动 D3D11 设备。请检查显卡驱动。',
    'video-processor': '显卡无法转换当前画幅，请尝试较小的区域。',
    HEVC: '此设备无法用 HEVC 录制当前画幅，请改用 H.264。',
    H264: '无法启动 H.264 编码，请检查系统媒体组件或缩小录制区域。',
    'system-audio': '所选系统声音输出不可用。未切换到其他来源。',
    microphone: '麦克风不可用。请检查设备和 Windows 麦克风授权，未改录其他设备。',
    frames: '没有收到有效画面，请恢复录制窗口后重试。',
    resize: '窗口变更尺寸时视频设备无法重建。可尝试从最近的工程片段恢复。',
    finalize: '写入未完成，请检查空间。已保留原始录制文件。',
  }
  return (advice[reason] || '录制失败，请检查窗口、音频设备与编码设置。') + ' ' + error.trim().slice(0, 200)
}
function command(op) {
  if (!capture || !['p', 'r', 'm', 'q', 's', 'u'].includes(op)) return
  if (capture.stdin.writable) capture.stdin.write(op)
}
async function startCapture(o, qaTarget) {
  if (hiddenUI) throw Error('No desktop capture in an isolated UI test')
  if (capture || output) throw Error('已在录制或导出')
  const target = qaTarget || choices.get(o.key)
  if (!target) throw Error('请重新选择窗口或显示器')
  const { hwnd, display } = target
  const p = display
    ? screen.dipToScreenPoint({ x: display.bounds.x + 10, y: display.bounds.y + 10 })
    : { x: 0, y: 0 }
  if (o.onlyApp && (!hwnd || !processSupport())) throw Error('本系统不支持应用音频。没有切换到全局录音。')
  if (!hwnd && !display && !qaTarget?.compositorFixture) throw Error('所选来源已不可用，请刷新录制来源。')
  let rect = o.rect || [0, 0, 0, 0]
  if (display && o.hideBar) {
    const b = display.bounds,
      r = display.workArea,
      f = display.scaleFactor
    rect = [
      Math.round((r.x - b.x) * f),
      Math.round((r.y - b.y) * f),
      Math.floor(r.width * f) & ~1,
      Math.floor(r.height * f) & ~1,
    ]
  }
  if (rect.length !== 4 || !rect.every((x) => Number.isInteger(x) && x >= 0 && x < 65536))
    throw Error('选区无效')
  let encoder = ''
  if (o.prores) {
    encoder = (process.env.PATH || '')
      .split(';')
      .filter((p) => path.isAbsolute(p) && path.normalize(p) !== process.cwd())
      .map((p) => path.join(p, 'ffmpeg.exe'))
      .find((p) => fs.existsSync(p) && fs.statSync(p).isFile())
    if (!encoder) throw Error('ProRes 需安装 FFmpeg 并将其添加至 PATH。未启动录制。')
  }
  const args = [
    hwnd,
    p.x,
    p.y,
    ...rect,
    o.fps === 60 ? 60 : 30,
    o.system ? (o.onlyApp ? 2 : 1) : 0,
    +!!o.mic,
    +!!o.hevc,
    o.systemDevice || '',
    o.micDevice || '',
    main.getNativeWindowHandle().readUInt32LE(),
    Math.max(0, Math.min(2, Number(o.quality ?? 1))),
    +(hwnd && o.hevc && o.saveSpace ? 1 : 0),
    encoder,
  ]
  const dest = await newProject()
  let backdrop
  if (o.hideIcons && display) {
    backdrop = protect(
      new BrowserWindow({
        ...display.bounds,
        enableLargerThanScreen: true,
        show: false,
        frame: false,
        focusable: false,
        skipTaskbar: true,
        resizable: false,
        backgroundColor: '#182841',
        webPreferences: { sandbox: true },
      }),
    )
    backdrop.setIgnoreMouseEvents(true)
    try {
      await backdrop.loadFile(ui('backdrop.html'))
    } catch (error) {
      backdrop.destroy()
      throw error
    }
    // The native side shows the cover only after it is placed immediately
    // behind the application windows and above Explorer's desktop view.
    args.push(backdrop.getNativeWindowHandle().readUInt32LE())
  }
  if (args.length === 17) args.push(0)
  args.push(o.keyHints === true ? 1 : 0, display && o.hideBar ? 1 : 0, o.softwareAVC === true ? 1 : 0)
  if (!testing) {
    setMode('record')
    if (display && (!main.isContentProtected() || (contents(note) && !note.isContentProtected()))) {
      backdrop?.destroy()
      setMode('home')
      throw Error('无法隐藏录制控制条或提词器，请检查窗口保护设置。未开始录制。')
    }
  }
  const fixture = testing && !app.isPackaged && qaTarget?.compositorFixture === true
  const exe = fixture
    ? path.join(__dirname, 'build', 'visual-fixture.exe')
    : path.join(modules, 'DogCapture.exe')
  const launchArgs = fixture
    ? [0, 0, 0, ...rect, o.fps === 60 ? 60 : 30, 0, 0, +!!o.hevc, '', '', 0, 1, 0, encoder]
    : args
  const child = (capture = spawn(exe, launchArgs, {
    cwd: dest,
    windowsHide: true,
  }))
  const result = { path: dest, prores: !!encoder }
  const journal = fsp
    .writeFile(
      path.join(dest, 'recording.json'),
      JSON.stringify({ v: 1, pid: child.pid, fps: o.fps === 60 ? 60 : 30 }),
      { flag: 'wx' },
    )
    .catch(() => send('warning', '恢复记录未写入，请检查磁盘空间'))
  let error = '',
    ready = false
  child.stderr.on('data', (b) => (error += b.toString()))
  child.stdin.on('error', () => {})
  child.on('error', (e) => (error = e.message))
  const lines = readline.createInterface({ input: child.stdout })
  lines.on('line', (line) => {
    const [key, a, b] = line.split(' ')
    if (key === 'ready') {
      ready = true
      result.w = +a
      result.h = +b
      send('ready', [+a, +b])
    }
    if (key === 'avc') {
      const fields = line.split(' ').slice(1).map(Number)
      result.avc = {
        gop: fields[0],
        rateMode: fields[1],
        mean: fields[2],
        force: !!fields[3],
        target: fields[4] || 110000000,
        software: !!o.softwareAVC,
      }
    }
    if (key === 'overloaded') result.overloaded = true
    if (key === 'sync' && ready) (result.sync ??= []).push({ time: +a, paused: !!+b })
    if (key === 'resize' && ready) result.resized = true
    if (key === 'sourceLost') result.sourceLost = true
    if (key === 'audioLost') result.audioLost = true
    if (key === 'masterFailed') result.masterFailed = true
    if (key === 'done') {
      result.frames = +a
      result.fps = +b
    }
  })
  if (!testing)
    for (const [key, op] of [
      ['Control+Alt+M', 'mark'],
      ['Control+Alt+S', 'stop'],
      ['Control+Alt+P', 'pause'],
    ]) {
      if (!globalShortcut.register(key, () => send(op))) send('warning', '快捷键已占用 ' + key)
    }
  child.on('close', async (code) => {
    if (backdrop && !backdrop.isDestroyed()) backdrop.destroy()
    globalShortcut.unregisterAll()
    capture = null
    if (!testing) setMode('home')
    try {
      if (code !== 0 || !result.frames) throw Error(captureFailure(error))
      folder = dest
      latestCapture = dest
      result.media = ['screen.mp4', 'system.wav', 'mic.wav']
        .filter((n) => fs.existsSync(path.join(dest, n)))
        .map(fileInfo)
      result.events = (await fsp.readFile(path.join(dest, 'events.csv'), 'utf8'))
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => l.split(',').map(Number))
      if (result.avc) {
        result.health = await require('./recording-health.cjs')
          .checkAVC(path.join(dest, 'screen.mp4'), result.frames / result.fps, result.avc.target)
          .catch(() => null)
      }
      send('finished', result)
    } catch (e) {
      send('captureError', e.message)
    }
  })
}
function plan(request) {
  return new Promise((resolve, reject) => {
    const proc = spawn(path.join(modules, 'DogPlanner.exe'), [], { windowsHide: true })
    const chunks = []
    let error = ''
    proc.stdout.on('data', (c) => chunks.push(c))
    proc.stderr.on('data', (b) => (error += b))
    proc.on('error', reject)
    proc.stdin.on('error', () => {})
    proc.once('close', (code) => {
      if (code !== 0) return reject(Error('运镜计算失败 ' + code + ' ' + error.slice(0, 160)))
      try {
        const buf = Buffer.concat(chunks),
          i = buf.indexOf(10),
          head = JSON.parse(buf.subarray(0, i).toString('utf8'))
        if (buf.length - i - 1 !== head.count * 32) throw Error('运镜采样数据不完整')
        resolve({
          ...head,
          rows: new Float32Array(buf.buffer.slice(buf.byteOffset + i + 1, buf.byteOffset + buf.length)),
        })
      } catch (e) {
        reject(e)
      }
    })
    proc.stdin.end(JSON.stringify(request))
  })
}
async function beginOutput(ext) {
  if (output || !['mp4', 'm4a', 'srt'].includes(ext)) throw Error('导出参数错误')
  const name = 'DogSC-' + Date.now() + '.' + ext
  const picked = testing
    ? { filePath: path.join(videos(), name) }
    : await dialog.showSaveDialog(main, {
        title: '导出',
        defaultPath: path.join(preferences.directory('exports'), name),
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      })
  if (picked.canceled) return false
  const protectedPaths = [...files.values()]
  if (folder)
    protectedPaths.push(
      storage.manifest(folder),
      storage.previous(folder),
      path.join(folder, 'events.csv'),
      path.join(folder, 'screen-master.mov'),
    )
  output = await storage.startOutput(picked.filePath, ext, protectedPaths)
  return true
}
async function finishOutput(ok) {
  if (!output) return
  try {
    return await storage.finish(output, ok)
  } finally {
    output = null
  }
}
async function read(id, a, b) {
  if (
    !files.has(id) ||
    !Number.isSafeInteger(a) ||
    !Number.isSafeInteger(b) ||
    a < 0 ||
    b <= a ||
    b - a > 128 * 1024 * 1024
  )
    throw Error('无效的素材范围')
  const f = await fsp.open(files.get(id), 'r')
  try {
    const data = Buffer.alloc(b - a)
    const { bytesRead } = await f.read(data, 0, data.length, a)
    if (bytesRead !== data.length) throw Error('素材读取不完整')
    return data
  } finally {
    await f.close()
  }
}
async function addMedia(kind) {
  const exts = {
    video: ['mp4', 'mov', 'webm'],
    wallpaper: ['png', 'jpg', 'jpeg', 'webp'],
    music: ['wav', 'mp3', 'm4a', 'ogg', 'flac'],
    image: ['png', 'jpg', 'jpeg', 'gif', 'webp'],
    srt: ['srt'],
  }
  if (!Object.hasOwn(exts, kind)) throw Error('格式错误')
  const options = { filters: [{ name: '导入素材', extensions: exts[kind] }] }
  if (kind === 'wallpaper') {
    options.title = '选择 Windows 壁纸'
    const dir = path.join(process.env.SystemRoot || 'C:\\Windows', 'Web', 'Wallpaper')
    if (fs.existsSync(dir)) options.defaultPath = dir
  }
  const d = await dialog.showOpenDialog(main, options)
  if (d.canceled) return
  const src = d.filePaths[0],
    ext = path.extname(src).toLowerCase()
  if (!exts[kind].includes(ext.slice(1))) throw Error('文件类型不匹配')
  if (kind === 'srt') return fsp.readFile(src, 'utf8')
  if (!folder) folder = await newProject()
  const filename = randomUUID() + ext
  await fsp.copyFile(src, path.join(folder, filename), fs.constants.COPYFILE_EXCL)
  return { ...fileInfo(filename), label: path.basename(src) }
}
const exchange = require('./exchange.cjs')
async function macImport() {
  const pick = await dialog.showOpenDialog(main, {
    title: '选取 .dogscproject 文件夹中的 project.json',
    filters: [{ name: 'project.json', extensions: ['json'] }],
  })
  if (pick.canceled) return
  const ok = await dialog.showMessageBox(main, {
    type: 'info',
    message: '以副本打开 Mac 工程',
    detail:
      '将复制主轨、相机和麦克风素材，转换切点、标记、缩放与字幕。部分特效、独立音轨和素材库不会带入。请逐帧检查遮挡区域。原工程不会修改。',
    buttons: ['转换副本', '取消'],
    cancelId: 1,
  })
  if (ok.response) return
  const dest = await newProject()
  const { mac, assets } = await exchange.readMac(pick.filePaths[0], dest)
  folder = dest
  return {
    mac,
    assets,
    files: assets.flatMap((a) => [a.screen, a.camera, a.mic].filter(Boolean).map(fileInfo)),
  }
}
async function macExport(state) {
  const ok = await dialog.showMessageBox(main, {
    type: 'info',
    message: '导出 Mac 工程交换副本（实验）',
    detail:
      '仅保留 MP4 或 MOV 主轨、切点、标记、字幕、部分遮挡与手动缩放。自动运镜、叠加素材和其他特效可能变化或缺失。该功能尚未通过 Mac 真机验证，原 Windows 工程会保留。',
    buttons: ['继续', '取消'],
    cancelId: 1,
  })
  if (ok.response) return
  const pick = await dialog.showOpenDialog(main, {
    title: '选择存放新副本的文件夹',
    properties: ['openDirectory'],
  })
  if (pick.canceled) return
  return exchange.toMac(state, folder, path.join(pick.filePaths[0], 'DogSC-' + Date.now() + '.dogscproject'))
}
const motion = require('./motion.cjs')
const mcp = require('./mcp.cjs').bridge(send)
async function recoveryList() {
  return recovery.pending(videos())
}
async function recoverProject(name) {
  if (capture || output || !(await recoveryList()).some((x) => x.name === name))
    throw Error('找不到已停止的录制')
  const orig = path.join(videos(), name),
    dest = await newProject()
  const r = await recovery.recover(orig, dest)
  folder = dest
  recovering.set(dest, orig)
  return { ...r, media: r.media.map(fileInfo) }
}
async function importRecording() {
  const pick = await dialog.showOpenDialog(main, {
    title: '从 Windows 工程导入录屏',
    filters: [{ name: 'Windows.json', extensions: ['json'] }],
  })
  if (pick.canceled) return
  const source = path.dirname(pick.filePaths[0])
  if (path.basename(pick.filePaths[0]) !== 'Windows.json' || !source.endsWith('.dogscwin'))
    throw Error('请选择有效的 Windows 工程文件')
  const { state } = await storage.readProject(source)
  const mapping = new Map(),
    assets = []
  for (const a of state.assets) {
    const original = storage.mediaPath(source, a.name).filename
    const name = randomUUID() + path.extname(original)
    await fsp.copyFile(original, path.join(folder, name), fs.constants.COPYFILE_EXCL)
    mapping.set(a.name, name)
    assets.push(fileInfo(name))
  }
  for (const a of state.assets)
    for (const key of ['name', 'camera', 'system', 'mic']) if (a[key]) a[key] = mapping.get(a[key])
  for (const c of state.clips) {
    c.asset = mapping.get(c.asset)
    c.id = randomUUID()
  }
  for (const c of [...state.captions, ...state.overlays]) {
    if (c.asset) c.asset = mapping.get(c.asset)
    c.id = randomUUID()
  }
  return { state, assets }
}
async function pickAssets() {
  const pick = await dialog.showOpenDialog(main, {
    title: '选择导入素材',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: '视频、声音、图片',
        extensions: [
          'mp4',
          'mov',
          'webm',
          'm4a',
          'wav',
          'ogg',
          'mp3',
          'flac',
          'png',
          'jpg',
          'jpeg',
          'webp',
          'gif',
        ],
      },
    ],
  })
  if (pick.canceled || !folder) return []
  const chosen = []
  for (const src of pick.filePaths) {
    const ext = path.extname(src).toLowerCase(),
      name = randomUUID() + ext
    const kind = /^\.(png|jpg|jpeg|webp|gif)$/.test(ext)
      ? 'image'
      : /^\.(mp4|mov|webm)$/.test(ext)
        ? 'video'
        : /^\.(wav|m4a|mp3|flac|ogg)$/.test(ext)
          ? 'music'
          : null
    if (!kind) throw Error('不是有效的媒体类型')
    await fsp.copyFile(src, path.join(folder, name), fs.constants.COPYFILE_EXCL)
    chosen.push({ ...fileInfo(name), kind, label: path.basename(src) })
  }
  return chosen
}
const checkUpdates = require('./updater.cjs').install({
  main: () => main,
  idle: () =>
    !capture &&
    !output &&
    !crop &&
    !main.isDestroyed() &&
    ['island', 'home', 'editor', 'quick'].includes(modeName),
  send,
  dialog,
  shell,
  app,
  version: app.getVersion(),
})
const calls = {
  checkUpdates,
  ...require('./vault.cjs')(app.getPath('userData'), () => folder),
  projectFile: async (name, action) => {
    if (
      !folder ||
      typeof name !== 'string' ||
      !/\.(mp4|webm|m4a|wav|mp3|ogg|flac|weba|mov|png|jpg|jpeg|gif|webp)$/i.test(name)
    )
      throw Error('请选择当前工程的媒体文件')
    const { filename } = storage.mediaPath(folder, name)
    if (![...files.values()].includes(filename)) throw Error('当前工程未载入该素材')
    if (action === 'show') shell.showItemInFolder(filename)
    if (action === 'copy') clipboard.writeText(filename)
    if (action === 'open') {
      const message = await shell.openPath(filename)
      if (message) throw Error('无法打开该类型文件')
    }
  },
  releasePage: () => shell.openExternal('https://github.com/fsy1sfas/DogSC-Windows/releases'),
  processSupport,
  another: () => {
    if (hiddenUI) return
    if (companion?.connected) {
      companion.send('toggle-island')
      return
    }
    const argv = app.isPackaged ? [] : [__dirname]
    const child = (companion = spawn(process.execPath, [...argv, '--recorder-companion'], {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    }))
    child.on('exit', () => {
      if (companion === child) companion = null
    })
    child.on('error', () => send('error', '无法启动录制条'))
  },
  quick: () => setMode('quick'),
  compactLive: (small) => {
    if (modeName === 'record' || modeName === 'miniRecord') setMode(small ? 'miniRecord' : 'record')
  },
  fetchAsset: async (kind, args) => {
    const base = folder
    const item = await require('./downloads.cjs').download(base, kind, args)
    if (base !== folder) throw Error('工程已切换')
    return { ...fileInfo(item.name), ...item }
  },
  pickAssets,
  motionPrepare: motion.prepare,
  motionPreview: motion.preview,
  sourceConsent: async () =>
    !(
      await dialog.showMessageBox(main, {
        type: 'question',
        message: '允许此次助手读取原始画面？',
        detail: '将分享 2 至 9 张原始帧，未应用任何遮挡、裁剪或字幕。画面可能含有隐私信息。',
        buttons: ['允许本次', '取消'],
        defaultId: 1,
        cancelId: 1,
      })
    ).response,
  snapshotConsent: async () =>
    !(
      await dialog.showMessageBox(main, {
        type: 'question',
        message: '允许本次 MCP 客户端读取画面？',
        detail: '本次画布快照或动效预览可能包含隐私信息。',
        buttons: ['允许本次', '取消'],
        defaultId: 1,
        cancelId: 1,
      })
    ).response,
  templateConsent: async () =>
    !(
      await dialog.showMessageBox(main, {
        type: 'question',
        message: '打开此工程中保存的 HTML 模板？',
        detail: '代码将运行在隔离窗口中。只打开可信模板。',
        buttons: ['继续', '取消'],
        defaultId: 1,
        cancelId: 1,
      })
    ).response,
  narrate: (text) =>
    new Promise((resolve, reject) => {
      if (!folder || typeof text !== 'string' || text.trim().length < 1 || text.length > 1600)
        return reject(Error('无效的旁白'))
      const home = folder,
        name = randomUUID() + '.wav'
      const task = spawn(path.join(modules, 'DogSpeech.exe'), ['narrate', path.join(home, name)], {
        windowsHide: true,
        timeout: 90000,
      })
      task.on('error', reject)
      task.stdin.on('error', () => {})
      task.stdin.end(text, 'utf8')
      task.on('close', (code) => {
        try {
          if (code || home !== folder) throw Error('本地旁白合成失败，请检查 Windows 语音包')
          resolve({ ...fileInfo(name), label: '合成旁白' })
        } catch (e) {
          reject(e)
        }
      })
    }),
  interactionBank: async (name) => {
    if (['push.soft', 'slide.soft'].includes(name))
      return new Promise((resolve, reject) => {
        execFile(
          path.join(modules, 'DogUtilities.exe'),
          ['sample', name],
          { windowsHide: true, encoding: 'buffer' },
          (err, bytes) => (err ? reject(err) : resolve(bytes)),
        )
      })
    if (
      ![
        'BassPush',
        'BassReturn',
        'FeltKeys',
        'Walnut',
        'Laptop',
        'Typewriter',
        'QuietSwitch',
        'CrispSwitch',
        'Trackpad',
      ].includes(name)
    )
      throw Error('未知音色')
    return fsp.readFile(
      path.join(
        __dirname,
        '../Resources/Support/Soundtrack',
        name === 'FeltKeys' ? '' : 'Interaction',
        name + '.pcm',
      ),
    )
  },
  synth: (events) =>
    new Promise((resolve, reject) => {
      if (!folder || !Array.isArray(events) || events.length > 256) return reject(Error('音效参数无效'))
      const base = folder,
        name = randomUUID() + '.wav'
      const child = spawn(path.join(modules, 'DogUtilities.exe'), ['sound', path.join(base, name)], {
        windowsHide: true,
        timeout: 30000,
      })
      child.on('error', reject)
      child.stdin.on('error', () => {})
      child.stdin.end(JSON.stringify(events))
      child.on('close', (code) => {
        try {
          if (code !== 0 || folder !== base) throw Error('生成音效失败')
          resolve(fileInfo(name))
        } catch (e) {
          reject(e)
        }
      })
    }),
  refreshLocale: (editing) => {
    setTimeout(() => {
      if (!editing) setMode('island')
      main.webContents.reload()
    }, 40)
  },
  resume: () => (folder ? openProject(path.join(folder, 'Windows.json')) : null),
  trashRecording: async () => {
    if (
      capture ||
      !folder ||
      latestCapture !== folder ||
      !folder.endsWith('.dogscwin') ||
      path.dirname(folder) !== videos()
    )
      throw Error('仅能删除刚刚完成的录屏')
    const check = await fsp.lstat(folder)
    if (!check.isDirectory() || check.isSymbolicLink()) throw Error('工程目录发生变化')
    await shell.trashItem(folder)
    latestCapture = null
  },
  autoZoom: preferences.autoZoom,
  paths: preferences.show,
  changePath: (key, reset) => preferences.select(main, key, reset),
  prefix: preferences.prefix,
  cliStatus: () =>
    ['codex', 'claude', 'agy'].map(
      (k) => k + (require('./assistant.cjs').executable(k) ? ' 已发现' : ' 未发现'),
    ),
  favorite: (id, label) => {
    if (!files.has(id)) throw Error('素材不可用')
    return preferences.favorite(files.get(id), label)
  },
  favorites: preferences.favorites,
  restoreFavorite: async (name) => ({
    ...fileInfo(await preferences.fromLibrary(folder, name)),
    label: name,
  }),
  importRecording,
  pastePng: async () => {
    const image = clipboard.readImage()
    if (!folder || image.isEmpty()) return
    const name = randomUUID() + '.png'
    await fsp.writeFile(path.join(folder, name), image.toPNG(), { flag: 'wx' })
    return { ...fileInfo(name), label: '剪贴板图片' }
  },
  recoveryList,
  recoverProject,
  timeline: (request) => exchange.swift('--timeline', request),
  mcpOpen: () => mcp.open(),
  mcpClose: () => mcp.close(),
  mcpAnswer: (key, result) => mcp.answer(key, result),
  motionOpen: () => motion.open(main),
  motionFrame: motion.frame,
  motionClose: motion.close,
  home: () => setMode('home'),
  island: () => setMode('island'),
  devices: () =>
    new Promise((resolve, reject) =>
      execFile(path.join(modules, 'DogCapture.exe'), ['--devices'], { windowsHide: true }, (e, out) =>
        e
          ? reject(e)
          : resolve(
              out
                .split(/\r?\n/)
                .filter(Boolean)
                .map((l) => l.split('\t')),
            ),
      ),
    ),
  propose: require('./assistant.cjs').propose,
  macImport,
  macExport,
  convertMac: (model, assets, p) => exchange.intoWindows(model, assets, p),
  speech: (bytes) =>
    new Promise((resolve, reject) => {
      const child = spawn(path.join(modules, 'DogSpeech.exe'), [], { windowsHide: true, timeout: 150000 })
      let out = '',
        err = ''
      child.stdout.setEncoding('utf8').on('data', (part) => (out += part))
      child.stderr.setEncoding('utf8').on('data', (part) => (err += part))
      child.on('error', reject)
      child.stdin.on('error', () => {})
      child.stdin.end(bytes)
      child.on('close', (code) => {
        try {
          if (code !== 0) throw Error(err || '语音识别已停止')
          resolve(JSON.parse(out))
        } catch (e) {
          reject(e)
        }
      })
    }),
  solo: async () => {
    folder = await newProject()
    latestCapture = folder
    setMode('record')
  },
  soloEnd: () => setMode('home'),
  targets,
  area: (key) => area(choices.get(key).display),
  capture: (o) => startCapture(o),
  command,
  plan,
  read,
  save,
  open: () => openProject(),
  addMedia,
  dirty: () => {
    changes++
    dirty = true
  },
  new: () => {
    mcp.close()
    folder = null
    files.clear()
    dirty = false
    setMode('home')
  },
  editor: () => setMode('editor'),
  note: toggleNote,
  close: () => main.close(),
  mini: () => main.minimize(),
  maximize: () => (main.isMaximized() ? main.unmaximize() : main.maximize()),
  folder: () => folder && shell.openPath(folder),
  upstream: () => shell.openExternal('https://github.com/laogou717/dogsc'),
  beginOutput,
  finishOutput,
  write: async (pos, data) => {
    if (!output || !Number.isSafeInteger(pos) || pos < 0) throw Error('没有选定输出文件')
    const r = await output.handle.write(data, 0, data.byteLength, pos)
    if (r.bytesWritten !== data.byteLength) throw Error('写入失败，请检查磁盘空间')
  },
  voiceTake: async (data) => {
    if (!folder || !(data instanceof Uint8Array) || data.byteLength > 512 * 1024 * 1024)
      throw Error('旁白录制无效')
    const n = randomUUID() + '.weba'
    await fsp.writeFile(path.join(folder, n), data, { flag: 'wx' })
    return fileInfo(n)
  },
  cam: async (data) => {
    if (!folder) folder = await newProject()
    const n = randomUUID() + '.webm'
    await fsp.writeFile(path.join(folder, n), data, { flag: 'wx' })
    return fileInfo(n)
  },
  recent: async () => {
    const root = videos()
    await fsp.mkdir(root, { recursive: true })
    return (await fsp.readdir(root))
      .filter((n) => n.endsWith('.dogscwin') && fs.existsSync(path.join(root, n, 'Windows.json')))
      .sort()
      .reverse()
      .slice(0, 15)
  },
  recentOpen: (n) => {
    if (path.basename(n) !== n) throw Error('路径无效')
    return openProject(path.join(videos(), n, 'Windows.json'))
  },
}
ipcMain.handle('action', (e, key, ...args) => {
  if (
    e.sender !== contents(main) ||
    e.senderFrame !== main.webContents.mainFrame ||
    !Object.hasOwn(calls, key)
  )
    throw Error('请求未获授权')
  return calls[key](...args)
})
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, perm, done, info) =>
    done(
      !selfCheck &&
        !hiddenUI &&
        !testing &&
        wc === contents(main) &&
        perm === 'media' &&
        info.mediaTypes.every((x) => ['video', 'audio'].includes(x)),
    ),
  )
  session.defaultSession.setPermissionCheckHandler(
    (wc, perm) => !selfCheck && !hiddenUI && !testing && wc === contents(main) && perm === 'media',
  )
  create()
})
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  capture?.stdin.end('q')
})
