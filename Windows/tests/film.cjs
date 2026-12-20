const { execFileSync: exec } = require('node:child_process'),
  assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path')
const ff = (...args) => exec('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', ...args], { maxBuffer: 67108864 })
const probe = (file) =>
  JSON.parse(exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file])).streams
function check(id, value) {
  console.log('CHECK ' + id + ' ' + value)
}
module.exports = async ({ app, js, startFolder, fileInfo, videos, long }) => {
  const folder = await startFolder()
  const fixture = path.join(folder, 'sample.mp4')
  const dur = long ? 1800 : 4
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=320x180:r=30:d=' + dur,
    '-f',
    'lavfi',
    '-i',
    'sine=f=500:r=48000:d=' + dur,
    '-af',
    "volume=0.8:enable='between(t,0,1800)'",
    '-preset',
    'ultrafast',
    '-c:v',
    'libx264',
    '-crf',
    '24',
    '-threads',
    '4',
    '-c:a',
    'aac',
    fixture,
  )
  const f = fileInfo('sample.mp4')
  await js('(' + load.toString() + ')(' + JSON.stringify(f) + ',' + dur + ')')
  const output = (args, cancel = false) =>
    js('(' + render.toString() + ')(' + JSON.stringify(args) + ',' + cancel + ')')
  if (long) {
    let peak = 0
    const tick = setInterval(() => {
      peak = Math.max(
        peak,
        app.getAppMetrics().reduce((n, p) => n + p.memory.workingSetSize, 0),
      )
    }, 700)
    const start = Date.now(),
      dst = await output({ resolution: '原始素材' })
    clearInterval(tick)
    const [v, a] = probe(dst)
    assert.equal(+v.nb_frames, 54000)
    assert(Math.abs(v.duration - a.duration) < 0.035)
    const tail = ff(
      '-ss',
      '1799.5',
      '-i',
      dst,
      '-vf',
      'scale=64:36',
      '-pix_fmt',
      'gray',
      '-f',
      'rawvideo',
      'pipe:1',
    )
    assert(tail.length >= 14 * 64 * 36)
    ff('-i', dst, '-f', 'null', '-')
    check(
      'OUT-08',
      '30 分钟 320×180 测试片，54000 帧，完整解码，尾段可读。音视频轨长度差 ' +
        Math.round(1000 * Math.abs(v.duration - a.duration)) +
        ' ms，进程组工作集采样峰值 ' +
        Math.ceil(peak / 1024) +
        ' MiB，导出耗时 ' +
        Math.round((Date.now() - start) / 1000) +
        ' s',
    )
    return
  }
  const oldFiles = new Set(fs.readdirSync(videos()))
  assert.equal(await output({}, true), 'cancelled')
  assert(!fs.readdirSync(videos()).some((x) => !oldFiles.has(x) && x.endsWith('.tmp')))
  const avc = await output({ resolution: '720p' })
  const checkAV = (dst, codec, n) => {
    const streams = probe(dst),
      v = streams.find((s) => s.codec_type === 'video'),
      a = streams.find((s) => s.codec_type === 'audio')
    assert.equal(v.codec_name, codec)
    assert.equal(+v.nb_frames, n)
    assert.equal(a.codec_name, 'aac')
    assert(Math.abs(+a.duration - +v.duration) < 1 / 30)
    ff('-i', dst, '-f', 'null', '-')
    return v
  }
  checkAV(avc, 'h264', 120)
  check('OUT-06', '中途取消后临时文件清空，重试导出 120 帧可完整解码')
  const hevc = await output({ codec: 'hevc' })
  checkAV(hevc, 'hevc', 120)
  check('OUT-02', 'HEVC + AAC，120 帧，完整解码')
  const m4a = await output({ codec: 'audio' })
  const a = probe(m4a)
  assert.equal(a.length, 1)
  assert.equal(a[0].codec_name, 'aac')
  assert(Math.abs(a[0].duration - 4) < 1 / 30)
  const wav = ff('-i', m4a, '-ac', '1', '-f', 'f32le', 'pipe:1')
  const data = new Float32Array(wav.buffer, wav.byteOffset, wav.length / 4)
  const rms = Math.sqrt(data.reduce((n, x) => n + x * x, 0) / data.length)
  assert(rms > 0.01)
  check('OUT-03', '仅 AAC，' + a[0].duration + ' 秒，合成测试音 RMS ' + rms.toFixed(3))
  const quality = []
  for (const q of [0, 1, 2]) {
    const dst = await output({ codec: 'avc', quality: q, resolution: '1080p' })
    const v = checkAV(dst, 'h264', 120)
    quality.push(+v.bit_rate)
  }
  assert(quality[0] < quality[1] && quality[1] < quality[2])
  check(
    'OUT-04',
    '三档 H.264 实测码率 ' + quality.map((n) => Math.round(n / 1000)).join(' / ') + ' kbps，均 120 帧',
  )
  const uhd = await output({ fps: 60, resolution: '4K', quality: 1 })
  const v = checkAV(uhd, 'h264', 240)
  assert.equal(v.width, 3840)
  assert.equal(v.height, 2160)
  assert.equal(v.avg_frame_rate, '60/1')
  check('OUT-05', '测试图放大合成到 3840×2160，60 FPS，解码 240 帧及 AAC')
}
async function load(f, duration) {
  const { loadMedia } = await import('./media.mjs'),
    m = await import('./model.mjs')
  const rec = await loadMedia(f)
  qa.media.set(f.name, rec)
  const p = qa.state.p,
    a = { name: f.name, kind: 'video', duration, w: 320, h: 180 }
  p.assets = [a]
  p.clips = [m.newClip(a)]
  Object.assign(p.settings, {
    aspect: '16:9',
    padding: 0,
    radius: 0,
    shadow: 0,
    resolution: '720p',
    fps: 30,
    auto: false,
  })
}
async function render(options, cancel) {
  const p = qa.state.p
  Object.assign(p.settings, options)
  let stop = false
  try {
    return await qa.exportFilm(
      p,
      qa.media,
      (v) => {
        if (v > 0.15 && cancel) stop = true
      },
      () => stop,
    )
  } catch (e) {
    if (stop && e.message.includes('取消')) return 'cancelled'
    throw e
  }
}
