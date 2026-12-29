'use strict'
const { dialog } = require('electron')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  cp = require('node:child_process')
const delay = (n) => new Promise((r) => setTimeout(r, n))
const ff = (...args) =>
  cp.execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', ...args], {
    windowsHide: true,
    maxBuffer: 24000000,
  })
const pass = (id, text) => console.log('CHECK', id, text)
module.exports = async ({ main, js, until, evaluate, calls, setMode, openProject, file, screenshot }) => {
  const base = path.dirname(file)
  const original = dialog.showOpenDialog
  const w = path.join(base, 'synthetic.png'),
    v = path.join(base, 'strip.mp4')
  ff('-f', 'lavfi', '-i', 'color=c=green:s=320x180:d=1', '-frames:v', '1', w)
  ff(
    '-f',
    'lavfi',
    '-i',
    'color=red:s=320x180:r=30:d=0.4',
    '-f',
    'lavfi',
    '-i',
    'color=blue:s=320x180:r=30:d=0.4',
    '-filter_complex',
    '[0:v][1:v]concat=n=2:v=1:a=0',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    v,
  )
  let picked = 0
  dialog.showOpenDialog = async (parent, options) => {
    assert(options.filters.length)
    if (!picked) assert(options.defaultPath.endsWith('Web\\Wallpaper'))
    picked++
    return { filePaths: [picked === 1 ? w : v] }
  }
  const result = await evaluate(wallpaper)
  dialog.showOpenDialog = original
  assert.equal(picked, 2)
  const pixels = ff(
    '-i',
    result.dst,
    '-vf',
    'crop=16:16:0:0,scale=1:1',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    'pipe:1',
  )
  for (const n of [3, 15, 27, 39]) assert(pixels[3 * n + (n % 24 < 12 ? 0 : 2)] > 155, 'wallpaper loop ' + n)
  pass(
    'VIS-13',
    '从 Windows 壁纸选择器导入合成 PNG，切换网格、动态流光、视频，抽查导出两次循环的四帧红蓝角标，换回静态图无旧帧',
  )
  const diag = {}
  const profile = await js("localStorage.defaults||'{}'")
  try {
    await main.webContents.debugger.attach('1.3')
    await main.webContents.debugger.sendCommand('Accessibility.enable')
    for (const lang of ['en', 'zh']) {
      await js(
        "localStorage.defaults=JSON.stringify({...JSON.parse(localStorage.defaults||'{}'),language:'" +
          lang +
          "',reduce:true})",
      )
      const loaded = new Promise((r) => main.webContents.once('did-finish-load', r))
      main.webContents.reload()
      await loaded
      await until('!!window.qa')
      const d = (diag[lang] = {})
      const check = async (key) => {
        await delay(170)
        const readings = await evaluate(measure)
        const tree = await main.webContents.debugger.sendCommand('Accessibility.getFullAXTree')
        readings.blank = tree.nodes
          .filter(
            (x) =>
              !x.ignored &&
              ['button', 'textbox', 'slider', 'checkbox', 'combobox', 'spinbutton'].includes(x.role?.value) &&
              !x.name?.value,
          )
          .map((x) => x.role.value)
        readings.focusables = tree.nodes.filter(
          (x) => !x.ignored && x.properties?.some((p) => p.name === 'focusable' && p.value?.value),
        ).length
        d[key] = readings
      }
      setMode('island')
      await js("qa.show('island');qa.roll(0)")
      await check('island')
      await js("document.getElementById('options').click()")
      await until("!!document.getElementById('qClose')")
      await check('quick')
      await js("document.getElementById('qClose').click()")
      await until("!document.getElementById('island').hidden")
      setMode('home')
      await until('innerWidth>=800')
      await js("qa.show('home');document.querySelector('[data-tab=window]').click()")
      await until("document.querySelectorAll('.target').length===3")
      await check('home')
      await js("document.getElementById('optionsEditor').click()")
      await until("document.getElementById('modal').open")
      await check('settings')
      await js("document.getElementById('exitSettings').click()")
      const data = await openProject(file)
      await js('qa.loadProject(' + JSON.stringify(data) + ')')
      main.setSize(1024, 680)
      await until('innerWidth>=960&&innerWidth<=1024')
      await js(
        "qa.state.select(null);document.querySelectorAll('#inspector details').forEach(el=>el.open=true)",
      )
      await check('workspace')
      const access = await evaluate(testFocus)
      assert(access, 'keyboard focus did not follow timeline or pane splitter')
      await js('qa.state.select(null)')
      await js("document.querySelector('[data-page=AI]').click()")
      await check('assistant')
      await js("document.getElementById('export').click()")
      await check('export')
      await js("document.getElementById('cancel').click();document.getElementById('keys').click()")
      await check('keys')
      await js("document.getElementById('editKeys').click()")
      await check('bindings')
      await js("document.getElementById('cancelMap').click()")
      if (lang === 'en' && process.argv.includes('--screenshots')) await screenshot('audit-en')
    }
  } finally {
    await js('localStorage.defaults=' + JSON.stringify(profile))
    main.webContents.debugger.detach()
  }
  assert(!main.isVisible())
  fs.writeFileSync(path.join(__dirname, '../qa/audit.json'), JSON.stringify(diag, null, 2))
  for (const [lang, rows] of Object.entries(diag))
    for (const [section, x] of Object.entries(rows)) {
      console.log(
        lang,
        section,
        'focus',
        x.focusables,
        'nameless',
        x.blank.length,
        'overflow',
        x.overflow.length,
        'untranslated',
        x.han.length,
      )
    }
  for (const rows of Object.values(diag))
    for (const page of Object.values(rows)) {
      assert.equal(page.blank.length, 0, JSON.stringify(page.blank))
      assert(page.focusables > 0)
      assert.equal(page.moving.length, 0)
      assert.equal(page.han.length, 0, JSON.stringify(page.han))
      assert.equal(page.overflow.length, 0, JSON.stringify(page.overflow))
    }
  pass('UI-03', '中英文分别重载，9 个界面各查未译菜单与横向溢出，检查设置长路径和 1024 像素编辑台')
  pass(
    'UI-08',
    'Chromium 可访问性树检查按钮、滑块、选择器、编辑框的名称和焦点，键盘可选片段和调侧栏，减弱动画后无界面过渡。未播放语音。',
  )
}
async function testFocus() {
  const s = qa.state,
    clip = document.querySelector('.clip.video')
  clip.focus()
  clip.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  if (s.selected !== clip.dataset.clip || document.activeElement.dataset.clip !== clip.dataset.clip)
    return false
  const sash = document.querySelector('.sash.left')
  sash.focus()
  const width = s.$('library').clientWidth
  sash.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
  const changed = s.$('library').clientWidth < width
  sash.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }))
  return changed && s.$('library').clientWidth === width
}
async function wallpaper() {
  const { waitForVisuals } = await import('./media.mjs')
  const settle = async (t) => {
    s.seek(t)
    await waitForVisuals(p, s.media, t)
    s.draw()
    if ($('view').dataset.waiting === 'true') throw Error('preview never settled')
  }
  const { state: s } = qa,
    p = s.p,
    $ = s.$
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const select = async (label) => {
    $('bg').open = true
    const b = Array.from($('bg').querySelectorAll('button')).find((n) => n.textContent === label)
    if (!b) throw Error('missing picker ' + label)
    await b.onclick()
    await sleep(100)
  }
  s.select(null)
  Object.assign(p.settings, { padding: 20, shadow: 0, resolution: '960', fps: 30, auto: false })
  await select('系统壁纸')
  await settle(s.t)
  const wall = p.settings.background
  const color = () => Array.from($('view').getContext('2d').getImageData(4, 4, 1, 1).data)
  if (!wall || color()[1] < 75) throw Error('failed to load wallpaper ' + color())
  delete p.settings.background
  p.settings.preset = 1
  p.settings.animated = true
  const frame = () => {
    s.draw()
    return $('view').toDataURL()
  }
  await settle(0.03)
  const frame1 = frame()
  await settle(1.3)
  if (frame1 === frame()) throw Error('background did not animate')
  p.settings.pattern = '网格'
  const grid = frame()
  p.settings.pattern = '无'
  if (grid === frame()) throw Error('grid missing')
  await select('视频')
  const animated = p.settings.background
  if (animated === wall || !animated) throw Error('missing video')
  await settle(0.57)
  if (color()[2] < 155) throw Error('no blue ' + color())
  const dst = await qa.exportFilm(
    p,
    qa.media,
    () => {},
    () => false,
  )
  p.settings.background = wall
  await settle(0.2)
  if (color()[1] < 75 || s.media.has('@wallpaper')) throw Error('stale background')
  return { dst }
}
async function measure() {
  const body = document.body
  const nodes = [
    ...body.querySelectorAll(
      'button,select,label,input,textarea,summary,output,h2,h3,small,span,p,kbd,aside,section,#tools,#top,.playbar,#dialogContent,.settingsForm,nav',
    ),
  ]
  const shown = nodes.filter(
    (e) =>
      e.clientWidth &&
      e.getClientRects().length &&
      (!document.querySelector('dialog[open]') || e.closest('dialog')) &&
      getComputedStyle(e).visibility !== 'hidden',
  )
  const name = (e) => e.id || e.className || e.tagName
  const overflow = shown
    .filter((e) => e.scrollWidth > e.clientWidth + 3 && !e.matches('textarea,input,select'))
    .map((e) => [name(e), e.clientWidth, e.scrollWidth, e.textContent.slice(0, 52)])
  const unnamed = shown
    .filter(
      (e) =>
        e.matches('button,input,textarea,select') &&
        !e.title &&
        !e.getAttribute('aria-label') &&
        !e.closest('label') &&
        !e.textContent &&
        !e.placeholder,
    )
    .map(name)
  const han = [
    ...new Set(
      shown
        .filter((el) => !el.matches('[id^=dir-]'))
        .flatMap((el) => [
          ...[...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue),
          el.title,
          el.getAttribute('aria-label'),
          el.placeholder,
          ...(el.matches('select') ? [...el.options].map((o) => o.text) : []),
        ])
        .filter((s) => s && /[\u4e00-\u9fff]/.test(s))
        .map((s) => s.trim()),
    ),
  ]
  const moving = shown
    .filter(
      (e) =>
        getComputedStyle(e).animationName !== 'none' ||
        parseFloat(getComputedStyle(e).transitionDuration) > 0,
    )
    .map(name)
  return {
    width: innerWidth,
    height: innerHeight,
    han: document.documentElement.lang === 'en' ? han : [],
    overflow,
    unnamed,
    moving,
    lang: document.documentElement.lang,
  }
}
