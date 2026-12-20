const { BrowserWindow } = require('electron'),
  path = require('path'),
  fs = require('fs')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
module.exports = async ({ js, app, main, videos, startCapture, command, folder }) => {
  const target = new BrowserWindow({
    width: 1280,
    height: 720,
    show: false,
    frame: false,
    webPreferences: { backgroundThrottling: false },
  })
  await target.loadFile(path.join(__dirname, 'showcase.html'))
  target.showInactive()
  await wait(420)
  const save = async (window, name) =>
    fs.writeFileSync(path.join(videos(), name + '.png'), (await window.webContents.capturePage()).toPNG())
  await save(target, 'landscape')
  await startCapture({ fps: 30 }, { hwnd: target.getNativeWindowHandle().readUInt32LE() })
  for (let j = 0; j < 110; j++) {
    if (await js("document.querySelector('#clock').textContent!=='00:00.00'")) break
    await wait(100)
  }
  const begin = Date.now() - 40,
    events = [[0, 0.55, 0.66, 0]]
  for (const [ms, selector] of [
    [1750, '.buttons button:nth-child(3)'],
    [4550, '#wind'],
    [7300, '.buttons button:nth-child(1)'],
    [9870, '.buttons button:nth-child(2)'],
  ]) {
    const point = await target.webContents.executeJavaScript(
      '(()=>{const b=document.querySelector(' +
        JSON.stringify(selector) +
        ').getBoundingClientRect();return [(b.x+b.width/2)/innerWidth,(b.y+b.height/2)/innerHeight]})()',
    )
    const [x, y] = point,
      [_, a, b] = events.at(-1)
    await wait(Math.max(0, ms - (Date.now() - begin)))
    for (let j = 0; j < 26; j++) {
      const t = j / 26,
        k = t * t * (3 - 2 * t)
      events.push([
        (Date.now() - begin) / 1000 - 0.7 + t * 0.7,
        a + (x - a) * k,
        b + (y - b) * k + 0.035 * Math.sin(t * Math.PI),
        0,
      ])
    }
    target.webContents.sendInputEvent({
      type: 'mouseDown',
      button: 'left',
      x: Math.round(x * 1280),
      y: Math.round(y * 720),
      clickCount: 1,
    })
    target.webContents.sendInputEvent({
      type: 'mouseUp',
      button: 'left',
      x: Math.round(x * 1280),
      y: Math.round(y * 720),
      clickCount: 1,
    })
    events.push([(Date.now() - begin) / 1000, x, y, 1])
  }
  await wait(3050)
  command('q')
  for (let i = 0; i < 130; i++) {
    if (await js('!!qa.state.plan')) break
    await wait(100)
  }
  target.destroy()
  await js('qa.state.p.assets[0].events=' + JSON.stringify(events))
  await js('(' + apply.toString() + ')()')
  main.showInactive()
  await wait(1300)
  await js("document.querySelector('#motion').open=true;qa.state.seek(.7)")
  await wait(720)
  await save(main, 'preview-workspace')
  await js('qa.state.seek(2.4)')
  await wait(720)
  await save(main, 'preview-zoom')
  console.log(folder())
  const exported = await js('qa.exportFilm(qa.state.p,qa.media,()=>{},()=>false)')
  console.log(exported)
  fs.copyFileSync(exported, path.join(videos(), 'showcase.mp4'))
}
async function apply() {
  const { p } = qa.state,
    m = await import('./model.mjs')
  p.title = '海风日历 · 北岬灯塔'
  p.assets[0].label = '海风日历 · 窗口录制'
  Object.assign(p.settings, {
    aspect: '16:9',
    resolution: '1080p',
    preset: 1,
    chrome: '浅色窗口',
    radius: 28,
    shadow: 48,
    padding: 8,
    tiltX: 4,
    tiltY: -7,
    tiltZ: -1,
    scale: 1.65,
    hideIdle: true,
  })
  p.markers = [1.75, 4.55, 7.3, 9.87]
  p.captions = [
    '同一段录屏，镜头会跟着点击走',
    '点一下「星夜」',
    '再切换到海风',
    '镜头跟到右上角',
    '回到落日，画面自动拉远',
  ].map((text, i) => ({
    type: '字幕',
    text,
    start: [0, 1.65, 4.4, 7.2, 9.75][i],
    end: [1.55, 3.9, 6.7, 9.5, 12.55][i],
    id: m.uid(),
  }))
  for (const x of [3.8, 6.25, 9.3]) m.split(p, x)
  await qa.state.updatePlan()
  await qa.save(false)
  qa.refresh()
  await new Promise((r) => setTimeout(r, 450))
  qa.state.seek(0.66)
}
