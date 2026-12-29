const fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict')
const { _electron } = require('playwright-core')
const { execFileSync: exec } = require('node:child_process')
const pass = (id, detail) => console.log('CHECK ' + id + ' ' + detail)
const probe = (file) =>
  JSON.parse(exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file])).streams
const frames = (file) =>
  exec(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-xerror',
      '-i',
      file,
      '-vf',
      'scale=128:72',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    { maxBuffer: 2 ** 26 },
  )
const root = path.resolve(__dirname, '..'),
  stage = process.env.PACKAGE_PATH || fs.readFileSync(path.join(root, 'build', 'last.txt'), 'utf8').trim()
const dest = path.join(root, 'qa', 'portable-check-' + Date.now())
fs.mkdirSync(dest, { recursive: true })
let app
async function run() {
  app = await _electron.launch({
    executablePath: path.join(stage, 'DogSC-Windows.exe'),
    args: ['--user-data-dir=' + path.join(dest, 'user-data')],
    timeout: 18000,
  })
  const w = await app.firstWindow()
  w.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 220))
  })
  w.on('pageerror', (e) => console.error('renderer:', e.message))
  await w.locator('#wheel').waitFor({ timeout: 5000 })
  await w.screenshot({ path: path.join(dest, 'island.png') })
  const target = await app.evaluate(
    async ({ app, BrowserWindow, dialog }, [dest, target]) => {
      app.setPath('videos', dest)
      dialog.showSaveDialog = async () => ({ filePath: dest + '/out.mp4' })
      const win = (global.dogTestTarget = new BrowserWindow({
        width: 1040,
        height: 586,
        show: false,
        frame: false,
        webPreferences: { backgroundThrottling: false },
      }))
      await win.loadFile(target)
      win.setTitle('DogSC QA Sample 415')
      win.showInactive()
      return win.getNativeWindowHandle().readUInt32LE()
    },
    [dest, path.join(root, 'tests', 'target.html')],
  )
  assert.match(await w.locator('#wheel').textContent(), /屏幕/)
  const wheel = w.locator('#wheel')
  await wheel.hover()
  await w.mouse.wheel(0, 100)
  await w.waitForTimeout(260)
  assert.match(await wheel.textContent(), /窗口/)
  await w.mouse.wheel(0, -100)
  await w.waitForTimeout(260)
  assert.match(await wheel.textContent(), /屏幕/)
  await w.locator('#wheel').click()
  pass('REC-01', '滚轮正反切换和点按选择窗口，麦克风、相机及系统音默认关闭')
  assert.match(await w.locator('#wheel').textContent(), /窗口/)
  await w.locator('#arm').click()
  await w.locator('#endTour').click()
  const pick = w.locator('.target').filter({ hasText: 'DogSC QA Sample 415' })
  await pick.waitFor({ timeout: 6000 })
  assert.equal(await pick.count(), 1)
  await pick.click()
  for (const id of ['camera', 'mic', 'system']) assert.equal(await w.locator('#' + id).isChecked(), false)
  await w.locator('#countdown').check()
  await w.locator('#start').click()
  await w.waitForFunction(() => document.querySelector('#count')?.textContent === '1')
  await w.locator('#cancelCount').click()
  await w.waitForTimeout(1100)
  assert(
    !fs.existsSync(path.join(dest, 'DogSC')) ||
      !fs.readdirSync(path.join(dest, 'DogSC')).some((n) => n.endsWith('.dogscwin')),
  )
  assert(await w.locator('#home').isVisible())
  pass('REC-07', '倒计时第 1 秒时取消，未创建录屏工程，随后可以重新开录')
  await w.locator('#countdown').uncheck()
  await w.locator('#start').click()
  await w.waitForFunction(
    () =>
      document.querySelector('#clock').textContent.startsWith('00:0') &&
      document.querySelector('#clock').textContent !== '00:00.00',
    null,
    { timeout: 12000 },
  )
  const elapsed = () => w.locator('#clock').evaluate((el) => Number(el.dataset.seconds))
  await app.evaluate(async ({ BrowserWindow }) => {
    const t = global.dogTestTarget,
      rect = t.getBounds()
    const cover = (global.cover = new BrowserWindow({
      x: rect.x + 140,
      y: rect.y + 150,
      width: 360,
      height: 260,
      show: false,
      frame: false,
      backgroundColor: '#ff00ff',
      alwaysOnTop: true,
    }))
    await cover.loadURL('data:text/html,<style>body{background:magenta}</style>')
    cover.showInactive()
  })
  await w.waitForTimeout(800)
  await w.locator('#pause').click()
  await w.waitForTimeout(160)
  const paused = await elapsed()
  await app.evaluate(() =>
    global.dogTestTarget.webContents.executeJavaScript("document.body.style.background='blue'"),
  )
  await w.waitForTimeout(450)
  assert.equal(await elapsed(), paused)
  await app.evaluate(() =>
    global.dogTestTarget.webContents.executeJavaScript("document.body.style.background=''"),
  )
  await w.waitForTimeout(150)
  await w.locator('#pause').click()
  await w.waitForTimeout(310)
  const stamp = await elapsed()
  await w.keyboard.press('Control+Alt+m')
  await w.waitForTimeout(1530)
  const stop = await elapsed()
  await w.locator('#stop').click()
  await w.locator('#discardRec').click({ timeout: 12000 })
  await w.locator('#undoTrash').click()
  await w.locator('#editRec').waitFor()
  await w.keyboard.press('Enter')
  await w.locator('#view').waitFor({ timeout: 12000 })
  await app.evaluate(() => {
    global.cover.destroy()
    global.dogTestTarget.destroy()
  })
  await w.waitForTimeout(750)
  await w.locator('#add').click()
  await w.locator('.fx').filter({ hasText: '缩放' }).click()
  await w.locator('#scrub').evaluate((el) => {
    el.value = 1.1
    el.dispatchEvent(new Event('input'))
  })
  await w.waitForTimeout(450)
  await w.locator('#split').click()
  await w.locator('#save').click()
  await w.waitForTimeout(500)
  await w.screenshot({ path: path.join(dest, 'portable.png') })
  assert.equal(await w.locator('.clip.video').count(), 2)
  assert.equal(await w.locator('.time-note').count(), 1)
  console.log(
    'video clips:',
    await w.locator('.clip.video').count(),
    'marker:',
    await w.locator('.time-note').count(),
  )
  await w.locator('#export').click()
  await w.locator('#confirm').click()
  await w.locator('#modal').waitFor({ state: 'hidden', timeout: 45000 })
  console.log('out', await w.locator('#toast').textContent())
  assert(fs.existsSync(path.join(dest, 'out.mp4')))
  console.log('portable test exported', path.join(dest, 'out.mp4'))
  await w.locator('#homeButton').click()
  await w.locator('[data-tab="recent"]').click()
  await w.locator('[data-recent]').first().click({ timeout: 5500 })
  await w.locator('#view').waitFor({ timeout: 6000 })
  assert.equal(await w.locator('.clip.video').count(), 2)
  console.log('portable test reopened successfully')
  const dir = path.join(
    dest,
    'DogSC',
    fs.readdirSync(path.join(dest, 'DogSC')).find((n) => n.endsWith('.dogscwin')),
  )
  const state = () => JSON.parse(fs.readFileSync(path.join(dir, 'Windows.json'))).state
  const project = state()
  const end = await w.locator('#scrub').evaluate((el) => +el.max)
  assert.equal(await w.locator('.time-note').count(), 1)
  assert.equal(project.clips.length, 2)
  assert(Math.abs(project.markers[0] - stamp) < 0.25)
  assert(Math.abs(project.assets[0].duration - end) < 0.001)
  pass('FILE-12', '重开后保留 2 段、1 标记，时长 ' + end.toFixed(3) + ' 秒')
  pass(
    'REC-21',
    'Ctrl Alt M 标记实测 ' + project.markers[0].toFixed(3) + ' 秒，操作前读数 ' + stamp + ' 秒，容差 0.25 秒',
  )
  await app.close()
  const raw = path.join(dir, 'screen.mp4'),
    streams = probe(raw),
    pixels = frames(raw)
  assert.equal(streams[0].codec_name, 'h264')
  let magenta = 0,
    blue = 0,
    orange = new Set()
  const stride = 128 * 72 * 3
  for (let j = 0; j < pixels.length; j += stride) {
    let x = 0,
      count = 0
    for (let i = 0; i < stride; i += 3) {
      const r = pixels[i + j],
        g = pixels[i + j + 1],
        b = pixels[i + j + 2]
      if (r > 175 && g < 60 && b > 180) magenta++
      if (r < 40 && g < 45 && b > 185) blue++
      if (r > 210 && g > 100 && g < 200 && b < 150) {
        x += (i / 3) % 128
        count++
      }
    }
    if (count > 12) orange.add(Math.round(x / count))
  }
  assert(orange.size >= 8)
  assert.equal(magenta, 0)
  pass('REC-02', '目标橙球移动，未见遮挡窗口的品红色像素')
  assert.equal(blue, 0)
  assert(Math.abs(stop - end) < 0.3)
  pass(
    'REC-03',
    '暂停读数固定，无蓝色暂停画面，视频时长与停止前读数相差 ' + Math.abs(stop - end).toFixed(3) + ' 秒',
  )
  assert.equal(streams.length, 1)
  assert.equal(
    fs.readdirSync(dir).some((f) => /\.(wav|webm)$/i.test(f)),
    false,
  )
  pass('REC-22', '三路均关闭，录制文件只有主画面，不产生 WAV 或摄像头文件')
  const file = path.join(dest, 'out.mp4'),
    [v] = probe(file),
    decoded = frames(file)
  assert.equal(v.codec_name, 'h264')
  assert.equal(v.avg_frame_rate, '30/1')
  assert.equal(v.width, 1920)
  assert.equal(v.height, 1080)
  assert.equal(+v.nb_frames, decoded.length / stride)
  assert(Math.abs(+v.duration - end) < 1 / 30 + 0.0001)
  // A center zoom can legitimately crop the ball and timecode out together.
  // Check for actual movement throughout the clip, not inequality of two frames.
  const centers = new Set()
  for (let i = 0; i < decoded.length; i += stride) {
    let sum = 0,
      n = 0
    for (let k = i; k < i + stride; k += 3) {
      if (decoded[k] > 210 && decoded[k + 1] > 100 && decoded[k + 1] < 200 && decoded[k + 2] < 150) {
        sum += ((k - i) / 3) % 128
        n++
      }
    }
    if (n > 12) centers.add(Math.round(sum / n))
  }
  assert(centers.size >= 8, 'fewer than 8 distinct ball positions in export')
  pass('OUT-01', 'H.264 1920×1080 30 fps，' + v.nb_frames + ' 帧全部解码')
  if (
    process.env.PACKAGE_PATH &&
    path.resolve(stage) !== path.resolve(fs.readFileSync(path.join(root, 'build', 'last.txt'), 'utf8').trim())
  )
    pass('OUT-11', '新路径运行，完成录制、运镜、剪辑、导出、重开')
}
run().then(
  () => process.exit(0),
  async (e) => {
    console.error(e)
    if (app) {
      await app.evaluate(({ app }) => app.exit(1)).catch(() => {})
    }
    process.exit(1)
  },
)
