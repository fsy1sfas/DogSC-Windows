const assert = require('node:assert/strict')
module.exports = async ({ js }) => {
  const rows = await js('(' + run.toString() + ')().catch(e=>({error:e.message,stack:e.stack}))')
  if (rows.error) throw Error(rows.error + ' ' + rows.stack)
  for (const [id, detail] of rows) console.log('CHECK ' + id + ' ' + detail)
  assert(rows.length >= 5)
}
async function run() {
  const m = await import('./model.mjs'),
    { makeRenderer } = await import('./render.mjs'),
    { getPlan } = await import('./media.mjs')
  const checks = [],
    assert = (x, n) => {
      if (!x) throw Error('image assertion: ' + n)
    }
  const canvas = (w = 640, h = 360) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }
  const out = canvas(),
    src = canvas(),
    pip = canvas(200, 200),
    cam = canvas(160, 160)
  const checker = src.getContext('2d')
  checker.fillStyle = '#fafafa'
  checker.fillRect(0, 0, 640, 360)
  checker.fillStyle = '#dd3311'
  checker.fillRect(0, 0, 80, 360)
  checker.fillStyle = '#004ce0'
  checker.fillRect(560, 0, 80, 360)
  const b = pip.getContext('2d')
  b.fillStyle = '#00dd22'
  b.fillRect(0, 0, 200, 200)
  b.fillStyle = '#ffe03b'
  b.fillRect(83, 83, 34, 34)
  const c = cam.getContext('2d')
  c.fillStyle = 'red'
  c.fillRect(0, 0, 80, 160)
  c.fillStyle = 'blue'
  c.fillRect(80, 0, 80, 160)
  const media = new Map([
    ['base', { el: src }],
    ['pip', { el: pip }],
    ['camera', { el: cam }],
  ])
  const render = makeRenderer(),
    p = m.project(),
    s = p.settings,
    a = { name: 'base', w: 640, h: 360, duration: 10, kind: 'video' }
  p.assets = [a]
  p.clips = [m.newClip(a)]
  Object.assign(s, { padding: 0, radius: 0, shadow: 0, preset: 10, hideIdle: false })
  const draw = (t = 1, plan = null) => render(out, p, t, media, plan)
  const g = out.getContext('2d'),
    pixel = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data),
    R = (x, y) => pixel(x, y)[0]
  const hash = () => {
    const bytes = g.getImageData(0, 0, out.width, out.height).data
    let a = 0
    for (let i = 0; i < bytes.length; i += 13) a = (Math.imul(a, 31) + bytes[i]) | 0
    return a
  }
  const pass = (id, why) => checks.push([id, why])
  a.events = [
    [0, 0.12, 0.4, 0],
    [1, 0.2, 0.35, 1],
    [1.22, 0.205, 0.35, 1],
    [4, 0.78, 0.5, 1],
  ]
  const plan = await getPlan(p)
  assert(plan.zones.length === 2, 'near clicks')
  assert(plan.rows[110 * 8] > 1.5 && plan.rows[285 * 8] > 1.5, 'zoom peaks')
  assert(plan.rows[8 * 110 + 1] > 0 && plan.rows[8 * 285 + 1] < 0 && plan.rows[599 * 8] === 1, 'focus')
  pass('VIS-01', '原版 Swift 计算相邻点击合组、远端新镜头，核对平移方向、倍率和末帧')
  const z = plan.zones[0]
  p.exclusions = [{ start: z[0], end: z[1] }]
  const manual = { type: '缩放', id: m.uid(), x: 0.2, y: 0.35, scale: 2.25, start: z[0], end: z[1] }
  p.overlays = [manual]
  const edited = await getPlan(p)
  assert(edited.zones.length === 2 && edited.zones[1][5] === 2.25, 'independent edit')
  p.overlays = []
  const removed = await getPlan(p)
  assert(removed.zones.length === 1 && removed.zones[0][0] === plan.zones[1][0], 'independent deletion')
  pass('VIS-02', '两组自动镜头中的第一组改为 2.25 倍后删除，第二组起点不变')
  s.auto = false
  p.exclusions = []
  s.hideIdle = true
  const idle = await getPlan(p)
  assert(idle.rows[595 * 8 + 3] < 0 && idle.rows[75 * 8 + 3] >= 0, 'cursor idle')
  draw(1.1, idle)
  const original = hash()
  s.cursorType = '隐藏'
  draw(1.1, idle)
  assert(hash() !== original, 'cursor style')
  s.cursorType = '圆点'
  s.cursorSize = 2
  s.clickColor = '#cc0088'
  draw(1.1, idle)
  assert(hash() !== original, 'cursor size')
  pass('VIS-07', '静止后隐藏，箭头、隐藏和圆点三种画面像素有差异')
  const styles = new Set()
  for (const mode of ['涟漪扩散', '柔和光晕', '弹性双环', '聚焦微闪', '无']) {
    s.click = mode
    draw(1.1, idle)
    styles.add(hash())
  }
  assert(styles.size === 5, 'click effects ' + styles.size)
  pass('VIS-08', '同一次点击取样，四种点击效果及关闭生成五个不同的画面')
  a.events = []
  s.cursorType = '隐藏'
  for (const x of [0, 1])
    for (const y of [0, 1]) {
      p.overlays = [{ ...manual, x, y, scale: 1.6 }]
      const focus = await getPlan(p)
      draw(1.77, focus)
      assert(
        R(320, 180) > 220 &&
          pixel(3, 3)
            .slice(0, 3)
            .some((v) => v > 120) &&
          pixel(635, 355)
            .slice(0, 3)
            .some((v) => v > 120),
        'corner zoom',
      )
    }
  p.overlays = []
  draw()
  const base = hash()
  p.overlays = [{ type: '聚光', x: 0.5, y: 0.5, w: 0.4, h: 0.3, start: 0.5, end: 1.5, strength: 28 }]
  draw()
  assert(R(320, 180) > 245 && R(100, 20) < 100 && R(500, 310) < 100, 'spotlight')
  draw(1.5)
  assert(hash() === base, 'spotlight out')
  p.overlays = [
    { type: '屏幕 3D', start: 1, end: 3, rx: 8, ry: 18, rz: -8 },
    { type: '推进', start: 1, end: 3, scale: 1.12 },
  ]
  draw(0.8)
  assert(hash() === base, 'intro')
  draw(2)
  assert(hash() !== base, '3d')
  draw(3)
  assert(hash() === base, 'outro')
  p.overlays = []
  Object.assign(s, { aspect: '自定义', customW: 5, customH: 4 })
  assert(
    m.dimensions(p, '1080p').join('x') === '1920x1536' &&
      m.dimensions(JSON.parse(JSON.stringify(p)), '预览').join('x') === '1280x1024',
    'aspect',
  )
  s.aspect = '适应'
  s.cropX = 12.5
  s.cropW = 75
  draw()
  assert(R(95, 180) > 240 && R(545, 180) > 240, 'crop')
  s.cropX = 0
  s.cropW = 100
  const shot = {
    asset: 'pip',
    type: '画中画',
    id: m.uid(),
    start: 0,
    end: 4,
    x: 0.5,
    y: 0.5,
    w: 0.35,
    rz: 0,
    radius: 0,
  }
  p.overlays = [shot]
  draw()
  const mainBefore = pixel(35, 40)
  assert(R(350, 180) < 25, 'pip before')
  p.overlays.push({ ...manual, start: 0, end: 2, x: 0.5, y: 0.5, scale: 3, target: '叠加视频' })
  const overlayPlan = await getPlan(p)
  assert(!overlayPlan.zones.length, 'no base zoom')
  draw(1, overlayPlan)
  assert(R(350, 180) > 230 && String(pixel(35, 40)) === String(mainBefore), 'only pip')
  pass('VIS-04', '叠加层中心色块放大三倍，主轨无镜头且对照像素不变')
  p.overlays = [shot]
  a.camera = 'camera'
  Object.assign(s, { shape: '方形', cameraX: 50, cameraY: 50, cameraSize: 30 })
  shot.layer = '视频在上'
  draw()
  assert(pixel(320, 180)[1] > 200, 'overlay')
  shot.layer = '摄像头在上'
  draw()
  assert(R(290, 180) > 240 && pixel(350, 180)[2] > 240, 'camera')
  s.mirror = true
  draw()
  assert(R(350, 180) > 240 && pixel(290, 180)[2] > 240, 'mirror')
  for (let i = 0; i < 20; i++) {
    c.fillStyle = i % 2 ? '#bf8453' : '#945437'
    c.fillRect(i * 8, 40, 8, 36)
  }
  draw()
  const plainCam = hash()
  s.camStroke = 8
  draw()
  const withBorder = hash()
  s.beauty = 70
  draw()
  const bright = hash()
  s.soften = 65
  draw()
  const soft = hash()
  assert(new Set([plainCam, withBorder, bright, soft]).size === 4, 'camera filters')
  pass('AV-08', '合成相机对照镜像、边框、提亮、全画面柔肤，四种画面有差别。未测真人面部')
  s.camStroke = 0
  s.beauty = 0
  s.soften = 0
  p.overlays = []
  Object.assign(s, { opening: '上浮', introTime: 1, introDelay: 0.6, introOrder: '屏幕优先' })
  draw(0.42)
  const screenFirst = hash()
  s.introOrder = '相机优先'
  draw(0.42)
  assert(screenFirst !== hash(), 'intro order')
  draw(1.8)
  const held = hash()
  s.opening = '无'
  draw(1.8)
  assert(held === hash(), 'intro settle')
  pass('VIS-16', '开场 1 秒，错开 0.6 秒，调换顺序后中间帧不同且结束构图相同')
  delete a.camera
  p.overlays = [shot]
  shot.mask = '矩形'
  draw()
  assert(R(217, 80) < 25, 'square')
  shot.mask = '圆形'
  draw()
  assert(R(217, 80) > 230, 'circle')
  p.overlays = []
  s.padding = 12
  s.border = 6
  s.borderColor = '#00ffaa'
  s.radius = 20
  draw()
  const standard = hash(),
    values = new Set([standard])
  for (const chrome of ['浅色窗口', '深色浏览器', '手机设备', '平板设备']) {
    s.chrome = chrome
    draw()
    values.add(hash())
  }
  assert(values.size === 5, 'mockups')
  s.pattern = '网格'
  draw()
  const grid = hash()
  s.pattern = '圆点'
  draw()
  assert(grid !== hash(), 'pattern')
  for (const [w, h] of [
    [360, 780],
    [780, 360],
  ]) {
    const sample = canvas(w, h),
      frame = canvas(w, h)
    const source = sample.getContext('2d')
    source.fillStyle = '#fafafa'
    source.fillRect(0, 0, w, h)
    const q = m.project()
    q.settings.padding = 10
    q.settings.chrome = '手机设备'
    q.assets = [{ name: 'frame', w, h, duration: 1, kind: 'video' }]
    q.clips = [m.newClip(q.assets[0])]
    const { frameLayout } = await import('./chrome.mjs')
    const box = frameLayout(q.settings, w, h, w / h)
    render(frame, q, 0.5, new Map([['frame', { el: sample }]]), null)
    const px = (x, y) => frame.getContext('2d').getImageData(x, y, 1, 1).data[0]
    assert(px(w / 2, h / 2) > 220, 'device source')
    const pos = 0.07 * Math.min(box.sw, box.sh)
    assert((w > h ? px(box.sx + pos, h / 2) : px(w / 2, box.sy + pos)) < 60, 'device sensor in foreground')
    assert(px(box.sx - box.bezel / 2, h / 2) < 60, 'black bezel')
  }
  pass('VIS-14', '核对横竖屏手机传感器和边框像素，窗口、浏览器、手机、平板画面有差别')
  s.pattern = '无'
  s.chrome = '无'
  s.preset = 1
  s.animated = true
  draw(0.1)
  const gradient = hash()
  draw(2)
  assert(hash() !== gradient, 'dynamic gradient')
  s.background = 'pip'
  draw(0.5)
  assert(R(3, 3) < 10 && pixel(3, 3)[1] > 150, 'image background')
  media.set('@wallpaper', { el: cam })
  draw(0.5)
  assert(R(3, 3) > 210, 'video frame as background')
  return checks
}
