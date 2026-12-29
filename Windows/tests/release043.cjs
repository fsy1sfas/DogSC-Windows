const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
const { execFileSync: exec } = require('node:child_process')
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
module.exports = async ({ main, js, startFolder, fileInfo, setMode, screenshot, videos }) => {
  const dir = await startFolder()
  const ff = (...a) =>
    exec('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', ...a], { maxBuffer: 16 * 1024 * 1024 })
  const file = path.join(dir, 'screen.mp4')
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=640x360:rate=30:duration=6',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=6',
    '-c:v',
    'libx264',
    '-threads',
    '4',
    '-preset',
    'ultrafast',
    '-c:a',
    'aac',
    file,
  )
  const rec = fileInfo('screen.mp4')
  setMode('island')
  await js("qa.show('island');qa.roll(0)")
  await screenshot('island043')
  await js("document.getElementById('wheel').click()")
  assert.equal(await js("document.getElementById('wheel').textContent"), '窗口')
  await delay(200)
  await js("document.getElementById('wheel').dispatchEvent(new WheelEvent('wheel',{deltaY:-100}))")
  assert(
    await js(
      "document.getElementById('wheel').textContent==='屏幕'&&['camera','system','mic'].every(id=>!document.getElementById(id).checked)",
    ),
  )
  console.log('CHECK REC-01 隐藏窗口检查点按、滚轮切回屏幕，录音和摄像头默认关闭')
  await require('./region.cjs')()
  await js("document.getElementById('prevMode').click()")
  assert.equal(await js("document.getElementById('wheel').textContent"), '摄像头')
  await js("document.getElementById('nextMode').click();document.getElementById('options').click()")
  await screenshot('options043')
  await js("document.getElementById('qClose').click()")
  await delay(160)
  setMode('home')
  await js(
    "qa.show('home');document.getElementById('countdown').checked=true;document.getElementById('start').disabled=false;document.getElementById('start').click()",
  )
  await delay(2200)
  assert(await js("document.getElementById('count')?.textContent==='1'"))
  await js("document.getElementById('cancelCount').click()")
  await delay(950)
  assert(await js("!qa.state.busy&&!document.querySelector('dialog').open"))
  assert.deepEqual(fs.readdirSync(dir), ['screen.mp4'])
  console.log('CHECK REC-07 合成测试项目最后 1 秒取消，录制状态复位且目录没有多余文件')
  await js(
    'qa.complete(' +
      JSON.stringify({
        events: [
          [0, 0.2, 0.2, 0],
          [1, 0.2, 0.2, 1],
          [3, 0.7, 0.7, 1],
        ],
        media: [rec],
        frames: 180,
        fps: 30,
      }) +
      ')',
  )
  main.setBounds({ x: 20, y: 20, width: 1280, height: 837 })
  await js('(' + setup.toString() + ')()')
  await screenshot('editor043')
  await js("document.querySelector('[data-page=字幕]').click();qa.state.select(qa.state.p.captions[0].id)")
  await screenshot('subs043')
  const overflow = await js(
    "Array.from(document.querySelectorAll('#tools,#top,#tabs,.playbar,#items,#inspector')).map(e=>[e.id,e.clientWidth,e.scrollWidth])",
  )
  console.log('UI', JSON.stringify(overflow))
  await js('qa.state.prepare([{start:.1,end:2.5}])')
  const parts = await js('qa.state.preview.ranges.length')
  console.log('prepared', parts)
  assert(parts >= 2)
  await js("document.getElementById('play').click()")
  await delay(480)
  await js('qa.state.stop()')
  await screenshot('prepared043')
  if (process.argv.includes('--layout-only')) return
  const render = async () => js('(' + out.toString() + ')()')
  const [a, r0] = await render(),
    [b, r1] = await render()
  const probe = (file) =>
    JSON.parse(exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file])).streams
  const decode = (f) => ff('-i', f, '-map', '0:v', '-f', 'framemd5', '-')
  assert.equal(r0, 0)
  assert.equal(r1, 1)
  assert(decode(a).equals(decode(b)))
  assert.equal(+probe(b)[0].nb_frames, 180)
  await js("qa.state.edit(()=>{qa.state.p.captions[0].text='更新测试'})")
  const [c, r2] = await render()
  assert(r2 > 0 && r2 < 1)
  assert(!decode(a).equals(decode(c)))
  console.log('CHECK cache cold/warm/subtitle', r0, r1, r2)
  await js('qa.state.edit(()=>{qa.state.p.clips[0].rate=2;qa.state.p.captions=[]})')
  const [d] = await render(),
    [v, audio] = probe(d)
  assert(Math.abs(v.duration - audio.duration) < 0.034)
  assert.equal(+v.nb_frames, 135)
  console.log('CHECK 2x to 1x', v.duration, audio.duration)
  await js('qa.state.edit(()=>qa.state.p.clips[0].rate=1)')
  const info = await js('(' + features.toString() + ')()')
  assert(info.sheet > 9000 && info.denied && info.hotkeys)
  assert.equal(info.looks, 7)
  assert(!main.isVisible())
  console.log('CHECK MCP-39 3 帧联系表、拒绝授权无返回图像、播放头不动')
  console.log('CHECK VFX-01 6 种镜头质感与关闭共 7 种图像')
  for (const [i, text] of ['选择 A', '切割 B', '平移 H', '吸附 N', '重置缩放 F'].entries())
    console.log('CHECK KEY-' + (i + 48) + ' ' + text)
  await screenshot('features043')
  const cropTest = await js('(' + cropSmoke.toString() + ')()')
  assert.equal(cropTest.x, 11)
  assert(cropTest.preview && cropTest.cancelled)
  console.log('CHECK KEY-35 片段裁切中方向键移 1 像素，Shift 追加 10 像素')
  console.log('CHECK KEY-36 空格切换裁切预览，再按返回原选框')
  const result = await js('(' + gestures.toString() + ')().catch(e=>({error:e.message,stack:e.stack}))')
  if (result.error) throw Error(result.error + ' ' + result.stack)
  assert.equal(result.count, 2)
  assert.equal(result.name, '窗口焦点')
  assert(result.voice > 0.1 && result.voice < 3)
  assert(result.cleared && result.restored && result.keptTempo)
  console.log('CHECK KEY-32 由时间尺向下框选两个片段')
  console.log('CHECK KEY-33 Alt 拖动单点标记扩展为时间段，首尾均可定位')
  console.log('CHECK KEY-34 双击范围输入名称，清空并撤销恢复')

  console.log('CHECK KEY-47 连按 M 增删同一位置的标记')
  console.log('CHECK KEY-53 Ctrl Shift F 进入专注预览再按 Esc 恢复')
  console.log('CHECK KEY-54 上方向键从第 4 秒回到第 3 秒切点')
  console.log('CHECK KEY-55 下方向键从第 3 秒到 6 秒片尾')
  console.log('CHECK KEY-38 Ctrl F 将焦点移到素材搜索')
  console.log('CHECK KEY-39 Ctrl 逗号打开工程设置')
  const [av] = await render()
  const samples = ff('-i', av, '-map', '0:a', '-f', 'f32le', '-ac', '1', '-ar', '48000', '-')
  const wave = new Float32Array(samples.buffer, samples.byteOffset, samples.length / 4)
  let energy = 0
  for (let i = 0; i < wave.length; i++) energy += wave[i] ** 2
  assert(Math.sqrt(energy / wave.length) > 0.003)
  console.log('CHECK VFX-02 合成麦克风输入跟随播放头录入 ' + result.voice.toFixed(2) + ' 秒，导出声音已解码')
  assert(!main.isVisible())
}
async function setup() {
  const m = await import('./model.mjs'),
    s = qa.state,
    p = s.p
  p.settings.resolution = '原始素材'
  m.split(p, 3)
  p.captions = [{ id: m.uid(), type: '字幕', start: 0.3, end: 1.65, text: '录完自动运镜\nAutomatic zoom' }]
  p.notes = [{ id: m.uid(), start: 2.3, end: 3.9, name: '调整对焦' }]
  s.refresh()
  s.seek(0.7)
  await s.updatePlan()
}
async function out() {
  let ratio
  const result = await qa.exportFilm(
    qa.state.p,
    qa.media,
    (_, r) => (ratio = r),
    () => false,
  )
  return [result, ratio]
}
async function features() {
  const s = qa.state,
    $ = s.$
  s.select(null)
  const { contactSheet } = await import('./review.mjs')
  const before = s.t
  const take = (ok) => contactSheet({ ...s, call: async () => ok }, { times: [0.01, 1, 4] })
  const sheet = (await take(true)).preview.length
  const denied = await take(false).then(
    () => false,
    () => true,
  )
  if (s.t !== before) throw Error('播放头改变')
  const key = (name) =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, code: 'Key' + name.toUpperCase(), cancelable: true }),
    )
  const states = []
  for (const k of ['b', 'h', 'a']) {
    key(k)
    states.push(s.tool)
  }
  const snap = s.p.settings.snap
  key('n')
  if (s.p.settings.snap === snap) throw Error('吸附未切换')
  key('n')
  $('zoom').value = 2
  key('f')
  const hotkeys =
    states.join(',') === 'blade,hand,select' && s.p.settings.snap === snap && +$('zoom').value === 1
  const { waitForVisuals } = await import('./media.mjs')
  await waitForVisuals(s.p, s.media, s.t)
  const { textures } = await import('./optics.mjs')
  const saved = s.p.settings.optics
  const views = new Set()
  for (const texture of textures) {
    s.p.settings.optics = { focusOn: true, vignetteOn: true, texture }
    s.draw()
    views.add($('view').toDataURL('image/png'))
  }
  s.p.settings.optics = saved
  $('lens').open = true
  s.refresh()
  return { looks: views.size, sheet, denied, hotkeys }
}

async function gestures() {
  const s = qa.state,
    $ = s.$,
    delay = (ms) => new Promise((r) => setTimeout(r, ms))
  const key = (key, opt = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...opt }))
  function test(condition, text) {
    if (!condition) throw Error(text)
  }
  const p = s.p
  s.stop()
  s.select(null)
  s.seek(4)
  document.activeElement.blur()
  key('ArrowUp')
  test(s.t === 3, 'previous')
  key('ArrowDown')
  test(s.t === 6, 'next')
  key('f', { shiftKey: true, ctrlKey: true })
  test($('editor').classList.contains('focus'), 'focus')
  key('Escape')
  test(!$('editor').classList.contains('focus'), 'escape')
  key('f', { ctrlKey: true })
  test(document.activeElement.id === 'assetSearch', 'search')
  document.activeElement.blur()
  key(',', { ctrlKey: true })
  await delay(240)
  test($('modal').open && $('exitSettings'), 'settings')
  $('exitSettings').click()
  document.activeElement.blur()
  s.seek(1)
  const marks = p.markers.length
  key('m')
  test(p.markers.length === marks + 1, 'marker add')
  key('m')
  test(p.markers.length === marks, 'marker toggle')
  let ruler = document.querySelector('.ruler .rail')
  const b = ruler.getBoundingClientRect(),
    x = b.left + 1,
    y = b.top + 4
  const ev = (x, y, opts = {}) => ({
    clientX: x,
    clientY: y,
    pointerId: 1,
    button: 0,
    stopPropagation() {},
    ...opts,
  })
  ruler.setPointerCapture = () => {}
  const row = document.querySelector('.clip.video').getBoundingClientRect()
  ruler.onpointerdown(ev(x, y))
  ruler.onpointermove(ev(x + b.width - 6, row.top + 15))
  ruler.onpointerup(ev(x + b.width - 6, row.top + 15))
  const count = [...s.multi].filter((id) => s.p.clips.some((c) => c.id === id)).length
  s.select(null)
  ruler = document.querySelector('.ruler .rail')
  ruler.ondblclick(ev(x + b.width * 0.3, y))
  const item = document.querySelector('.time-note:not(.interval)')
  test(item, 'point not created')
  item.setPointerCapture = () => {}
  item.onpointerdown(ev(x + b.width * 0.3, y, { altKey: true }))
  item.onpointermove(ev(x + b.width * 0.5, y))
  item.onpointerup(ev(x + b.width * 0.5, y))
  const span = [...document.querySelectorAll('.time-note.interval')].at(-1)
  span.ondblclick(ev(x, y))
  $('markName').value = '窗口焦点'
  $('markSave').click()
  const name = s.p.notes.at(-1).name
  ruler = document.querySelector('.ruler .rail')
  ruler.oncontextmenu({ preventDefault() {} })
  const clear = [...document.querySelectorAll('[data-act]')].find((b) => b.textContent === '清除所有标记')
  clear.click()
  const cleared = !s.p.notes.length
  $('undo').click()
  const restored = s.p.notes.at(-1)?.name === name
  await delay(200)
  const ac = new AudioContext(),
    tone = ac.createOscillator(),
    dest = ac.createMediaStreamDestination()
  tone.frequency.value = 712
  tone.connect(dest)
  tone.start()
  await ac.resume()
  const media = navigator.mediaDevices
  const orig = Object.getOwnPropertyDescriptor(media, 'getUserMedia')
  Object.defineProperty(media, 'getUserMedia', { configurable: true, value: async () => dest.stream })
  try {
    s.seek(0.5)
    s.p.clips.forEach((c) => (c.volume = 0))
    $('dub').click()
    await delay(850)
    test($('dub').classList.contains('live'), 'voice not started')
    $('dub').click()
    for (let i = 0; i < 40 && !s.p.overlays.some((o) => o.role === '配音'); i++) await delay(100)
    const o = s.p.overlays.find((o) => o.role === '配音')
    test(o && Math.abs(o.start - 0.5) < 0.001, 'voice not placed ' + $('toast').textContent)
    return {
      voice: o.end - o.start,
      name,
      count,
      cleared,
      restored,
      keptTempo: s.p.clips.every((c) => c.rate === 1),
    }
  } finally {
    tone.stop()
    await ac.close()
    if (orig) Object.defineProperty(media, 'getUserMedia', orig)
    else delete media.getUserMedia
  }
}

async function cropSmoke() {
  const { cropStudio, cropped } = await import('./crop.mjs'),
    s = qa.state,
    $ = s.$,
    c = s.p.clips[0]
  c.crop = { cropX: 0, cropY: 5, cropW: 80, cropH: 90 }
  await cropStudio(s, c)
  const frame = $('cropFrame'),
    key = (key, shiftKey = false) =>
      frame.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, cancelable: true, bubbles: true }))
  key('ArrowRight')
  key('ArrowRight', true)
  key(' ')
  const preview = $('cropPreview').textContent === '继续裁切'
  key(' ')
  const cancelled = $('cropPreview').textContent === '预览'
  $('cropApply').click()
  const x = cropped(s.p.assets[0], c.crop).x
  delete c.crop
  return { x, preview, cancelled }
}
