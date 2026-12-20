// Use only a compositor-owned synthetic surface. No real monitor, camera,
// clipboard or endpoint audio is read by this test.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { spawn, execFileSync: exec } = require('node:child_process'),
  { app, BrowserWindow } = require('electron')
const root = path.join(__dirname, '..'),
  dir = path.join(root, 'qa', 'surface-' + Date.now())
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
app.on('window-all-closed', () => {})
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      show: false,
      frame: false,
      width: 1140,
      height: 710,
      webPreferences: { backgroundThrottling: false },
    })
    await w.loadFile(path.join(__dirname, 'target.html'))
    const css =
      '<style>body{margin:0;background:#fd00fc}div{position:absolute;inset:0}main{width:348px;height:208px;position:absolute;top:112px;left:142px;background:#00df35}</style><div style="background:#fe03ee"><main></main></div>'
    await w.webContents.executeJavaScript('document.body.innerHTML=' + JSON.stringify(css))
    w.showInactive()
    await wait(500)
    const hwnd = w.getNativeWindowHandle().readUInt32LE()
    async function take(name, rect, codec = 0, compact = 0) {
      const folder = path.join(dir, name)
      fs.mkdirSync(folder, { recursive: true })
      const child = spawn(
        path.join(root, 'bin', 'DogCapture.exe'),
        [hwnd, 0, 0, ...rect, 30, 0, 0, codec, '', '', 0, 1, compact],
        { cwd: folder, windowsHide: true },
      )
      let log = ''
      const closed = new Promise((resolve) => child.once('close', resolve))
      child.stdout.on('data', (b) => (log += b))
      child.stderr.on('data', (b) => (log += b))
      try {
        for (let i = 0; i < 120 && child.exitCode == null && !log.includes('ready'); i++) await wait(80)
        assert(log.includes('ready'), log)
        await wait(codec ? 2500 : 1200)
        child.stdin.end('q')
        assert.equal(await Promise.race([closed, wait(8000).then(() => -1)]), 0)
        const f = path.join(folder, 'screen.mp4'),
          stream = JSON.parse(exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', f])).streams[0]
        return { f, stream }
      } finally {
        if (child.exitCode == null) child.kill()
      }
    }
    const area = await take('area', [156, 126, 320, 180])
    assert.equal(area.stream.width, 320)
    assert.equal(area.stream.height, 180)
    const image = exec(
      'ffmpeg',
      ['-v', 'error', '-xerror', '-i', area.f, '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
      { maxBuffer: 32 * 1024 * 1024 },
    )
    for (let i = 0; i < image.length; i += 3)
      assert(
        image[i] < 35 && image[i + 1] > 164 && image[i + 2] < 94,
        'outside crop: ' + Array.from(image.slice(i, i + 3)),
      )
    console.log('CHECK REC-05 用受控窗口模拟屏幕，GPU 裁取 320×180，逐像素确认不含外部品红边缘')
    const full = await take('surface', [0, 0, 0, 0])
    const grid = exec('ffmpeg', [
      '-v',
      'error',
      '-xerror',
      '-i',
      full.f,
      '-vf',
      'scale=100:60',
      '-frames:v',
      '1',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      'pipe:1',
    ])
    for (const [x, y] of [
      [2, 2],
      [2, 57],
      [97, 2],
      [97, 57],
    ]) {
      const i = (y * 100 + x) * 3
      assert(grid[i] > 200 && grid[i + 2] > 190)
    }
    console.log('SYNTHETIC REC-04 受控测试窗口覆盖四个彩色边角，未录制真实桌面')
    await w.webContents.executeJavaScript(
      'document.body.innerHTML="<canvas width=1150 height=730></canvas>";(()=>{const g=document.querySelector("canvas").getContext("2d"),d=g.createImageData(1150,730),x=new Uint32Array(d.data.buffer);let q=0,s=101;for(let i=0;i<x.length;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;x[i]=(s&0x3f3f3f)|0xff808080}function step(){q=(q+1)%1150;g.putImageData(d,q,0);g.putImageData(d,q-1150,0);requestAnimationFrame(step)}step()})()',
    )
    await wait(300)
    const normal = await take('normal', [0, 0, 0, 0], 1, 0),
      small = await take('compact', [0, 0, 0, 0], 1, 1)
    for (const key of ['width', 'height', 'codec_name', 'r_frame_rate'])
      assert.equal(normal.stream[key], small.stream[key])
    assert(
      +small.stream.bit_rate < +normal.stream.bit_rate,
      'rate did not decrease: ' + small.stream.bit_rate + ' ' + normal.stream.bit_rate,
    )
    console.log(
      'CHECK REC-13 同尺寸同帧率和高运动测试图，HEVC 正常 / 紧凑码率 ' +
        normal.stream.bit_rate +
        ' / ' +
        small.stream.bit_rate +
        ' bps',
    )
    app.exit(0)
  })
  .catch((e) => {
    console.error(e)
    app.exit(1)
  })
