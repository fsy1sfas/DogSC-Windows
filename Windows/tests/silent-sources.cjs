const { take, workspace, inspect } = require('./silent-capture.cjs')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
function pixels(file) {
  return execFileSync(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-xerror',
      '-i',
      file,
      '-vf',
      'scale=48:27',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    { windowsHide: true, maxBuffer: 3000000 },
  )
}
function at(p, index, x = 12, y = 12) {
  const start = (index * 48 * 27 + y * 48 + x) * 3
  return Array.from(p.subarray(start, start + 3))
}
async function verify() {
  const folder = workspace()
  const cover = await take(folder, 'cover', { scenario: 'cover', delay: 940 })
  const under = await take(folder, 'occluded', { scenario: 'occluded', delay: 1540 })
  const screen = pixels(cover.src)
  assert(at(screen, cover.count - 1)[2] > 192)
  const motion = inspect(under)
  assert.equal(motion.blue, 0)
  console.log(
    'SIM REC-02 WGC parent view blue at source, occluded child only shows green with ' +
      motion.positions +
      ' moving target positions. No real HWND.',
  )
  const pointer = await take(folder, 'clicks', { scenario: 'pointer', delay: 1450 })
  const events = pointer.events.filter((row) => row[3] === 1)
  assert.deepEqual(
    events.map((e) => e.slice(1, 3)),
    [
      [0.25, 0.25],
      [0.75, 0.75],
    ],
  )
  console.log('SIM REC-19 two injected clicks, held buttons and toolbar stop excluded')
  const recording = await take(folder, 'resized', { scenario: 'resize', delay: 2550 })
  const frames = pixels(recording.src)
  console.log(recording.log, at(frames, recording.count - 1), recording.count)
  assert.equal(+recording.v.width, 960)
  assert.equal(+recording.v.height, 540)
  assert(recording.log.includes('sourceSize 720 480') && recording.log.includes('sourceSize 960 540'))
  const [r, g, b] = at(frames, recording.count - 1)
  assert(r > 200 && g > 145 && b < 80)
  for (let i = 0; i < recording.count; i++) {
    const [red, green] = at(frames, i)
    assert(red > 60 || green > 90, 'blank frame ' + i)
  }
  console.log(
    'SIM REC-08 two WGC size changes with pause of visual updates, no blank frames, last frame yellow',
  )
}
verify().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
