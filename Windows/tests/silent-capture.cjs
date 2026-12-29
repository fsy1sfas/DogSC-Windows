'use strict'
// Native integration tests use a private WinRT compositor visual as the WGC source.
// No screen, global shortcuts, real input or sound device is accessed by this fixture.
const { spawn, execFileSync } = require('node:child_process')
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const root = path.join(__dirname, '..'),
  exe = path.join(root, 'build', 'visual-fixture.exe')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const command = (name, args) => execFileSync(name, args, { maxBuffer: 96 * 1024 * 1024, windowsHide: true })
const ff = (...args) => command('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', ...args])
const probe = (f) =>
  JSON.parse(command('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', f])).streams
const workspace = () => fs.mkdtempSync(path.join(root, 'qa', 'capture-fixture-'))
async function take(
  dir,
  name,
  {
    fps = 30,
    hevc = false,
    compact = false,
    region = [0, 0, 0, 0],
    master = false,
    scenario = '',
    run,
    software = false,
    binary = exe,
    delay = 1900,
  } = {},
) {
  const dest = path.join(dir, name + '.dogscwin')
  fs.mkdirSync(dest)
  const encoder = master ? command('where.exe', ['ffmpeg.exe']).toString().split(/\r?\n/)[0] : ''
  const args = [
    0,
    0,
    0,
    ...region,
    fps,
    0,
    0,
    +hevc,
    scenario,
    software ? 'software' : '',
    0,
    1,
    +compact,
    encoder,
  ].map(String)
  const child = spawn(binary, args, { cwd: dest, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
  let log = '',
    at = 0
  child.stdout.on('data', (b) => {
    log += b.toString()
    if (!at && log.includes('ready')) at = performance.now()
  })
  child.stderr.on('data', (b) => (log += b.toString()))
  child.stdin.on('error', () => {})
  const done = new Promise((resolve, reject) => {
    child.once('close', resolve)
    child.once('error', reject)
  })
  const timeout = setTimeout(() => {
    if (child.exitCode === null) child.kill()
  }, 45000)
  try {
    for (let i = 0; i < 600 && !at && child.exitCode === null; i++) await wait(25)
    if (!at) throw Error('no frame: ' + log)
    const send = (c) => child.stdin.write(c)
    if (run) await run({ dest, send, child, log: () => log, clock: () => (performance.now() - at) / 1000 })
    else await wait(delay)
    const elapsed = (performance.now() - at) / 1000
    if (child.exitCode === null) child.stdin.end('q')
    const status = await done
    if (status !== 0) throw Error('capture ' + status + ' ' + log)
    const src = path.join(dest, 'screen.mp4'),
      streams = probe(src),
      v = streams[0]
    assert.equal(streams.length, 1)
    assert.equal(v.codec_name, hevc ? 'hevc' : 'h264')
    const count = Number(log.match(/done (\d+)/)?.[1])
    assert.equal(+v.nb_read_frames, count)
    assert(Math.abs(+v.duration - count / fps) < 0.001)
    assert.deepEqual(
      fs.readdirSync(dest).filter((n) => /\.(wav|webm|weba)$/.test(n)),
      [],
    )
    const events = fs
      .readFileSync(path.join(dest, 'events.csv'), 'utf8')
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((row) => row.split(',').map(Number))
    return { src, dest, v, count, log, elapsed, events }
  } finally {
    clearTimeout(timeout)
    if (child.exitCode === null) child.kill()
  }
}
const pass = (id, why) => console.log('CHECK', id, why)
function inspect({ src, v, count }) {
  const rgb = ff('-i', src, '-vf', 'scale=160:90', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1')
  const stride = 160 * 90 * 3
  assert.equal(rgb.length / stride, count)
  const positions = new Set()
  let blue = 0
  for (let i = 0; i < rgb.length; i += stride) {
    const j = i + (20 * 160 + 50) * 3
    if (rgb[j + 2] > 180 && rgb[j] < 60 && rgb[j + 1] < 60) blue++
    for (const pixel of [0, 159, 89 * 160, 90 * 160 - 1]) {
      const k = i + 3 * pixel
      assert(rgb[k] > 160 && rgb[k + 2] > 155, 'source corner or letterbox changed')
    }
    let x = -1
    for (let u = 0; u < 160; u++) {
      const k = i + 3 * (33 * 160 + u)
      if (rgb[k] > 155 && rgb[k + 1] > 75 && rgb[k + 2] < 80) {
        x = u
        break
      }
    }
    if (x >= 0) positions.add(x)
  }
  assert(positions.size > 15, 'missing motion ' + positions.size)
  return { positions: positions.size, blue }
}
async function run() {
  const dir = workspace()
  console.log('fixture', path.basename(dir))
  let stamp = 0
  const a = await take(dir, 'timeline', {
    run: async ({ send, clock, log }) => {
      await wait(790)
      send('p')
      await wait(780)
      send('r')
      await wait(390)
      stamp = clock() - 0.78
      send('m')
      await wait(1240)
    },
  })
  const metrics = inspect(a)
  console.log('clock', a.elapsed, a.v.duration, a.log, metrics)
  assert.equal(metrics.blue, 0, 'paused pattern appears in recording')
  assert(Math.abs(a.elapsed - 0.78 - a.v.duration) < 0.12)
  assert(a.events.length === 1 && a.events[0][3] === 4 && Math.abs(a.events[0][0] - stamp) < 0.15)
  pass(
    'REC-03',
    'WinRT 合成面走 WGC，暂停 780 ms，录制时长偏差 ' +
      Math.round(Math.abs(a.elapsed - 0.78 - a.v.duration) * 1000) +
      ' ms，逐帧无暂停蓝色图案',
  )
  pass('REC-10', 'WGC 采集独立动态合成面，原生 H.264 录制 ' + a.count + ' 帧，完整解码且四角无黑边')
  pass('REC-22', '录制中设备均关闭，目录仅含屏幕与事件记录，FFprobe 仅识别视频流')
  const b = await take(dir, 'sixty', { fps: 60 })
  const motion = inspect(b)
  assert.equal(a.v.r_frame_rate, '30/1')
  assert.equal(b.v.r_frame_rate, '60/1')
  pass(
    'REC-14',
    '30 / 60 fps 两次完整解码，帧数与时间轴一致，检测到 ' +
      metrics.positions +
      ' / ' +
      motion.positions +
      ' 个移动位置',
  )
  const crop = await take(dir, 'region', { region: [130, 260, 640, 180], delay: 1150 })
  assert.equal(crop.v.width, 640)
  assert.equal(crop.v.height, 180)
  const rgb = ff('-i', crop.src, '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1')
  for (let i = 0; i < rgb.length; i += 3)
    if (rgb[i] > 55 || rgb[i + 1] < 135 || rgb[i + 2] > 125)
      throw Error('outside crop ' + rgb.subarray(i, i + 3))
  pass('REC-05', 'WGC 私有画面 GPU 裁切 640×180 绿色选区，解码逐像素核对，没有外部品红色或橙色')
  const normal = await take(dir, 'hevc', { hevc: true, delay: 3200 }),
    small = await take(dir, 'compact', { hevc: true, compact: true, delay: 3200 })
  assert.equal(normal.v.width, 960)
  assert.equal(normal.v.height, 540)
  for (const k of ['width', 'height', 'r_frame_rate', 'codec_name']) assert.equal(normal.v[k], small.v[k])
  ff('-i', normal.src, '-f', 'null', '-')
  ff('-i', small.src, '-f', 'null', '-')
  pass('REC-11', '原生 HEVC 动态测试图全部解码通过')
  console.log('HEVC', normal.v.bit_rate, small.v.bit_rate)
  assert(+normal.v.bit_rate > +small.v.bit_rate)
  pass(
    'REC-13',
    '相同 960×540 30 fps 动态合成源，HEVC 正常 / 紧凑 ' +
      normal.v.bit_rate +
      ' / ' +
      small.v.bit_rate +
      ' bps',
  )
  const master = await take(dir, 'master', { master: true })
  const file = path.join(master.dest, 'screen-master.mov'),
    video = probe(file)[0]
  assert.equal(video.codec_name, 'prores')
  assert.equal(video.pix_fmt, 'yuv422p10le')
  assert.equal(+video.nb_read_frames, master.count)
  ff('-i', file, '-f', 'null', '-')
  pass(
    'REC-12',
    'NV12 采集分送 ProRes 422 MOV 和 H.264 编辑副本，' +
      master.count +
      ' 帧，逐帧解码，源保留 8 位 4:2:0 限制',
  )
}
module.exports = { take, workspace, inspect }
if (require.main === module)
  run().catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
