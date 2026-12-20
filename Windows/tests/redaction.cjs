// Deterministic source: continuous checkerboard. Inspect actual decoded pixels,
// not just the timestamps stored on a clip.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args], { maxBuffer: 33554432 })
module.exports = async ({ app, js, startFolder, fileInfo }) => {
  const folder = await startFolder()
  const src = path.join(folder, 'fixture.mp4')
  ff(
    '-f',
    'lavfi',
    '-i',
    'nullsrc=s=640x360:r=30:d=10,geq=lum=if(mod(floor(X/8)+floor(Y/8)\\,2)\\,230\\,24):cb=128:cr=128',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-pix_fmt',
    'yuv420p',
    src,
  )
  const f = fileInfo('fixture.mp4')
  const output = await js('(' + redaction.toString() + ')(' + JSON.stringify(f) + ')')
  const b = ff('-i', output, '-vf', 'crop=136:100:572:310,format=gray', '-f', 'rawvideo', 'pipe:1')
  const size = 13600
  assert.equal(b.length, 240 * size)
  let stats = []
  for (let j = 0; j < 240; j++) {
    let sum = 0,
      sq = 0
    for (const v of b.subarray(j * size, (j + 1) * size)) {
      sum += v
      sq += v * v
    }
    stats.push(Math.sqrt(Math.max(0, sq / size - (sum / size) ** 2)))
  }
  const masked = stats.flatMap((s, i) => (s < 25 ? [i] : []))
  console.log(
    'EDIT-05',
    JSON.stringify({
      frames: stats.length,
      first: masked[0],
      last: masked.at(-1),
      count: masked.length,
      boundaryContrast: [59, 60, 119, 120].map((i) => +stats[i].toFixed(2)),
    }),
  )
  assert.deepEqual(
    masked,
    Array.from({ length: 60 }, (_, i) => 60 + i),
  )
  for (let i = 0; i < 240; i++) if (i < 60 || i >= 120) assert(stats[i] > 85, 'unexpectedly obscured at ' + i)
  console.log('PASS EDIT-05')
  const edited = await js('(' + editedMask.toString() + ')()')
  const data = ff('-i', edited, '-vf', 'crop=100:80:590:320,format=gray', '-f', 'rawvideo', 'pipe:1')
  assert.equal(data.length, 150 * 8000)
  for (let j = 0; j < 150; j++) {
    const patch = data.subarray(j * 8000, (j + 1) * 8000)
    let lo = 255,
      hi = 0
    for (const n of patch) {
      lo = Math.min(lo, n)
      hi = Math.max(hi, n)
    }
    assert(j >= 30 && j < 90 ? hi - lo < 35 : hi - lo > 140, 'mask frame ' + j + ' contrast ' + (hi - lo))
  }
  console.log('CHECK EDIT-07 裁去头 2 秒，2 倍速，遮挡起点定格 1 秒，中央裁切，150 帧中仅 30–89 帧遮挡')
}
async function editedMask() {
  const m = await import('./model.mjs'),
    p = qa.state.p
  m.speed(p, p.clips[0].id, 2)
  m.freeze(p, 1, 1)
  Object.assign(p.settings, { cropX: 15, cropY: 15, cropW: 70, cropH: 70 })
  return qa.exportFilm(
    p,
    qa.media,
    () => {},
    () => false,
  )
}
async function redaction(file) {
  const { loadMedia } = await import('./media.mjs'),
    m = await import('./model.mjs')
  const rec = await loadMedia(file)
  qa.media.set(file.name, rec)
  const p = qa.state.p,
    a = { name: file.name, kind: 'video', duration: 10, w: 640, h: 360 },
    c = m.newClip(a)
  p.assets = [a]
  p.clips = [c]
  Object.assign(p.settings, {
    aspect: '16:9',
    padding: 0,
    radius: 0,
    shadow: 0,
    resolution: '720p',
    fps: 30,
    auto: false,
  })
  p.overlays = [{ id: m.uid(), start: 4, end: 6, type: '柔化', x: 0.5, y: 0.5, w: 0.35, h: 0.4, strength: 28 }]
  m.trim(p, c.id, 'in', 2)
  return qa.exportFilm(
    p,
    qa.media,
    () => {},
    () => false,
  )
}
