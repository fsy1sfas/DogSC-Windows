const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { execFileSync: exec } = require('node:child_process')
function signal(file, hz, gains) {
  const n = 48000 * gains.length,
    b = Buffer.alloc(44 + n * 2)
  b.write('RIFF')
  b.writeUInt32LE(n * 2 + 36, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(48000, 24)
  b.writeUInt32LE(96000, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++)
    b.writeInt16LE(
      Math.round(32767 * gains[Math.floor(i / 48000)] * Math.sin((2 * Math.PI * hz * i) / 48000)),
      44 + 2 * i,
    )
  fs.writeFileSync(file, b)
}
function measure(file) {
  const samples = exec('ffmpeg', [
    '-v',
    'error',
    '-xerror',
    '-i',
    file,
    '-ac',
    '1',
    '-ar',
    '48000',
    '-f',
    'f32le',
    'pipe:1',
  ])
  const x = new Float32Array(samples.buffer, samples.byteOffset, samples.length / 4)
  const amp = (freq, sec) => {
    let a = 0,
      b = 0
    for (let j = 0; j < 9600; j++) {
      const v = x[j + Math.round(sec * 48000)],
        w = (2 * Math.PI * freq * j) / 48000
      a += v * Math.sin(w)
      b += v * Math.cos(w)
    }
    return Math.hypot(a, b) / 4800
  }
  const rms = (sec) =>
    Math.sqrt(x.slice(sec * 48000, (sec + 0.25) * 48000).reduce((v, a) => v + a * a, 0) / 12000)
  return { amp, rms, peak: x.reduce((v, n) => Math.max(v, Math.abs(n)), 0) }
}
module.exports = async ({ js, startFolder, fileInfo }) => {
  const folder = await startFolder()
  for (const [name, hz, gains] of [
    ['system', 480, [0.13, 0.13, 0.13]],
    ['mic', 780, [0, 0.16, 0]],
    ['levels', 510, [0.05, 0.25, 0.05]],
  ])
    signal(path.join(folder, name + '.wav'), hz, gains)
  const files = ['system.wav', 'mic.wav', 'levels.wav'].map(fileInfo)
  const results = await js(
    '(' + run.toString() + ')(' + JSON.stringify(files) + ').catch(e=>({error:e.message,stack:e.stack}))',
  )
  if (results.error) throw Error(results.error + results.stack)
  const { single, voice, plain, duck, normalized, preview } = results
  const s = measure(single),
    v = measure(voice),
    a = measure(plain),
    b = measure(duck),
    n = measure(normalized)
  assert(Math.abs(s.amp(780, 1.2)) < 0.001 && s.amp(480, 1.2) > 0.09)
  assert(Math.abs(v.amp(480, 1.2)) < 0.001 && v.amp(780, 1.2) > 0.09)
  assert(Math.abs(preview[0] - 0.3) < 0.001 && preview[1] === 0)
  console.log('CHECK AV-10 480 和 780 Hz 两条合成音轨逐一静音，预览增益和 AAC 解码频段通过')
  const ratio = b.amp(480, 1.25) / a.amp(480, 1.25),
    back = b.amp(480, 2.6) / a.amp(480, 2.6)
  assert(Math.abs(ratio - 0.32) < 0.05 && Math.abs(back - 1) < 0.07 && Math.abs(preview[2] - 0.32) < 0.01)
  console.log(
    'CHECK AV-11 旁白期间背景音振幅降至 ' +
      Math.round(ratio * 100) +
      '%，结束后恢复 ' +
      Math.round(back * 100) +
      '%，预览跟随同一包络',
  )
  const r = n.rms(0.17) / n.rms(1.17)
  assert(Math.abs(1 - r) < 0.05 && n.peak < 0.99)
  console.log('CHECK AV-12 5 倍强弱差的测试音经均衡后 RMS 比值 ' + r.toFixed(3) + '，峰值 ' + n.peak.toFixed(3))
}
async function run(files) {
  const m = await import('./model.mjs'),
    api = await import('./media.mjs')
  const p = qa.state.p,
    a = { name: 'base', system: files[0].name, mic: files[1].name, kind: 'video', duration: 3 }
  p.assets = [a]
  p.clips = [m.newClip(a)]
  p.settings.codec = 'audio'
  for (const f of files) {
    const rec = await api.loadMedia(f)
    qa.media.set(f.name, rec)
    await api.waveform(rec)
  }
  const call = async (options) => {
    Object.assign(p.settings, options)
    return api.exportFilm(
      p,
      qa.media,
      () => {},
      () => false,
    )
  }
  const r = {}
  r.single = await call({ mic: 0, system: 1 })
  p.settings.system = 0.3
  api.sync(p, qa.media, 1.3, false, true)
  r.preview = files.slice(0, 2).map((f) => qa.media.get(f.name).el.volume)
  r.voice = await call({ mic: 1, system: 0 })
  r.plain = await call({ mic: 1, system: 1 })
  r.duck = await call({ duck: true })
  api.sync(p, qa.media, 1.3, false, true)
  r.preview.push(qa.media.get(files[0].name).el.volume)
  a.system = files[2].name
  r.normalized = await call({ mic: 0, duck: false, normal: true })
  return r
}
