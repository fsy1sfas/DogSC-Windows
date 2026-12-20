const { execFileSync: exec } = require('node:child_process'),
  assert = require('node:assert/strict')
const path = require('node:path')
const ff = (...args) => exec('ffmpeg', ['-v', 'error', '-xerror', '-nostdin', ...args], { maxBuffer: 2 ** 26 })
module.exports = async ({ js, startFolder, fileInfo }) => {
  const folder = await startFolder(),
    base = path.join(folder, 'base.mp4')
  ff('-f', 'lavfi', '-i', 'color=black:s=320x180:d=3:r=30', '-c:v', 'libx264', base)
  ff(
    ...['red', 'lime', 'blue'].flatMap((c) => ['-f', 'lavfi', '-i', 'color=' + c + ':s=160x90:d=1:r=30']),
    '-filter_complex',
    '[0:v][1:v][2:v]concat=n=3:v=1:a=0',
    '-c:v',
    'libx264',
    path.join(folder, 'colors.mp4'),
  )
  ff(
    ...[440, 880, 1320].flatMap((f) => ['-f', 'lavfi', '-i', 'sine=f=' + f + ':r=48000:d=1']),
    '-filter_complex',
    '[0:a][1:a][2:a]concat=n=3:v=0:a=1',
    path.join(folder, 'tones.wav'),
  )
  const files = ['base.mp4', 'colors.mp4', 'tones.wav'].map(fileInfo)
  const { out, shown } = await js('(' + renderTest.toString() + ')(' + JSON.stringify(files) + ')')
  const b = ff('-i', out, '-vf', 'scale=160:90', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1')
  const stride = 160 * 90 * 3
  assert.equal(b.length, stride * 60)
  const captions = []
  for (let i = 0; i < 60; i++) {
    const rgb = Array.from(b.subarray(i * stride + (45 * 160 + 80) * 3, i * stride + (45 * 160 + 80) * 3 + 3))
    assert(rgb[i < 30 ? 0 : 2] > 190 && rgb[1] < 50, 'frame ' + i + ' ' + rgb)
    let whites = 0
    for (let j = i * stride + 160 * 68 * 3; j < (i + 1) * stride; j += 3)
      if (b[j] > 140 && b[j + 1] > 140 && b[j + 2] > 140) whites++
    if (whites > 3) captions.push(i)
  }
  const pcm = ff('-i', out, '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1')
  const x = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4)
  const hz = (s) => {
    let n = 0
    for (let i = s + 1; i < s + 24000; i++) if (x[i - 1] <= 0 && x[i] > 0) n++
    return 2 * n
  }
  const first = hz(8000),
    last = hz(56000)
  assert(Math.abs(first - 440) < 5 && Math.abs(last - 1320) < 5, 'tone ' + first + '/' + last)
  console.log(
    'CHECK EDIT-18 前后两段音频 ' +
      first +
      ' / ' +
      last +
      ' Hz，60 帧画中画只含红、蓝，已删绿色和 880 Hz 未重播',
  )
  const expected = Array.from({ length: 15 }, (_, i) => i + 12)
  assert.deepEqual(captions, expected)
  assert.deepEqual(shown, expected)
  console.log('CHECK OUT-07 底部字幕像素在预览和导出均仅出现于第 12–26 帧，逐帧对照 60 帧')
}
async function renderTest(files) {
  const { loadMedia } = await import('./media.mjs'),
    m = await import('./model.mjs'),
    { makeRenderer } = await import('./render.mjs')
  const p = qa.state.p
  for (const f of files) {
    const rec = await loadMedia(f)
    qa.media.set(f.name, rec)
    p.assets.push({
      name: f.name,
      w: rec.w,
      h: rec.h,
      duration: 3,
      kind: f.name.endsWith('wav') ? 'music' : 'video',
    })
  }
  p.clips = [m.newClip(p.assets[0])]
  Object.assign(p.settings, {
    padding: 0,
    radius: 0,
    shadow: 0,
    resolution: '720p',
    fps: 30,
    auto: false,
    capHeight: 85,
    capSize: 10,
  })
  const a = { start: 0, end: 3, x: 0.5, y: 0.5, w: 0.35, radius: 0, rz: 0, fade: false }
  p.overlays = [
    { ...a, id: m.uid(), type: '画中画', asset: 'colors.mp4', volume: 0 },
    { ...a, id: m.uid(), type: '声音', asset: 'tones.wav', volume: 1 },
  ]
  const drop = m.split(p, 1)
  m.split(p, 2)
  m.remove(p, drop.id)
  p.captions = [{ id: m.uid(), type: '字幕', text: 'FRAME 12', start: 0.4, end: 0.9 }]
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 180
  const render = makeRenderer(),
    shown = []
  for (let j = 0; j < 60; j++) {
    render(canvas, p, j / 30, qa.media, null)
    const data = canvas.getContext('2d').getImageData(0, 136, 320, 44).data
    if (data.some((v, i) => i % 4 === 0 && v > 140 && data[i + 1] > 140 && data[i + 2] > 140)) shown.push(j)
  }
  return {
    out: await qa.exportFilm(
      p,
      qa.media,
      () => {},
      () => false,
    ),
    shown,
  }
}
