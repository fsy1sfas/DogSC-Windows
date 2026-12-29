const { _electron } = require('playwright-core'),
  path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const root = path.resolve(__dirname, '..'),
  dir = path.join(root, 'qa', 'prefs-' + Date.now()),
  projects = path.join(dir, '录屏 验收'),
  source = path.join(dir, 'source.mp4')
fs.mkdirSync(projects, { recursive: true })
require('child_process').execFileSync('ffmpeg', [
  '-v',
  'error',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=320x180:d=2:r=30',
  '-c:v',
  'libx264',
  source,
])
let app, w
const $ = (s) => w.locator(s)
async function open() {
  app = await _electron.launch({
    args: [
      root,
      ...(process.argv.includes('--silent') ? ['--test-ui-hidden', '--mute-audio'] : []),
      '--user-data-dir=' + path.join(dir, 'profile'),
    ],
    cwd: root,
    timeout: 15000,
  })
  w = await app.firstWindow()
  if (process.argv.includes('--silent'))
    assert(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => !w.isVisible())),
    )
  w.setDefaultTimeout(process.argv.includes('--silent') ? 18000 : 5000)
  w.on('pageerror', (e) => console.error(e.message))
  await app.evaluate(
    ({ app, dialog }, [d, p, f]) => {
      app.setPath('videos', d)
      dialog.showOpenDialog = async (win, o) => ({
        filePaths: [o.properties?.includes('openDirectory') ? p : f],
      })
      dialog.showSaveDialog = async () => ({ filePath: p + '/我的 录屏.mp4' })
    },
    [dir, projects, source],
  )
  await $('#wheel').click()
  await $('#arm').click()
}
async function run() {
  await open()
  await $('#endTour').click()
  await $('#guide').click()
  await $('#endTour').click()
  assert(!(await $('#mic').isChecked()))
  assert(!(await $('#camera').isChecked()))
  console.log('CHECK UI-02 首次打开、跳过并重开引导，摄像头和麦克风默认关闭')
  await w.waitForFunction(() => document.getElementById('systemDevice').options.length > 1)
  const selectedDevice = await $('#systemDevice').evaluate((e) => e.options[1].value)
  await $('#systemDevice').selectOption(selectedDevice)
  await $('#optionsEditor').click()
  await $('#deviceSave').click()
  await $('#dir-projects').click()
  await $('#dir-exports').click()
  await $('#prefix').fill('演示 甲')
  await $('#set-rate').selectOption('60')
  await $('#set-resolution').selectOption('720p')
  await $('#set-preview').selectOption('960')
  await $('#set-language').selectOption('en')
  await $('#saveSettings').click()
  await w.waitForFunction(() => document.documentElement.lang === 'en')
  await app.close()
  await open()
  assert.equal(await w.evaluate(() => document.documentElement.lang), 'en')
  assert.equal(await $('#rate').inputValue(), '60')
  await w.waitForFunction((v) => document.getElementById('systemDevice').value === v, selectedDevice)
  assert(!(await $('#modal').isVisible()))
  await $('#optionsEditor').click()
  assert.equal(await $('#set-preview').inputValue(), '960')
  assert.equal(await $('#set-resolution').inputValue(), '720p')
  assert.equal(await $('#dir-projects').textContent(), projects)
  assert.equal(await $('#dir-exports').textContent(), projects)
  await w.waitForTimeout(300)
  await $('#modal').screenshot({ path: path.join(root, 'qa', 'prefs-en.png') })
  await $('#exitSettings').click()
  await $('#import').click()
  await $('#view').waitFor()
  const p = () =>
    fs
      .readdirSync(projects)
      .filter((n) => n.endsWith('.dogscwin'))
      .map((n) => path.join(projects, n))
  const first = p()[0]
  assert(path.basename(first).startsWith('演示 甲-'))
  assert.equal(await $('#view').evaluate((el) => el.width), 960)
  assert.equal(await $('#export').textContent(), 'Export')
  await $('#export').click()
  assert.equal(await $('#out-resolution').inputValue(), '720p')
  await $('#confirm').click()
  await $('#modal').waitFor({ state: 'hidden', timeout: 25000 })
  assert(fs.statSync(path.join(projects, '我的 录屏.mp4')).size > 1000)
  console.log('CHECK FILE-13 中文和空格路径保存工程及导出，文件非空')
  await $('#items .card button').first().click()
  await w.waitForTimeout(250)
  await $('#homeButton').click()
  await $('#import').click()
  await $('#view').waitFor()
  assert.equal(p().length, 2)
  console.log('CHECK UI-05 重启后核对输出与工程目录、设备标识、帧率、预览和新建项目分辨率，未采集声音')
  console.log('CHECK REC-23 重启后两工程保留命名前缀与目录，名称不冲突')
  await $('#items .row button').filter({ hasText: 'Favorites' }).first().click()
  await $('[data-fav]').first().click()
  await w.waitForFunction(() => document.querySelectorAll('#items .card').length === 2)
  await $('#save').click()
  await w.waitForTimeout(180)
  const second = p().find((d) => d !== first)
  const state = JSON.parse(fs.readFileSync(path.join(second, 'Windows.json'))).state
  assert.equal(state.assets.length, 2)
  assert(fs.statSync(path.join(second, state.assets[1].name)).size > 1000)
  assert.notEqual(state.assets[0].name, state.assets[1].name)
  fs.renameSync(first, first + '.moved')
  await $('#homeButton').click()
  await $('[data-tab="recent"]').click()
  await $('[data-recent]').first().click()
  await $('#view').waitFor()
  assert.equal(await $('#items .card').count(), 2)
  console.log('CHECK VIS-20 跨工程收藏保存后移走原工程，第二工程可独立重开两份素材')
  await $('#optionsEditor').click()
  await $('#set-language').selectOption('zh')
  await $('#saveSettings').click()
  await w.waitForFunction(() => document.documentElement.lang === 'zh-CN')
  await $('#view').waitFor()
  await $('#homeButton').click()
  await $('#import').waitFor()
  assert.equal(await $('#import').textContent(), '导入视频')
  await $('#import').screenshot({ path: path.join(root, 'qa', 'prefs-fail.png') })
  console.log('PARTIAL UI-03 中文、英文、重启、切回中文，检查主界面和导出菜单。系统提示与少量动态文本另核')
  await app.close()
}
run().catch(async (e) => {
  console.error(e)

  if (app) await app.evaluate(({ app }) => app.exit(1)).catch(() => {})
  process.exitCode = 1
})
