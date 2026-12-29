const { _electron } = require('playwright-core'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { execFileSync: exec } = require('node:child_process')
const root = path.resolve(__dirname, '..'),
  dir = path.join(root, 'qa', 'camera-' + Date.now())
fs.mkdirSync(dir, { recursive: true })
let app, w
const $ = (s) => w.locator(s)
const cmd = (...a) => exec('ffmpeg', ['-v', 'error', '-xerror', '-nostdin', ...a], { maxBuffer: 33554432 })
async function run() {
  app = await _electron.launch({
    cwd: root,
    args: [
      root,
      ...(process.argv.includes('--silent') ? ['--test-ui-hidden', '--mute-audio'] : []),
      '--user-data-dir=' + path.join(dir, 'profile'),
      '--use-fake-device-for-media-stream',
    ],
  })
  w = await app.firstWindow()
  if (process.argv.includes('--silent'))
    assert(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => !w.isVisible())),
    )
  w.setDefaultTimeout(process.argv.includes('--silent') ? 18000 : 7000)
  w.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 300))
  })
  await app.evaluate(({ app, dialog }, dir) => {
    app.setPath('videos', dir)
    dialog.showSaveDialog = async () => ({ filePath: dir + '/cam.mp4' })
  }, dir)
  await $('#arm').click()
  await $('#endTour').click()
  await w.evaluate(() => {
    const media = navigator.mediaDevices
    window.qaStreams = []
    Object.defineProperty(media, 'getUserMedia', {
      value: async (config) => {
        const c = document.createElement('canvas')
        c.width = 640
        c.height = 360
        const ctx = c.getContext('2d')
        const draw = () => {
          ctx.fillStyle = '#ff2405'
          ctx.fillRect(0, 0, 320, 360)
          ctx.fillStyle = '#153cff'
          ctx.fillRect(320, 0, 320, 360)
          ctx.fillStyle = 'white'
          ctx.fillRect((performance.now() / 5) % 600, 180, 30, 30)
        }
        draw()
        const timer = setInterval(draw, 30)
        const s = c.captureStream(30)
        if (config.audio) {
          const audio = new AudioContext({ sampleRate: 48000 })
          await audio.resume()
          const tone = audio.createOscillator(),
            sink = audio.createMediaStreamDestination(),
            gain = audio.createGain()
          gain.gain.value = 0.2
          tone.frequency.value = 660
          tone.connect(gain).connect(sink)
          tone.start()
          s.addTrack(sink.stream.getAudioTracks()[0])
        }
        window.qaStreams.push(s)
        return s
      },
    })
  })
  await $('[data-tab="camera"]').click()
  await $('#mic').check()
  await $('#enable').click()
  await $('#targets video').waitFor()
  const noteEvent = app.waitForEvent('window')
  await $('#memo').click()
  const note = await noteEvent
  await note
    .locator('textarea')
    .fill('Test 01\nTest 02\nTest 03\nTest 04\nTest 05\nTest 06\nTest 07\nTest 08\nTest 09')
  await note.locator('#lg').click()
  await note.locator('#go').click()
  await note.waitForTimeout(480)
  assert(
    await note
      .locator('textarea')
      .evaluate((e) => e.scrollTop > 0 && parseFloat(getComputedStyle(e).fontSize) > 22),
  )
  await $('#start').click()
  await $('#record').waitFor()
  await w.waitForTimeout(1600)
  await $('#stop').click()
  await $('#editRec').waitFor()
  await w.keyboard.press('Escape')
  await $('[data-recent]').first().waitFor()
  await $('#memo').click()
  await w.waitForTimeout(300)
  const second = app.waitForEvent('window')
  await $('#memo').click()
  const reopened = await second
  assert((await reopened.locator('textarea').inputValue()).includes('Test 09'))
  await $('#memo').click()
  await $('[data-recent]').first().click()
  await $('#view').waitFor()
  await $('#export').click()
  await $('#out-resolution').selectOption('720p')
  await $('#confirm').click()
  await $('#modal').waitFor({ state: 'hidden', timeout: 20000 })
  const out = path.join(dir, 'cam.mp4')
  const streams = JSON.parse(exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', out])).streams
  assert(streams.find((x) => x.codec_name === 'aac'))
  assert(streams.find((x) => x.codec_name === 'h264'))
  const rgb = cmd('-i', out, '-vf', 'scale=160:90', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1')
  for (let i = 0; i < rgb.length; i += 160 * 90 * 3) {
    assert(rgb[i + 3 * (20 * 160 + 40)] > 170)
    assert(rgb[i + 3 * (20 * 160 + 120) + 2] > 170)
  }
  const audio = cmd('-i', out, '-vn', '-t', '1', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1')
  const samples = new Float32Array(audio.buffer, audio.byteOffset, audio.length / 4)
  // AAC preroll has near-zero residuals. Measure the tone itself.
  const amplitude = (f) => {
    let x = 0,
      y = 0
    for (let i = 0; i < samples.length; i++) {
      const phase = (2 * Math.PI * f * i) / 48000
      x += Math.cos(phase) * samples[i]
      y += Math.sin(phase) * samples[i]
    }
    return (2 * Math.hypot(x, y)) / samples.length
  }
  assert(amplitude(660) > 0.1 && amplitude(660) > 20 * Math.max(amplitude(550), amplitude(770)))
  assert(
    await w.evaluate(() =>
      window.qaStreams.every((s) => s.getTracks().every((t) => t.readyState === 'ended')),
    ),
  )
  console.log('CHECK REC-20 提词器滚动、调大字号、关闭和重开文稿，合成视频的左右色块不受影响')
  console.log(
    'CHECK AV-06 虚拟相机红蓝试卡与 660 Hz 合成声，Esc 保留工程，重开导出有画面和声音，真实设备另测',
  )
  console.log('CHECK REC-17 完成卡 Esc 保留后能重开，回车和 5 秒内撤销删除见独立包测试')
  await app.close()
}
run().catch(async (e) => {
  console.error(e)
  if (w && !w.isClosed())
    console.log(
      (
        await w
          .locator('#toast')
          .textContent()
          .catch(() => '')
      )?.slice(0, 200),
    )
  if (app) await app.evaluate(({ app }) => app.exit(1)).catch(() => {})
  process.exitCode = 1
})
