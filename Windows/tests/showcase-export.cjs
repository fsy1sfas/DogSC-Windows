// Export the two versions from one generated showcase project. Does not inspect
// or select other windows. Only reads the exact synthetic test project's file.
const fs = require('node:fs'),
  path = require('node:path'),
  { spawn } = require('node:child_process')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
module.exports = async ({ main, js, videos, openProject }) => {
  const id = process.env.DOGSC_SHOWCASE_TAKE
  if (!/^[\d-]+[a-f0-9]{6,8}\.dogscwin$/.test(id)) throw Error('Missing demonstration take')
  const source = await openProject(path.join(videos(), id, 'Windows.json'))
  if (source.state.title !== '海风日历 · 北岬灯塔') throw Error('Expected the test project')
  const output = fs.mkdtempSync(path.join(videos(), 'demo-'))
  console.log('OUTPUT', output)
  await js('qa.loadProject(' + JSON.stringify(source) + ')')
  const demo = async (name, config, twice = false) => {
    const settings = {
      ...source.state.settings,
      chrome: '无',
      padding: 0,
      radius: 0,
      tiltX: 0,
      tiltY: 0,
      tiltZ: 0,
      auto: false,
      quality: 2,
      cursorSize: 1.7,
      ...config,
    }
    const file = await js('(' + exportTake.toString() + ')(' + JSON.stringify(settings) + ',' + twice + ')')
    fs.copyFileSync(file, path.join(output, name + '.mp4'))
  }
  await demo('off', {})
  await demo('on', { auto: true, scale: 2.05 })
  await demo('pair', { auto: true, scale: 2.12, cursorType: '白色箭头' }, true)
  await js('qa.loadProject(' + JSON.stringify(source) + ')')
  await js(
    "qa.state.p.captions=[];qa.state.p.settings.resolution='1080p';qa.refresh();document.getElementById('motion').open=true;document.getElementById('motion').scrollIntoView();qa.state.seek(.55)",
  )
  main.showInactive()
  await sleep(1200)
  const child = spawn(
    path.join(__dirname, '../bin/DogCapture.exe'),
    [main.getNativeWindowHandle().readUInt32LE(), 0, 0, 0, 0, 0, 0, 30, 0, 0, 0],
    { cwd: output, windowsHide: true },
  )
  let ready = false
  child.stdout.on('data', (b) => {
    if (b.toString().includes('ready')) ready = true
  })
  for (let j = 0; j < 70 && !ready; j++) await sleep(100)
  if (!ready) throw Error('Cannot capture example editor')
  const start = Date.now()
  await js("document.getElementById('play').click()")
  await sleep(4900)
  await js(
    "document.getElementById('play').click();qa.state.seek(2.2);document.getElementById('motion').open=true;document.getElementById('motion').scrollIntoView()",
  )
  await sleep(500)
  const frame = () =>
    js(
      "(()=>{const el=[...document.querySelectorAll('#motion input[type=range]')][0];const b=el.getBoundingClientRect();return [b.x,b.y+b.height/2,b.width]})()",
    )
  const [x, y, width] = await frame()
  const mouse = (type, p) =>
    main.webContents.sendInputEvent({
      type,
      x: Math.round(x + p * width),
      y: Math.round(y),
      button: 'left',
      clickCount: 1,
    })
  mouse('mouseDown', 0.22)
  for (let i = 0; i < 24; i++) {
    mouse('mouseMove', 0.22 + i * 0.018)
    await sleep(22)
  }
  mouse('mouseUp', 0.64)
  await sleep(800)
  await js(
    "qa.state.seek(0.55);document.getElementById('bg').open=true;document.getElementById('inspector').scrollTop=0",
  )
  for (const k of [2, 3, 5, 1]) {
    await sleep(920)
    await js("document.querySelectorAll('.swatches button')[" + k + '].click()')
  }
  await js(
    "qa.state.seek(6.4);document.getElementById('layoutSettings').open=true;document.getElementById('layoutSettings').scrollIntoView()",
  )
  await sleep(1350)
  await js("document.getElementById('export').click()")
  await sleep(2000)
  await js(
    "document.querySelector('#cancel').click();qa.state.seek(7.1);document.querySelector('#play').click()",
  )
  await sleep(5600)
  const end = new Promise((r) => child.once('close', r))
  child.stdin.end('q')
  console.log('UI duration', Date.now() - start, await end)
}
async function exportTake(settings, twice) {
  const p = qa.state.p
  p.settings = settings
  p.captions = []
  if (twice) {
    const events = p.assets[0].events
    const ix = events.findIndex((x) => x[3] === 1)
    const [t, x, y] = events[ix]
    events.splice(ix + 1, 0, [t + 0.24, x - 0.049, y, 0], [t + 0.4, x - 0.058, y, 1])
  }
  return qa.exportFilm(
    p,
    qa.media,
    () => {},
    () => false,
  )
}
