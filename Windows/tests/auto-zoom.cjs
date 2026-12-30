'use strict'
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { once } = require('node:events')
const fs = require('node:fs')
const path = require('node:path')

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const ff = (...args) =>
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', ...args], {
    windowsHide: true,
  })

// Run with Electron . --qa --mute-audio --auto-zoom. All inputs are synthetic.
module.exports = async ({ app, main, js, startFolder, fileInfo, setMode, videos, screenshot }) => {
  assert(!main.isVisible())
  const config = path.join(app.getPath('userData'), 'auto-zoom.json')
  const before = fs.existsSync(config) ? fs.readFileSync(config) : null
  const waitFor = async (condition) => {
    for (let i = 0; i < 250; i++) {
      if (await js(condition)) return
      await delay(20)
    }
    throw Error('Timed out waiting for ' + condition)
  }
  const restart = async () => {
    const ready = once(main.webContents, 'did-finish-load')
    main.webContents.reload()
    await ready
    await waitFor('!!window.qa')
  }
  const check = async (on, editing = false) => {
    await waitFor("document.getElementById('autoZoom').ariaChecked === '" + on + "'")
    assert.equal(await js("document.getElementById('islandZoom').ariaChecked"), String(on))
    assert.equal(await js('qa.state.p.settings.auto'), on)
    assert.equal(await js("qa.state.call('autoZoom')"), on)
    assert.equal(JSON.parse(fs.readFileSync(config, 'utf8')), on)
    if (editing) {
      await waitFor('!!qa.state.plan')
      assert.equal(await js("document.querySelector('#motion input[type=checkbox]').checked"), on)
      assert.equal(await js('qa.state.plan.zones.length > 0'), on)
      assert.equal(await js("!!document.querySelector('.clip.zoom')"), on)
    }
  }
  const click = (id) => js("document.getElementById('" + id + "').click()")
  const open = async (name) => {
    await js("qa.state.call('recentOpen'," + JSON.stringify(name) + ').then(qa.loadProject)')
  }
  const bounds = async (id) => {
    const b = await js('(' + measure.toString() + ')(' + JSON.stringify(id) + ')')
    assert(b.inside && b.hit && b.fits, JSON.stringify(b))
  }
  try {
    await waitFor('!!window.qa')
    if (before) assert.equal(await js('qa.state.p.settings.auto'), JSON.parse(before))
    await js("qa.state.call('autoZoom',false)")
    await restart()
    setMode('island')
    await js("qa.show('island');qa.roll(0)")
    await check(false)
    await bounds('islandZoom')
    await bounds('continueEdit')
    await screenshot('zoom-island-off')
    await click('islandZoom')
    await check(true)
    setMode('home')
    await js("qa.show('home')")
    await bounds('autoZoom')
    await click('autoZoom')
    await check(false)
    const dir = await startFolder()
    ff(
      '-f',
      'lavfi',
      '-i',
      'color=c=blue:s=640x360:d=4:r=30',
      '-vf',
      'drawbox=x=0:y=0:w=80:h=360:color=red:t=fill',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      path.join(dir, 'screen.mp4'),
    )
    const data = {
      media: [fileInfo('screen.mp4')],
      events: [
        [0, 0.5, 0.5, 0],
        [0.8, 0.5, 0.5, 1],
        [1.3, 0.5, 0.5, 1],
      ],
      fps: 30,
      frames: 120,
    }
    await js('qa.complete(' + JSON.stringify(data) + ')')
    await check(false, true)
    const projectFile = path.join(dir, 'Windows.json')
    assert.equal(JSON.parse(fs.readFileSync(projectFile)).state.settings.auto, false)
    await js(
      "Object.assign(qa.state.p.settings,{padding:0,radius:0,shadow:0,resolution:'原始素材',scale:2});qa.refresh();qa.save(false)",
    )
    main.setSize(960, 640)
    await delay(140)
    await bounds('autoZoom')
    await bounds('close')
    await screenshot('zoom-editor-off')
    await click('autoZoom')
    await check(true, true)
    const peak = await js('(' + peakZoom.toString() + ')()')
    assert(peak.scale > 1.4, JSON.stringify(peak))
    await js('qa.state.seek(' + peak.time + ')')
    await screenshot('zoom-editor-on')
    const exportAtPeak = async () => {
      const dst = await js('qa.exportFilm(qa.state.p,qa.media,()=>{},()=>false)')
      return Array.from(
        ff(
          '-ss',
          String(peak.time),
          '-i',
          dst,
          '-frames:v',
          '1',
          '-vf',
          'crop=10:10:24:170,scale=1:1',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          'pipe:1',
        ),
      )
    }
    const zoomed = await exportAtPeak()
    assert(zoomed[2] > 170 && zoomed[0] < 50, 'on ' + zoomed)
    await js('qa.save(false)')
    assert.equal(JSON.parse(fs.readFileSync(projectFile)).state.settings.auto, true)
    await restart()
    await check(true)
    await open(path.basename(dir))
    await check(true, true)
    await js("document.querySelector('#motion input[type=checkbox]').click()")
    await check(false, true)
    const original = await exportAtPeak()
    assert(original[0] > 170 && original[2] < 50, 'off ' + original)
    assert.equal((await js('(' + peakZoom.toString() + ')()')).scale, 1)
    // Reopening an older project must respect the preference without writing its files.
    await restart()
    await check(false)
    await open(path.basename(dir))
    await check(false, true)
    assert.equal(JSON.parse(fs.readFileSync(projectFile)).state.settings.auto, true)
    await js("for(let i=0;i<8;i++)document.querySelector('#autoZoom').click()")
    await check(false, true)
    await js(
      "qa.state.edit(()=>qa.state.p.overlays.push({type:'缩放',id:crypto.randomUUID(),start:.3,end:2,x:.5,y:.5,scale:1.7}))",
    )
    await waitFor('qa.state.plan?.zones.length === 1')
    await click('autoZoom')
    await check(true, true)
    await click('undo')
    await waitFor('!qa.state.p.overlays.length && !!qa.state.plan')
    await check(true, true)
    await click('autoZoom')
    await check(false, true)
    await click('redo')
    await waitFor('qa.state.plan?.zones.length === 1')
    assert.equal(await js('qa.state.p.settings.auto'), false)
    assert.equal(await js('qa.state.p.overlays.length'), 1)
    assert.equal(await js('qa.state.p.assets[0].events.length'), data.events.length)
    assert(!main.isVisible())
    console.log('Auto zoom OK', JSON.stringify({ peak, zoomed, original, manual: 1, remembered: true }))
  } finally {
    if (before) fs.writeFileSync(config, before)
    else fs.rmSync(config, { force: true })
  }
}
function measure(id) {
  const el = document.getElementById(id)
  const r = el.getBoundingClientRect()
  return {
    id,
    x: r.x,
    y: r.y,
    width: r.width,
    height: r.height,
    inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top >= 0,
    hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
    fits: el.scrollWidth <= el.clientWidth + 1,
  }
}
function peakZoom() {
  const p = qa.state.plan
  let scale = 0,
    time = 0
  for (let i = 0; i < p.count; i++)
    if (p.rows[8 * i] > scale) {
      scale = p.rows[8 * i]
      time = i / p.fps
    }
  return { scale, time }
}
