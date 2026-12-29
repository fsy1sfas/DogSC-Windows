'use strict'
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict')
const { inspect } = require('./h264-inspect.cjs')
module.exports = async ({ main, js, startFolder, fileInfo, videos }) => {
  assert(!main.isVisible())
  const folder = await startFolder()
  const file = path.join(folder, 'screen.mp4')
  const ff = (...args) =>
    cp.execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', ...args], {
      windowsHide: true,
      maxBuffer: 8000000,
    })
  // Force a pathological single-IDR source, with real NAL type 12 filler.
  const big = process.argv.includes('--4k-seek')
  const width = big ? 3840 : 960,
    height = big ? 2088 : 540,
    fps = 60
  const bitrate = process.argv.includes('--stress-filler') ? '220M' : '8M'
  ff(
    '-f',
    'lavfi',
    '-i',
    'color=c=0x234596:s=' + width + 'x' + height + ':r=60:d=6',
    '-vf',
    "drawbox=x=0:y=0:w=iw:h=ih:color=0xea451c:t=fill:enable='gte(t,3)',drawtext=fontfile='C\\:/Windows/Fonts/consola.ttf':text='%{n}':fontcolor=white:fontsize=48:x=10:y=10",
    '-an',
    '-c:v',
    'libx264',
    '-threads',
    '5',
    '-preset',
    'ultrafast',
    '-b:v',
    bitrate,
    '-maxrate',
    bitrate,
    '-minrate',
    bitrate,
    '-bufsize',
    bitrate,
    '-x264-params',
    'nal-hrd=cbr:vbv-init=1:scenecut=0:keyint=1200:min-keyint=1200',
    '-movflags',
    '+frag_keyframe+empty_moov',
    file,
  )
  const meta = inspect(file)
  assert.equal(meta.idr.length, 1)
  assert(meta.fillerPercent > 60)
  if (bitrate === '220M') {
    assert(meta.fillerPercent > 95)
    assert(Math.abs(meta.mbps - 220) < 2)
  }
  assert.equal(meta.frames, 360)
  const data = { frames: 360, fps, events: [], media: [fileInfo('screen.mp4')] }
  await js('qa.complete(' + JSON.stringify(data) + ')')
  const result = await js('(' + check.toString() + ')().catch(e=>({error:e.stack}))')
  if (result.error) throw Error(result.error)
  const { dst, ...report } = result
  console.log('old media', JSON.stringify(meta))
  console.log('preview', JSON.stringify(report))
  assert.equal(report.blanks, 0)
  assert(report.holds >= 60)
  assert(report.writes <= 5)
  assert(report.overlayOK && report.finalOK && report.lastStable && report.noStale)
  assert(report.playing && report.paused)
  const frame = ff(
    '-ss',
    '4.5',
    '-i',
    dst,
    '-frames:v',
    '1',
    '-vf',
    'scale=1:1',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    'pipe:1',
  )
  assert(frame[0] > 135 && frame[2] < 95, frame.toString('hex'))
  fs.writeFileSync(
    path.join(
      videos(),
      process.argv.includes('--stress-filler') ? 'issue1-stress.json' : 'issue1-preview.json',
    ),
    JSON.stringify({ source: meta, preview: report, exportColor: Array.from(frame) }, null, 2) + '\n',
  )
  console.log('ISSUE-1: 120 scrubs, real decoder, cached preview, settled final frame, independent export OK')
  assert(!main.isVisible())
}
async function check() {
  const s = qa.state,
    p = s.p,
    $ = s.$,
    view = $('view'),
    g = view.getContext('2d')
  const { waitForVisuals } = await import('./media.mjs')
  const delay = (ms) => new Promise((r) => setTimeout(r, ms))
  const wait = async (t) => {
    await waitForVisuals(p, qa.media, t)
    await delay(30)
    s.draw()
  }
  p.settings.padding = 0
  p.settings.radius = 0
  p.settings.auto = false
  p.settings.shadow = 0
  p.settings.resolution = '960'
  p.settings.quality = 0
  p.settings.fps = 30
  p.overlays.push({
    type: '缩放',
    id: crypto.randomUUID(),
    start: 0.5,
    end: 5.9,
    scale: 1.85,
    x: 0.5,
    y: 0.5,
    target: '录屏',
  })
  s.refresh()
  await s.updatePlan()
  s.seek(0.8)
  await wait(0.8)
  const color = () => Array.from(g.getImageData(view.width >> 1, view.height >> 1, 1, 1).data)
  const src = qa.media.get('screen.mp4').el
  const prop = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')
  let writes = 0,
    blanks = 0,
    holds = 0
  Object.defineProperty(src, 'currentTime', {
    configurable: true,
    get() {
      return prop.get.call(this)
    },
    set(t) {
      writes++
      return prop.set.call(this, t)
    },
  })
  const first = color()
  if (first[2] < 100 || first[0] > 120) throw Error('initial ' + first)
  for (let i = 0; i < 120; i++) {
    s.seek(i % 2 ? 1 + i / 400 : 4 + i / 100)
    const [r, g, b] = color()
    if (g > 160 || Math.max(r, b) < 90) blanks++
    if (view.dataset.waiting === 'true') holds++
  }
  s.seek(5.2)
  await wait(5.2)
  const last = color(),
    finalOK = last[0] > 150 && last[2] < 95 && Math.abs(src.currentTime - 5.2) < 0.025 && !src.seeking
  const scrubWrites = writes
  // While the source is waiting, changes to overlays must not repaint raw
  // pixels through a moved mask. The complete composited canvas is held.
  const before = view.toDataURL()
  s.seek(0.7)
  p.overlays[0].scale = 2.42
  s.draw()
  const overlayOK = view.toDataURL() === before
  await wait(0.7)
  delete src.currentTime
  $('play').click()
  await delay(590)
  const playing = s.playing && s.t > 0.94
  s.stop()
  const paused = !s.playing
  s.seek(0.7)
  await wait(0.7)
  // An actual interleaved drag must also repaint when the last seek finishes,
  // without requesting a manual draw or relying on one JS turn.
  const slider = $('scrub')
  let extraHolds = 0
  for (let i = 0; i < 40; i++) {
    slider.value = i % 2 ? 4.84 : 0.94
    slider.dispatchEvent(new Event('input'))
    await delay(9)
    const [r, g, b] = color()
    if (g > 160 || Math.max(r, b) < 90) blanks++
    if (view.dataset.waiting === 'true') extraHolds++
  }
  await waitForVisuals(p, qa.media, 4.84)
  await delay(50)
  const lastStable = color()[0] > 150 && Math.abs(src.currentTime - 4.84) < 0.015 && !view.dataset.waiting
  const dst = await qa.exportFilm(
    p,
    qa.media,
    () => {},
    () => false,
  )
  // Clear the project using the real editor and confirm old pixels are gone.
  await $('homeButton').onclick()
  const noStale = color()
    .slice(0, 3)
    .every((x) => x === 0)
  return {
    first,
    last,
    finalOK,
    lastStable,
    noStale,
    extraHolds,
    blanks,
    holds,
    overlayOK,
    playing,
    paused,
    writes: scrubWrites,
    dst,
  }
}
