'use strict'
const assert = require('node:assert/strict'),
  path = require('node:path'),
  fs = require('node:fs')
const { take, workspace, inspect } = require('./silent-capture.cjs')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const pass = (id, detail) => console.log('CHECK', id, detail)
module.exports = async ({
  js,
  main,
  calls,
  folder,
  startCapture,
  openProject,
  send,
  setMode,
  fileInfo,
  videos,
  screenshot,
}) => {
  assert(!main.isVisible())
  setMode('record')
  assert(main.isContentProtected() && !main.isVisible())
  setMode('miniRecord')
  assert(main.isContentProtected() && !main.isVisible())
  calls.note()
  const memo = require('electron')
    .BrowserWindow.getAllWindows()
    .find((w) => w !== main)
  assert(memo?.isContentProtected() && !memo.isVisible())
  calls.note()
  setMode('home')
  assert(!main.isContentProtected())
  console.log('SIM REC-04 hidden toolbar and memo protected; compact transitions retain capture exclusion')
  const until = async (expr, ms = 12000) => {
    for (let i = 0; i < ms / 50; i++) {
      if (await js(expr)) return
      await wait(50)
    }
    throw Error('Timeout ' + expr + ' ' + (await js("document.getElementById('toast').textContent")))
  }
  const evaluate = async (fn) => {
    const result = await js('(' + fn.toString() + ')().catch(e=>({error:e.stack}))')
    if (result?.error) throw Error(result.error)
    return result
  }
  // No enumeration of real desktop windows or devices in this test.
  const deviceChecks = await evaluate(testDevices)
  assert(deviceChecks.ok)
  console.log(
    'SIM AV-05 preferred mic removed, no fallback, returns by ID after reorder; default explicitly selected',
  )
  console.log('SIM AV-14 app-only sound disabled when switching to another type of recording')
  const targets = ['one', 'two', 'three'].map((key, i) => ({
    key,
    name: 'Fixture ' + i,
    width: 960,
    height: 540,
    thumb: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
  }))
  calls.targets = () => targets
  calls.devices = () => []
  if (!calls.processSupport()) {
    await assert.rejects(
      startCapture({ system: true, onlyApp: true }, { hwnd: 0xfffffffd }),
      /没有切换到全局录音/,
    )
    console.log('SIM AV-14 unsupported process loopback rejected before capture, no global sound')
  }
  let key,
    attempts = 0
  calls.capture = async (o) => {
    key = o.key
    attempts++
    assert(!o.mic && !o.system && !o.hideIcons)
    if (attempts === 1) {
      // A reserved non-window handle must be rejected before enumerating surfaces.
      return startCapture(o, { hwnd: 0xfffffffd })
    }
    return startCapture(o, { hwnd: 0, compositorFixture: true })
  }
  await js("qa.show('home');document.querySelector('[data-tab=window]').click()")
  await until("document.querySelectorAll('.target').length===3")
  const nav = await evaluate(navigate)
  assert.deepEqual(nav, ['1', '2', '1'])
  await until(
    "!document.getElementById('home').hidden&&document.getElementById('toast').textContent.includes('窗口')",
  )
  assert.equal(attempts, 1)
  assert.equal(key, 'two')
  await js("document.getElementById('start').click()")
  await until("Number(document.getElementById('clock').dataset.seconds)>.22")
  assert.equal(attempts, 2)
  pass('KEY-40', '三个内部测试窗口条目，Tab 两次，Shift+Tab 返回，回车提交第二项')
  pass('REC-09', '关闭或无效窗口句柄由原生程序拒绝，界面提示来源失效，随后从同一界面重开 WGC 录制成功')
  const keypress = (letter) =>
    js(
      "window.dispatchEvent(new KeyboardEvent('keydown',{key:'" +
        letter +
        "',ctrlKey:true,altKey:true,cancelable:true}))",
    )
  await keypress('p')
  await wait(180)
  const paused = await js("Number(document.getElementById('clock').dataset.seconds)")
  await keypress('m')
  await wait(540)
  assert(Math.abs(paused - (await js("Number(document.getElementById('clock').dataset.seconds)"))) < 0.02)
  await keypress('p')
  await wait(480)
  const mark = await js("Number(document.getElementById('clock').dataset.seconds)")
  await keypress('m')
  await wait(1180)
  await keypress('s')
  await until("!document.getElementById('editor').hidden&&qa.state.plan?.count>0")
  const recordDir = folder(),
    file = path.join(recordDir, 'Windows.json')
  const saved = JSON.parse(fs.readFileSync(file, 'utf8')).state
  assert.equal(saved.markers.length, 1)
  assert(Math.abs(saved.markers[0] - mark) < 0.17)
  const project = await openProject(file)
  await js('qa.loadProject(' + JSON.stringify(project) + ')')
  assert.equal(await js('qa.state.p.markers[0]'), saved.markers[0])
  pass('KEY-46', '隐藏录制条投递 Ctrl+Alt+M，经真实控制管道写入一个标记；暂停中不写入')
  pass(
    'REC-21',
    '重开工程，M 标记位于 ' +
      saved.markers[0].toFixed(3) +
      ' s，当时播放头 ' +
      mark.toFixed(3) +
      ' s，暂停 720 ms 被排除',
  )
  const result = await evaluate(keyboard)
  assert(result.verified)
  for (const [id, text] of Object.entries({
    'KEY-56': 'ArrowRight 前进 1 帧',
    'KEY-57': 'Shift+ArrowRight 前进 5 帧',
    'KEY-58': 'Ctrl+D 在当前主片段后插入独立副本，保留素材起点和时长',
    'KEY-59': 'Ctrl+X 剪切主轨，保留剪贴内容，撤销恢复',
    'KEY-60': 'Ctrl+V 分别在悬停和播放头位置粘贴，源时钟与时长不变',
    'KEY-37': '拖动距标记 4 像素，按住 Ctrl / Alt 临时关闭吸附并恢复',
  }))
    pass(id, text)
  const before = await js('qa.state.p.clips.length')
  const other = await take(workspace(), 'parallel', {
    run: async ({ clock }) => {
      await wait(420)
      await js(
        "(async()=>{const s=qa.state;s.select(null);s.seek(.42);await s.cut('split',.42);await s.save(false)})()",
      )
      await wait(1000)
      assert(clock() > 1)
    },
  })
  const after = JSON.parse(fs.readFileSync(file, 'utf8')).state
  assert.equal(after.clips.length, before + 1)
  assert.notEqual(recordDir, other.dest)
  assert(other.count > 30)
  inspect(other)
  assert(!fs.existsSync(path.join(other.dest, 'Windows.json')))
  assert(!main.isVisible())
  pass(
    'REC-24',
    '现有工程分割、保存的同时，独立 WGC 进程持续录制 ' + other.count + ' 帧，两个工程目录隔离，录制完整解码',
  )
  if (process.argv.includes('--assistant-fixtures'))
    await require('./assistant-fixtures.cjs')({ js, main, evaluate, calls, until })
  if (process.argv.includes('--audit-ui'))
    await require('./audit-ui.cjs')({
      main,
      js,
      until,
      evaluate,
      calls,
      setMode,
      openProject,
      file,
      screenshot,
    })
}
async function navigate() {
  const $ = (id) => document.getElementById(id)
  $('countdown').checked = false
  for (const k of ['mic', 'camera', 'system', 'hideIcons', 'onlyApp']) $(k).checked = false
  const rows = [...document.querySelectorAll('.target')],
    ids = []
  rows[0].focus()
  for (const shiftKey of [false, false, true]) {
    document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }),
    )
    ids.push(document.activeElement.dataset.id)
  }
  document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
  )
  return ids
}
async function keyboard() {
  const s = qa.state,
    { duration, uid } = await import('./model.mjs')
  const ok = (test, label) => {
    if (!test) throw Error(label)
  }
  const key = async (key, opts = {}) => {
    document.activeElement?.blur()
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opts }))
    await new Promise((r) => setTimeout(r, 95))
  }
  const ctrl = (keyName) => key(keyName, { ctrlKey: true }),
    undo = () => ctrl('z')
  const start = duration(s.p)
  s.stop()
  s.seek(0.2)
  await key('ArrowRight')
  ok(Math.abs(s.t - 0.2 - 1 / 30) < 0.00001, 'frame')
  await key('ArrowRight', { shiftKey: true })
  ok(Math.abs(s.t - 0.4) < 0.00001, '5 frames')
  const first = s.p.clips[0]
  s.select(first.id)
  await ctrl('d')
  ok(
    s.p.clips.length === 2 &&
      s.p.clips[0].id === first.id &&
      s.p.clips[1].id !== first.id &&
      Math.abs(duration(s.p) - 2 * start) < 0.001,
    'duplicate',
  )
  const copy = s.p.clips[1]
  ok(
    copy.asset === first.asset && copy.start === first.start && copy.length === first.length,
    'duplicate clock',
  )
  s.select(copy.id)
  await ctrl('x')
  // A main-track cut is delegated to the Swift helper. On slow hosts its
  // asynchronous response can arrive after the input debounce interval.
  const deadline = performance.now() + 5000
  while (s.p.clips.length === 2 && performance.now() < deadline) await new Promise((r) => setTimeout(r, 30))
  ok(s.p.clips.length === 1 && s.copied.id === copy.id, 'cut')
  await undo()
  ok(s.p.clips.length === 2, 'undo cut')
  await undo()
  ok(s.p.clips.length === 1, 'undo duplicate')
  for (const hover of [0.55, null]) {
    s.seek(0.28)
    s.hoverTime = hover
    await ctrl('v')
    const [l, c, r] = s.p.clips
    ok(
      s.p.clips.length === 3 &&
        c.asset === first.asset &&
        Math.abs(c.length - first.length) < 0.0001 &&
        Math.abs(l.length - (hover ?? 0.28)) < 0.001,
      'paste',
    )
    ok(Math.abs(r.start - l.length) < 0.0001, 'paste right clock')
    await undo()
  }
  s.hoverTime = null
  const marker = start * 0.68
  const o = {
    id: uid(),
    start: 0.15,
    end: 0.44,
    type: '文字',
    text: 'test',
    x: 0.5,
    y: 0.5,
    size: 4,
    color: '#fff',
  }
  s.p.markers = [marker]
  s.p.overlays.push(o)
  s.p.settings.snap = true
  s.refresh()
  for (const mode of ['normal', 'altKey', 'ctrlKey', 'normal']) {
    const item = document.querySelector('[data-clip="' + o.id + '"]')
    const k = (s.$('lanes').clientWidth - 112) / start
    const x = item.getBoundingClientRect().left + 13
    item.setPointerCapture = () => {}
    item.onpointerdown({ clientX: x, target: item, pointerId: 8, button: 0, stopPropagation() {} })
    item.onpointermove({ clientX: x + (marker - o.start) * k - 4, [mode]: true })
    const left = (parseFloat(item.style.left) * start) / 100
    ok(
      Math.abs(left - (mode === 'normal' ? marker : marker - 4 / k)) < 0.0001,
      'snap ' +
        mode +
        ' ' +
        JSON.stringify({ left, marker, k, duration: duration(s.p), width: s.$('lanes').clientWidth }),
    )
    s.cancelDrag()
  }
  s.p.overlays = []
  s.refresh()
  return { verified: true }
}

async function testDevices() {
  const { replaceOptions, checkDevice } = await import('./devices.mjs')
  const select = document.createElement('select')
  select.add(new Option('Default', ''))
  const rows = [
    ['mic', 'first', 'Mic1'],
    ['mic', 'second', 'Mic2'],
  ]
  replaceOptions(select, rows, 'second')
  if (select.value !== 'second') throw Error('wrong mic')
  replaceOptions(select, rows.slice(0, 1), 'second')
  let rejected = false
  try {
    checkDevice(select)
  } catch {
    rejected = true
  }
  if (!rejected || select.value !== 'second') throw Error('fallback')
  replaceOptions(select, rows.reverse(), 'second')
  checkDevice(select)
  if (select.value !== 'second') throw Error('wrong replacement')
  select.value = ''
  replaceOptions(select, rows, 'second')
  if (select.value !== '') throw Error('explicit default lost')
  const $ = qa.state.$
  $('onlyApp').checked = true
  $('onlyApp').onchange()
  if (!$('system').checked) throw Error('audio not active')
  qa.roll(0)
  if ($('onlyApp').checked || $('system').checked) throw Error('desktop audio activated from app-only mode')
  return { ok: true }
}
