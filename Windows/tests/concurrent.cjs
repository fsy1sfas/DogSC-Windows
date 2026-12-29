// Isolated profiles keep previous projects and real user data out of this check.
const { _electron } = require('playwright-core')
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { execFileSync: exec } = require('node:child_process')
const root = path.join(__dirname, '..'),
  dir = path.join(root, 'qa', 'multi-' + Date.now())
const exe = path.join(
  process.env.PACKAGE_PATH || fs.readFileSync(path.join(root, 'build', 'last.txt'), 'utf8').trim(),
  'DogSC-Windows.exe',
)
fs.mkdirSync(dir, { recursive: true })
const old = path.join(dir, 'original.mp4')
exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=512x288:d=4:r=30', '-c:v', 'libx264', old])
const sessions = []
async function launch(i) {
  const app = await _electron.launch({
    executablePath: exe,
    args: ['--user-data-dir=' + path.join(dir, 'profile-' + i)],
  })
  sessions.push(app)
  await app.evaluate(
    ({ app, dialog }, [dir, old]) => {
      app.setPath('videos', dir)
      dialog.showOpenDialog = async () => ({ filePaths: [old] })
    },
    [dir, old],
  )
  const w = await app.firstWindow()
  w.setDefaultTimeout(8000)
  return { app, w }
}
async function run() {
  const first = await launch(1),
    second = await launch(2)
  const a = (s) => first.w.locator(s),
    b = (s) => second.w.locator(s)
  await a('#wheel').click()
  await a('#arm').click()
  await a('#endTour').click()
  await a('#import').click()
  await a('#view').waitFor()
  await second.app.evaluate(
    async ({ BrowserWindow }, target) => {
      const w = (global.synthetic = new BrowserWindow({
        width: 800,
        height: 500,
        frame: false,
        show: false,
        webPreferences: { backgroundThrottling: false },
      }))
      await w.loadFile(target)
      w.setTitle('DogSC Test 9174')
      w.showInactive()
    },
    path.join(__dirname, 'target.html'),
  )
  await b('#wheel').click()
  await b('#arm').click()
  await b('#endTour').click()
  await b('.target').filter({ hasText: 'DogSC Test 9174' }).click()
  await b('#start').click()
  await second.w.waitForFunction(() => Number(document.getElementById('clock').dataset.seconds) > 0.05)
  const counter = await b('#clock').getAttribute('data-seconds')
  await a('#scrub').evaluate((el) => {
    el.value = 2
    el.dispatchEvent(new Event('input'))
  })
  await a('#split').click()
  await a('.clip.video').nth(1).waitFor()
  await a('#save').click()
  await first.w.waitForTimeout(1100)
  assert.notEqual(await b('#clock').getAttribute('data-seconds'), counter)
  await b('#stop').click()
  await b('#editRec').click()
  await b('#view').waitFor()
  assert.equal(await b('.clip.video').count(), 1)
  assert.equal(await a('.clip.video').count(), 2)
  await second.app.evaluate(() => global.synthetic.destroy())
  const projects = fs.readdirSync(path.join(dir, 'DogSC')).filter((n) => n.endsWith('.dogscwin'))
  assert.equal(projects.length, 2)
  const states = projects.map(
    (n) => JSON.parse(fs.readFileSync(path.join(dir, 'DogSC', n, 'Windows.json'))).state,
  )
  assert.deepEqual(states.map((s) => s.clips.length).sort(), [1, 2])
  assert.notEqual(states[0].assets[0].name, states[1].assets[0].name)
  assert.equal(states.find((s) => s.clips.length === 2).clips[1].start, 2)
  console.log(
    'CHECK REC-24 使用两个独立进程同时录窗口和编辑旧项目，录制时钟持续前进，两个工程分别保留一段与两段主轨',
  )
}
run()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    for (const a of sessions) await a.evaluate(({ app }) => app.exit(0)).catch(() => {})
  })
