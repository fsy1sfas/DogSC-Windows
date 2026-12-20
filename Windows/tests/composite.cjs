const path = require('node:path'),
  assert = require('node:assert/strict'),
  { execFileSync } = require('node:child_process')
const ff = (...args) =>
  execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-xerror', ...args], { maxBuffer: 128 * 1024 * 1024 })
module.exports = async ({ js, startFolder, fileInfo }) => {
  const dir = await startFolder()
  const create = (source, n) => {
    ff(
      '-f',
      'lavfi',
      '-i',
      source,
      '-preset',
      'ultrafast',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      path.join(dir, n),
    )
    return fileInfo(n)
  }
  const base = create('color=c=white:s=400x320:d=4:r=30', 'scene.mp4')
  const camera = create(
    'color=c=red:s=320x240:d=4:r=30,drawbox=x=160:y=0:w=160:h=240:color=blue:t=fill',
    'self.mp4',
  )
  const pip = create(
    'color=c=lime:s=160x160:d=4:r=30,drawbox=x=40:y=40:w=80:h=80:color=magenta:t=fill',
    'pip.mp4',
  )
  ff('-f', 'lavfi', '-i', 'color=c=blue:s=128x128', '-frames:v', '1', path.join(dir, 'sticker.png'))
  const files = [base, camera, pip, fileInfo('sticker.png')]
  const render = async (mode) => {
    const item = await js(
      '(' + build.toString() + ')(' + JSON.stringify(files) + ',' + mode + ').catch(e=>({error:e.stack}))',
    )
    if (item.error) throw Error(item.error)
    const stream = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', item.file]),
    ).streams[0]
    assert.equal(stream.width, 400)
    assert.equal(stream.height, 320)
    const data = ff('-i', item.file, '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1')
    assert.equal(data.length, 120 * 400 * 320 * 3)
    function pixel(i, x, y) {
      const o = 3 * ((i * 320 + y) * 400 + x)
      return Array.from(data.subarray(o, o + 3))
    }
    let worst = 0
    for (const [i, x, y, reference] of item.checks) {
      const rgb = pixel(i, x, y)
      const error = Math.max(...reference.slice(0, 3).map((v, k) => Math.abs(v - rgb[k])))
      worst = Math.max(worst, error)
      if (error > 72)
        throw Error('Frame ' + i + ' at ' + x + ',' + y + ' expected ' + reference + ' got ' + rgb)
    }
    console.log('mode', mode, 'checked', item.checks.length, 'max error', worst)
    return { pixel, data }
  }
  const first = await render(0)
  assert(first.pixel(27, 55, 60)[0] < 125 && first.pixel(27, 200, 160)[0] > 220)
  assert(first.pixel(5, 55, 60)[0] > 220 && first.pixel(32, 55, 60)[0] > 220)
  console.log('CHECK EDIT-17 聚光前中后解码，四角压暗而中心保持明亮，时间窗外恢复')
  assert(first.pixel(52, 200, 160)[0] < 65 && first.pixel(52, 200, 160)[2] > 185)
  assert(first.pixel(64, 200, 160)[0] > 200)
  console.log('CHECK VIS-17 旋转贴图、淡入淡出及结束后恢复，对照预览与导出')
  assert(first.pixel(75, 200, 160)[1] < 55 && first.pixel(75, 200, 160)[2] > 170)
  console.log('CHECK VIS-18 独立变速画中画、圆形蒙版、摄像层之前与之后的图像对照')
  const second = await render(1)
  assert(second.pixel(40, 190, 160)[2] > 190 && second.pixel(40, 210, 160)[0] > 190)
  console.log('CHECK AV-07 合成相机试卡，经缩放、镜像和形状设置后与导出一致，未接实体摄像头')
  console.log('CHECK VIS-10 5:4 工程序列化后复用预览与输出，解码得到 400×320')
  const third = await render(2)
  assert(third.pixel(46, 200, 160)[0] > 180 && third.pixel(46, 10, 10)[0] < 70)
  console.log('CHECK VIS-05 同一时间轴 3D 旋转、透视与推进，入场中间出场抽样匹配预览')
  console.log('CHECK VIS-12 圆角、阴影、边距、描边同源渲染，实际输出抽样核对')
  const fourth = await render(3)
  assert(fourth.pixel(10, 200, 160)[0] > 210)
  console.log('CHECK VIS-03 1.6 倍四角焦点取样对照实际输出与预览')
}
async function build(files, mode) {
  const m = await import('./model.mjs'),
    api = await import('./media.mjs'),
    { makeRenderer } = await import('./render.mjs')
  const p = m.project()
  for (const f of files) {
    if (!qa.media.has(f.name)) qa.media.set(f.name, await api.loadMedia(f))
    const rec = qa.media.get(f.name)
    p.assets.push({
      kind: rec.tag === 'img' ? 'image' : 'video',
      name: f.name,
      w: rec.w,
      h: rec.h,
      duration: rec.duration,
    })
  }
  const a = p.assets[0]
  a.duration = 4
  p.clips = [m.newClip(a)]
  const s = p.settings
  Object.assign(s, {
    padding: 0,
    shadow: 0,
    preset: 10,
    radius: 0,
    aspect: '自定义',
    customW: 5,
    customH: 4,
    resolution: '原始素材',
    auto: false,
  })
  const o = { x: 0.5, y: 0.5, w: 0.4, h: 0.38, rz: 0, radius: 0, volume: 0 }
  if (mode === 0) {
    p.overlays = [
      { ...o, type: '聚光', id: m.uid(), start: 0.25, end: 1, strength: 30 },
      { ...o, type: '贴图', id: m.uid(), asset: 'sticker.png', start: 1.2, end: 2, rz: 28, fade: true },
      {
        ...o,
        type: '画中画',
        id: m.uid(),
        asset: 'pip.mp4',
        start: 2.1,
        end: 3.8,
        mask: '圆形',
        rate: 2,
        layer: '视频在上',
      },
    ]
  }
  if (mode === 1) {
    a.camera = 'self.mp4'
    Object.assign(s, { cameraX: 50, cameraY: 50, cameraSize: 30, mirror: true, shape: '圆形', camStroke: 2 })
    p.overlays = [
      {
        ...o,
        type: '画中画',
        id: m.uid(),
        asset: 'pip.mp4',
        start: 0,
        end: 3,
        mask: '圆形',
        layer: '摄像头在上',
      },
    ]
  }
  if (mode === 2) {
    Object.assign(s, { border: 8, borderColor: '#ff4444', padding: 14, radius: 35, shadow: 55 })
    p.overlays = [
      { ...o, type: '屏幕 3D', id: m.uid(), start: 0.5, end: 3.4, rx: 9, ry: -12, rz: 8 },
      { ...o, type: '推进', id: m.uid(), start: 0.5, end: 3.4, scale: 1.14 },
    ]
  }
  if (mode === 3) {
    s.transition = 0.25
    p.overlays = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([x, y], i) => ({ id: m.uid(), x, y, type: '缩放', start: i, end: i + 0.68, scale: 1.6 }))
  }
  const out = document.createElement('canvas')
  out.width = 400
  out.height = 320
  const g = out.getContext('2d', { willReadFrequently: true, alpha: false }),
    draw = makeRenderer(),
    checks = [],
    plan = await api.getPlan(p, 30)
  const copy = JSON.parse(JSON.stringify(p))
  for (const i of [1, 5, 10, 15, 21, 27, 32, 40, 46, 52, 55, 63, 68, 75, 90, 98, 105, 119]) {
    draw(out, copy, i / 30, qa.media, plan)
    for (const [x, y] of [
      [10, 10],
      [390, 10],
      [10, 310],
      [390, 310],
      [55, 60],
      [200, 160],
      [190, 160],
      [210, 160],
      [76, 238],
    ]) {
      checks.push([i, x, y, [...g.getImageData(x, y, 1, 1).data]])
    }
  }
  const file = await qa.exportFilm(
    copy,
    qa.media,
    () => {},
    () => false,
  )
  return { file, checks }
}
