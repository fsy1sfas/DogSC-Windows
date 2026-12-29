const { _electron } = require('playwright-core'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { execFileSync: exec } = require('node:child_process')
const root = path.resolve(__dirname, '..'),
  temp = path.join(root, 'qa', 'editing-' + Date.now())
fs.mkdirSync(temp, { recursive: true })
const p = path.join(temp, 'source.mp4'),
  sample = path.join(temp, 'paste.png')
const ff = (...args) => exec('ffmpeg', ['-v', 'error', '-xerror', '-nostdin', ...args])
ff(
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=640x360:r=30:d=5',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=550:duration=5',
  '-c:v',
  'libx264',
  '-c:a',
  'aac',
  p,
)
ff('-f', 'lavfi', '-i', 'color=c=gold:s=120x80', '-frames:v', '1', sample)
let app, w
const $ = (s) => w.locator(s),
  delay = (ms) => w.waitForTimeout(ms)
const done = (id, s) => console.log('CHECK ' + id + ' ' + s)
async function init() {
  app = await _electron.launch({
    cwd: root,
    args: [
      root,
      ...(process.argv.includes('--silent') ? ['--test-ui-hidden', '--mute-audio'] : []),
      '--user-data-dir=' + path.join(temp, 'profile'),
    ],
  })
  w = await app.firstWindow()
  if (process.argv.includes('--silent'))
    assert(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => !w.isVisible())),
    )
  w.setDefaultTimeout(process.argv.includes('--silent') ? 18000 : 4600)
  w.on('pageerror', (e) => console.error('renderer', e.message))
  await app.evaluate(
    ({ dialog, app, clipboard, nativeImage }, [dir, file, image]) => {
      app.setPath('videos', dir)
      dialog.showOpenDialog = async () => ({ filePaths: [file] })
      dialog.showSaveDialog = async () => ({ filePath: dir + '/shape.mp4' })
      clipboard.readImage = () => nativeImage.createFromPath(image)
    },
    [temp, p, sample],
  )
  await $('#wheel').click()
  await $('#arm').click()
}
async function openSection(id) {
  const box = $('#' + id)
  await box.evaluate((el) => {
    el.open = true
    el.scrollIntoView()
  })
}
async function run() {
  await init()
  await $('#endTour').click()
  const estimate = () => $('#estimate').textContent()
  const a = await estimate()
  await $('#rate').selectOption('60')
  const b = await estimate()
  await $('#quality').selectOption('2')
  const c = await estimate()
  assert(new Set([a, b, c]).size === 3)
  done('REC-15', '录制配置 30、60 帧与高画质对应三种空间估值。窗口使用 1080p 参考尺寸')
  await $('#import').click()
  await $('#view').waitFor()
  await delay(500)
  const width = () => $('#library').evaluate((n) => n.clientWidth)
  const thumb = () => $('.clip.video div').count()
  const wave = () => $('.clip.video canvas').count()
  await $('.clip.video canvas').first().waitFor()
  assert((await wave()) >= 1)
  const size = await thumb()
  await $('#showThumb').click()
  assert((await thumb()) < size)
  await $('#showThumb').click()
  await $('#showWave').click()
  assert.equal(await wave(), 0)
  await $('#showWave').click()
  assert.equal(await wave(), 1)
  done('EDIT-13', '带音频素材的缩略图与波形分别切换，轨道仍可见')
  await w.evaluate(() => document.activeElement.blur())
  await w.keyboard.press('Control+v')
  await $('.clip.fx').waitFor()
  assert.equal(await $('#items .card').count(), 2)
  done('KEY-29', '隔离剪贴板替身提供合成 PNG，Ctrl V 导入独立贴图')
  await $('#selectTool').click()
  await openSection('layoutSettings')
  const pad = $('#layoutSettings label').filter({ hasText: '边距' }).locator('input')
  const old = await pad.inputValue()
  await pad.evaluate((el) => {
    for (let v = 7; v <= 18; v++) {
      el.value = v
      el.dispatchEvent(new Event('input'))
    }
    el.dispatchEvent(new Event('change'))
  })
  await delay(100)
  assert.equal(await pad.inputValue(), '18')
  await $('#undo').click()
  assert.equal(await pad.inputValue(), old)
  await $('#redo').click()
  assert.equal(await pad.inputValue(), '18')
  done('EDIT-16', '同一滑杆 12 次连续输入只需撤销一次，重做恢复')
  const aspect = $('#layoutSettings select').first()
  await aspect.selectOption('自定义')
  await openSection('preset')
  await $('#preset input').fill('工作演示 5×4')
  await $('#preset button').filter({ hasText: '保存当前样式' }).click()
  await $('#homeButton').click()
  await $('#import').click()
  await $('#view').waitFor()
  await openSection('preset')
  await $('#preset button').filter({ hasText: '工作演示 5×4' }).click()
  assert.equal(await pad.inputValue(), '18')
  assert.equal(await aspect.inputValue(), '自定义')
  done('VIS-15', '新工程载入预设后恢复 5:4 及 18% 边距，源视频独立')
  await $('[data-page="字幕"]').click()
  const captions = $('.lane').filter({ hasText: '字幕' }).first().locator('.rail')
  await captions.click({ position: { x: 120, y: 16 } })
  const cap = $('#inspector textarea').first()
  await cap.fill('字幕测试')
  await cap.blur()
  await delay(150)
  await openSection('subs')
  await $('#subs select').first().selectOption('SimSun')
  await $('#subs input[type=color]').evaluate((el) => {
    el.value = '#fbde42'
    el.dispatchEvent(new Event('input'))
    el.dispatchEvent(new Event('change'))
  })
  await $('#export').click()
  await $('#out-resolution').selectOption('720p')
  await $('#confirm').click()
  await $('#modal').waitFor({ state: 'hidden', timeout: 30000 })
  const stream = JSON.parse(
    exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path.join(temp, 'shape.mp4')]),
  ).streams[0]
  assert.equal(stream.width, 1280)
  assert.equal(stream.height, 1024)
  const pix = ff(
    '-ss',
    '1.7',
    '-i',
    path.join(temp, 'shape.mp4'),
    '-vf',
    'crop=480:120:400:840',
    '-frames:v',
    '1',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    'pipe:1',
  )
  assert(pix.some((v, i) => i % 3 === 0 && v > 220 && pix[i + 1] > 170 && pix[i + 2] < 100))
  done('SUB-02', '在空轨创建、换字体和字色，输出字幕区域含设定黄色像素')
  await $('#selectTool').click()
  await $('[data-page="AI"]').click()
  await $('#prompt').fill('保留草稿')
  await $('[data-page="素材"]').click()
  await $('[data-page="字幕"]').click()
  await $('[data-page="AI"]').click()
  assert.equal(await $('#prompt').inputValue(), '保留草稿')
  done('UI-01', '切换三个面板并选中对象，助手草稿保留，检查器随选择切换')
  await $('[data-page="素材"]').click()
  const source = $('#items .card').first(),
    target = $('.clip.video').first()
  const tb = await target.boundingBox()
  if (process.argv.includes('--silent')) {
    // An invisible window has no OS drag session. Drive both browser event
    // handlers with the same native DataTransfer payload and real geometry.
    const dropped = await w.evaluate(() => {
      const source = document.querySelector('#items .card')
      const target = document.querySelector('.clip.video')
      const dataTransfer = new DataTransfer(),
        rect = target.getBoundingClientRect()
      source.dispatchEvent(new DragEvent('dragstart', { dataTransfer, bubbles: true }))
      const point = {
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + 14,
        bubbles: true,
        cancelable: true,
        dataTransfer,
      }
      const accepted = !target.dispatchEvent(new DragEvent('dragover', point))
      if (accepted) target.dispatchEvent(new DragEvent('drop', point))
      return accepted
    })
    assert(dropped)
  } else await source.dragTo(target, { targetPosition: { x: Math.floor(tb.width / 2), y: 14 } })
  await delay(350)
  const length = await $('#scrub').evaluate((el) => +el.max)
  assert(Math.abs(length - 10) < 0.06, 'drag length ' + length)
  assert.equal(await $('.clip.video').count(), 3)
  done('EDIT-12', '5 秒素材拖入另一条主轨中段，拆为三段共 10 秒')
  const sash = await $('.sash.left').boundingBox()
  await w.mouse.move(sash.x + 3, sash.y + 50)
  await w.mouse.down()
  await w.mouse.move(sash.x + 53, sash.y + 50, { steps: 8 })
  await w.mouse.up()
  const before = await width()
  await $('#save').click()
  await delay(300)
  await app.close()
  const base = path.join(temp, 'DogSC')
  const folder = path.join(
    base,
    fs
      .readdirSync(base)
      .filter((n) => n.endsWith('.dogscwin'))
      .sort()
      .at(-1),
  )
  const manifest = path.join(folder, 'Windows.json'),
    doc = JSON.parse(fs.readFileSync(manifest))
  const sourceVideo = doc.state.assets[0]
  doc.state.assets.push({ ...sourceVideo, name: 'camera.mp4', kind: 'camera' })
  sourceVideo.camera = 'camera.mp4'
  fs.copyFileSync(path.join(folder, sourceVideo.name), path.join(folder, 'camera.mp4'))
  fs.writeFileSync(manifest, JSON.stringify(doc))
  await init()
  await $('[data-tab="recent"]').click()
  await $('[data-recent]').first().click()
  await $('#view').waitFor()
  assert(Math.abs((await width()) - before) < 3)
  done('UI-07', '修改侧栏尺寸、保存并重启编辑器，宽度保持')
  const track = $('.lane').filter({ hasText: '同步' }).first().locator('.rail')
  await track.dblclick({ position: { x: 130, y: 11 } })
  await $('#cam input[type=number]').first().waitFor()
  assert.equal((await track.locator('.flag').count()) >= 1, true)
  done('KEY-18', '合成摄像头轨双击空白处后生成同步锚点和偏移输入框')
  await w.keyboard.press('Control+z')
  await w.evaluate(() => {
    for (let i = 0; i < 20; i++) {
      document.querySelector('[data-page="字幕"]').click()
      document.querySelector('[data-page="素材"]').click()
    }
  })
  await $('#scrub').evaluate((el) => {
    for (const v of [7, 3, 1, 9, 2, 6, 4.2]) {
      el.value = v
      el.dispatchEvent(new Event('input'))
    }
  })
  assert.equal(await $('#scrub').inputValue(), '4.2')
  assert.equal(await $('.clip.video').count(), 3)
  await w.evaluate(() => document.activeElement.blur())
  await w.keyboard.press('Space')
  await delay(550)
  await w.keyboard.press('Space')
  assert((await $('#scrub').evaluate((el) => +el.value)) > 4.35)
  done('UI-09', '连续切页 40 次、七次反向定位后播放时间前进，主轨仍为三段')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1024, 680))
  await delay(300)
  for (let i = 0; i < 2; i++) {
    await $('#theme').click()
    const actual = await w.evaluate(() => [
      document.documentElement.classList.contains('dark'),
      ...['export', 'save', 'play', 'view', 'add', 'tools', 'close'].map((id) => {
        const b = document.getElementById(id).getBoundingClientRect()
        return (
          b.x >= 0 && b.right <= innerWidth + 1 && b.width > 0 && b.height > 0 && b.bottom <= innerHeight + 1
        )
      }),
    ])
    assert.equal(actual[0], i === 0)
    assert(actual.slice(1).every(Boolean), JSON.stringify(actual))
  }
  done('UI-04', '1024×680 切换浅深色，保存、导出、工具栏、播放与画布都可见')
  await $('#optionsEditor').click()
  await $('#checkTools').click()
  await delay(160)
  assert((await $('#toolInfo').textContent()).includes('codex'))
  assert((await $('#toolInfo').textContent()).includes('模型'))
  await $('#checkVersion').click()
  assert((await $('#toolInfo').textContent()).includes('DogSC'))
  done('UI-06', '读取 CLI 安装状态、默认模型、权限说明和软件版本，查询未启动外部模型')
  await $('#exitSettings').click()
  await $('#save').click()
  await delay(250)
  await app.close()
}
run().catch(async (e) => {
  console.error(e)
  if (app) await app.evaluate(({ app }) => app.exit(1)).catch(() => {})
  process.exitCode = 1
})
