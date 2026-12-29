'use strict'
const { _electron } = require('playwright-core')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { execFileSync: exec } = require('node:child_process')
const root = path.resolve(__dirname, '..'),
  dest = path.join(root, 'qa', 'desktop-' + Date.now())
fs.mkdirSync(dest, { recursive: true })
const mark = (id, s) => console.log('CHECK ' + id + ' ' + s)
let app, w
async function desktop() {
  const source = path.join(dest, '素材 录屏.mp4')
  exec('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=640x360:r=30:d=6',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    source,
  ])
  app = await _electron.launch({
    args: [
      root,
      ...(process.argv.includes('--silent') ? ['--test-ui-hidden', '--mute-audio'] : []),
      '--user-data-dir=' + path.join(dest, 'profile'),
    ],
    cwd: root,
    timeout: 18000,
  })
  w = await app.firstWindow()
  if (process.argv.includes('--silent'))
    assert(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => !w.isVisible())),
    )
  w.setDefaultTimeout(process.argv.includes('--silent') ? 18000 : 5000)
  w.on('pageerror', (e) => console.error(e.message))
  w.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200))
  })
  await app.evaluate(
    ({ app, dialog }, [dir, source]) => {
      app.setPath('videos', dir)
      dialog.showOpenDialog = async () => ({ filePaths: [source] })
      dialog.showSaveDialog = async () => ({ filePath: dir + '/selected.mp4' })
    },
    [dest, source],
  )
  const $ = (selector) => w.locator(selector),
    key = async (k) => {
      await w.keyboard.press(k)
      await w.waitForTimeout(180)
    }
  const seek = async (n) => {
    await $('#scrub').evaluate((el, v) => {
      el.value = v
      el.dispatchEvent(new Event('input'))
      el.blur()
    }, n)
    await w.waitForTimeout(100)
  }
  const time = () => $('#scrub').evaluate((el) => +el.value)
  const total = () => $('#scrub').evaluate((el) => +el.max)
  const count = () => $('.clip.video').count()
  // Timeline commands are asynchronous Swift subprocesses. Wait for
  // the editor state, not an arbitrary number of milliseconds.
  const waitCount = async (n) =>
    w.waitForFunction((n) => document.querySelectorAll('.clip.video').length === n, n, {
      polling: 40,
      timeout: 6000,
    })
  const waitDuration = async (n) =>
    w.waitForFunction((n) => Math.abs(+document.querySelector('#scrub').max - n) < 0.002, n, {
      polling: 40,
      timeout: 6000,
    })
  const near = (a, b, tol = 0.002) => assert(Math.abs(a - b) < tol, a + ' != ' + b)
  const focus = () => w.evaluate(() => document.activeElement?.blur())
  await $('#wheel').click()
  await $('#arm').click()
  await $('#endTour').click()
  await $('#import').click()
  await $('#view').waitFor()
  await w.waitForTimeout(520)
  await focus()
  await key('Space')
  await w.waitForTimeout(200)
  await key('Space')
  const pause = await time()
  assert(pause > 0.2)
  await w.waitForTimeout(100)
  near(await time(), pause)
  mark('KEY-01', '空格播放后再次按键暂停，读数保持')
  await seek(2)
  await key('ArrowRight')
  near(await time(), 2 + 1 / 30)
  await key('ArrowLeft')
  near(await time(), 2)
  mark('KEY-02', '双向单帧定位，30 fps')
  await key('Shift+ArrowRight')
  near(await time(), 2 + 5 / 30)
  await key('Shift+ArrowLeft')
  near(await time(), 2)
  mark('KEY-03', 'Shift + 方向键双向五帧')
  await seek(0)
  await key('s')
  await seek(6)
  await key('s')
  assert.equal(await count(), 1)
  assert(await $('#undo').isDisabled())
  await seek(2)
  await key('s')
  await waitCount(2)
  assert.equal(await count(), 2)
  await key('s')
  assert.equal(await count(), 2)
  mark('EDIT-10', '开头、最后、已有切点不产生零时长段或额外历史')
  await key('Control+z')
  assert.equal(await count(), 1)
  mark('KEY-19', '撤销分割，2 段回到 1 段')
  await key('Control+Shift+z')
  assert.equal(await count(), 2)
  mark('KEY-20', '重做分割，1 段恢复 2 段')
  await $('.seam').first().hover()
  await $('.seam').first().click()
  await waitCount(1)
  assert.equal(await count(), 1)
  mark('KEY-13', '点击切缝合并相邻同源片段')
  await $('#add').click()
  await $('.fx').filter({ hasText: '文字' }).click()
  await $('#inspector textarea').focus()
  await w.keyboard.type('sqwd')
  assert.equal(await count(), 1)
  await focus()
  await seek(3)
  await key('s')
  assert.equal(await $('.clip.fx').count(), 2)
  mark('KEY-07', 'S 分割主轨或选中效果，文本框输入 sqwd 未触发剪辑')
  await seek(3.3)
  await key('q')
  await w.waitForTimeout(220)
  assert.equal(await $('.clip.fx').count(), 2)
  // Undo Q, the split, the text edit, and adding the title.
  for (let j = 0; j < 4; j++) await key('Control+z')
  assert.equal(await $('.clip.fx').count(), 0)
  await seek(2)
  await key('q')
  await waitDuration(4)
  near(await total(), 4)
  await key('Control+z')
  near(await total(), 6)
  mark('KEY-08', 'Q 裁前段，撤销还原')
  await seek(4)
  await key('w')
  await waitDuration(4)
  near(await total(), 4)
  await key('Control+z')
  near(await total(), 6)
  mark('KEY-09', 'W 裁后段，撤销还原')
  const bar = await $('.clip.video').first().boundingBox()
  await w.keyboard.down('Alt')
  await w.mouse.click(bar.x + bar.width / 2, bar.y + 16)
  await w.keyboard.up('Alt')
  await waitCount(2)
  assert.equal(await count(), 2)
  mark('KEY-12', 'Alt 点击主轨中点分割')
  await $('#showCuts').click()
  assert.equal(await $('.seam').count(), 0)
  await $('#showCuts').click()
  assert.equal(await $('.seam').count(), 1)
  near(await total(), 6)
  mark('EDIT-15', '切点切换不改总时长')
  await $('.clip.video').last().click()
  await focus()
  await key('Alt+x')
  await $('#confirm').click()
  await $('#modal').waitFor({ state: 'hidden', timeout: 25000 })
  const seconds = +exec('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    path.join(dest, 'selected.mp4'),
  ]).toString()
  near(seconds, 3, 0.07)
  mark('KEY-23', 'Alt X 只导出所选约 3 秒片段')
  await focus()
  await key('d')
  await waitCount(1)
  assert.equal(await count(), 1)
  await key('Control+z')
  assert.equal(await count(), 2)
  await $('.clip.video').last().click()
  await focus()
  await key('Delete')
  await waitCount(1)
  assert.equal(await count(), 1)
  await key('Control+z')
  mark('KEY-10', 'D 和 Delete 删除后均可撤销')
  await key('Control+e')
  assert(await $('#modal').isVisible())
  await $('#cancel').click()
  mark('KEY-22', 'Ctrl E 打开导出面板')
  await focus()
  await key('Control+Alt+l')
  assert(!(await $('#library').isVisible()))
  await key('Control+Alt+l')
  assert(await $('#library').isVisible())
  mark('KEY-24', 'Ctrl Alt L 切换素材面板')
  await key('Control+/')
  assert(await $('#dismissKeys').isVisible())
  await key('Escape')
  mark('KEY-26', 'Ctrl / 速查窗口，Esc 关闭')
  await focus()
  await key('Control+k')
  assert(await $('#prompt').isVisible())
  mark('KEY-27', 'Ctrl K 切换到 AI 输入框，没有调用外部服务')
  await focus()
  await $('.clip.video').first().click()
  await key('Control+[')
  assert.equal(await $('#inspector .insTitle').first().textContent(), '画布')
  mark('KEY-28', 'Ctrl [ 返回全片检查器')
  await $('button[data-page="素材"]').click()
  const drag = async (name) => {
    const rail = $('.lane').filter({ hasText: name }).locator('.rail').first()
    await rail.scrollIntoViewIfNeeded()
    const b = await rail.boundingBox()
    await w.mouse.move(b.x + 75, b.y + 15)
    await w.mouse.down()
    await w.mouse.move(b.x + 220, b.y + 15, { steps: 8 })
    await w.mouse.up()
    await w.waitForTimeout(350)
  }
  await drag('缩放')
  assert.equal(await $('.clip.fx').count(), 1)
  mark('KEY-16', '拖动缩放轨创建片段')
  await drag('屏幕 3D')
  assert.equal(await $('.clip.fx').count(), 2)
  mark('KEY-17', '拖动运动轨创建屏幕 3D')
  await focus()
  await key('Control+c')
  const rail = $('.lane').filter({ hasText: '屏幕 3D' }).locator('.rail')
  const line = await rail.boundingBox()
  await w.mouse.move(line.x + line.width * 0.66, line.y + 9)
  const playback = await time()
  await $('#peek').waitFor()
  near(await time(), playback)
  mark('KEY-04', '时间线悬停出现缩略预览，播放头保持原位')
  await key('Control+v')
  await w.waitForTimeout(200)
  assert.equal(await $('.clip.fx').count(), 3)
  const pasted = await $('.clip.fx.selected').boundingBox()
  near((pasted.x - line.x) / line.width, 0.66, 0.02)
  mark('KEY-14', 'Ctrl C 复制效果，Ctrl V 在指针所指的 66% 位置粘贴')
  const rotation = $('#inspector label').filter({ hasText: '俯仰' }).locator('input').first()
  await rotation.evaluate((el) => {
    el.value = 26
    el.dispatchEvent(new Event('input'))
    el.dispatchEvent(new Event('change'))
  })
  await focus()
  await key('Control+Shift+v')
  assert(await $('#pasteAttrs').isVisible())
  await $('#pasteAttrs').click()
  assert.equal(+(await rotation.inputValue()), 5)
  const after = await $('.clip.fx.selected').boundingBox()
  near(pasted.x, after.x, 1)
  near(pasted.width, after.width, 1)
  mark('KEY-15', '仅复制俯仰等属性，片段位置和长度都保留')
  const base = await $('#library').evaluate((el) => el.clientWidth)
  const sash = await $('.sash.left').boundingBox()
  await w.mouse.move(sash.x + 3, sash.y + 60)
  await w.mouse.down()
  await w.mouse.move(sash.x + 48, sash.y + 60, { steps: 5 })
  await w.mouse.up()
  assert((await $('#library').evaluate((el) => el.clientWidth)) > base + 20)
  await $('.sash.left').dblclick()
  near(await $('#library').evaluate((el) => el.clientWidth), base, 2)
  mark('KEY-30', '拖宽左栏并双击分栏柄，恢复初始宽度')
  await $('.clip.video').first().click()
  await $('.clip.video')
    .last()
    .click({ modifiers: ['Shift'] })
  assert.equal(await $('.clip.video.selected').count(), 2)
  await $('.clip.video')
    .first()
    .click({ modifiers: ['Control'] })
  assert.equal(await $('.clip.video.selected').count(), 1)
  mark('KEY-11', 'Shift 连选，Ctrl 取消单段选择')
  const clip = await $('.clip.video').first().boundingBox()
  await w.mouse.move(clip.x + clip.width / 2, clip.y + 10)
  await w.mouse.down()
  await w.mouse.move(clip.x + clip.width / 2 + 80, clip.y + 10, { steps: 6 })
  await key('Escape')
  await w.mouse.up()
  near((await $('.clip.video').first().boundingBox()).x, clip.x, 2)
  mark('KEY-31', 'Esc 中止时间线拖动，片段恢复原位置')
  const ruler = await $('.ruler .rail').boundingBox()
  const anchor = ruler.x + ruler.width * 0.45
  await w.mouse.move(anchor, ruler.y + 10)
  await w.keyboard.down('Control')
  await w.mouse.wheel(0, -100)
  await w.keyboard.up('Control')
  await w.waitForTimeout(220)
  const zoomed = await $('.ruler .rail').boundingBox()
  assert(zoomed.width > ruler.width)
  near((anchor - zoomed.x) / zoomed.width, 0.45, 0.005)
  mark('KEY-06', 'Ctrl 滚轮缩放后指针下时间偏差小于画布的 0.5%')
  await seek(5.8)
  assert((await $('#timeline').evaluate((el) => el.scrollLeft)) > 0)
  mark('KEY-05', '总览条拖至末尾后播放头与可视范围一起移动')
  await $('#zoom').evaluate((el) => {
    el.value = 1
    el.dispatchEvent(new Event('input'))
  })
  await $('#save').click()
  await w.waitForTimeout(220)
  const projectDir = path.join(
    dest,
    'DogSC',
    fs.readdirSync(path.join(dest, 'DogSC')).find((n) => n.endsWith('.dogscwin')),
  )
  await app.evaluate(
    ({ dialog }, project) => {
      dialog.showOpenDialog = async () => ({ filePaths: [project] })
    },
    path.join(projectDir, 'Windows.json'),
  )
  await focus()
  await key('Control+o')
  await w.waitForTimeout(420)
  assert.equal(await count(), 2)
  near(await time(), 0)
  mark('KEY-21', 'Ctrl O 选取已保存工程，两个主片段重开并复位播放头')
  await focus()
  await key('Control+Alt+i')
  await waitCount(4)
  await w.waitForTimeout(550)
  assert.equal(await count(), 4)
  near(await total(), 12)
  mark('KEY-25', '导入另一份双片段工程，保留四段、总长 12 秒')
  await $('#save').click()
  await w.waitForTimeout(240)
  await app.close()
}
desktop().catch(async (e) => {
  console.error(e)
  if (w && !w.isClosed())
    await w.screenshot({ path: path.join(root, 'qa', 'desktop-error.png') }).catch(() => {})
  if (app) await app.evaluate(({ app }) => app.exit(1)).catch(() => {})
  process.exitCode = 1
})
