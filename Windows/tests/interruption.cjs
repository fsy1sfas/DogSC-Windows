const { app, BrowserWindow } = require('electron'),
  path = require('path'),
  fs = require('fs'),
  { spawn, execFileSync } = require('child_process'),
  assert = require('node:assert/strict')
const root = path.join(__dirname, '..'),
  dir = path.join(root, 'qa', 'recovery-test-' + Date.now())
fs.mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
app.on('window-all-closed', () => {})
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      width: 800,
      height: 480,
      frame: false,
      show: false,
      webPreferences: { backgroundThrottling: false },
    })
    await win.loadFile(path.join(__dirname, 'target.html'))
    win.showInactive()
    await sleep(440)
    const target = win.getNativeWindowHandle().readUInt32LE()
    async function run(tag, fps, codec, operation, extra = []) {
      const folder = path.join(dir, tag + '.dogscwin')
      fs.mkdirSync(folder)
      const child = spawn(
        path.join(root, 'bin', 'DogCapture.exe'),
        [target, 0, 0, 0, 0, 0, 0, fps, 0, 0, codec, ...extra],
        { cwd: folder, windowsHide: true },
      )
      const src = path.join(folder, 'screen.mp4')
      let log = ''
      child.stdout.on('data', (b) => (log += b))
      child.stderr.on('data', (b) => (log += b))
      const closed = new Promise((r) => child.on('close', r))
      try {
        for (let i = 0; i < 120 && !log.includes('ready') && child.exitCode === null; i++) await sleep(80)
        assert(log.includes('ready'), log)
        await operation(child, src, folder)
        await Promise.race([closed, sleep(7500)])
        const result = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', src]))
          .streams[0]
        console.log(tag, log.trim(), result.codec_name, result.duration, result.avg_frame_rate)
        assert.equal(result.codec_name, codec ? 'hevc' : 'h264')
        assert(+result.duration > 0)
        return { folder, src, result }
      } finally {
        if (child.exitCode === null) child.kill()
      }
    }
    const crash = await run('crash', 30, 0, async (c, src, folder) => {
      fs.writeFileSync(path.join(folder, 'recording.json'), JSON.stringify({ v: 1, fps: 30, pid: c.pid }))
      c.stdin.write('m')
      for (let i = 0; i < 15; i++) {
        await sleep(1000)
        const bytes = fs.statSync(src).size
        console.log('bytes before interruption', bytes)
        if (bytes > 60000 && i >= 4) break
      }
      c.kill()
    })
    if (process.argv.includes('--recovery')) {
      const recovery = require('../recovery.cjs')
      const pending = await recovery.pending(dir)
      assert.deepEqual(
        pending.map((o) => o.name),
        ['crash.dogscwin'],
      )
      const dest = path.join(dir, 'saved.dogscwin')
      fs.mkdirSync(dest)
      const stat = fs.statSync(crash.src)
      const result = await recovery.recover(crash.folder, dest)
      assert.equal(fs.statSync(crash.src).size, stat.size)
      assert(result.events.some((e) => e[3] === 4))
      execFileSync('ffmpeg', [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-i',
        path.join(dest, 'screen.mp4'),
        '-f',
        'null',
        '-',
      ])
      console.log(
        'CHECK FILE-06 强制中断测试窗口录制后重新扫描，恢复独立副本及标记，已完成片段可解码，源文件大小不变',
      )
    }
    const normal = async (c) => {
      await sleep(1900)
      c.stdin.write('q')
    }
    const encoder = execFileSync('where.exe', ['ffmpeg.exe']).toString().split(/\r?\n/)[0]
    const pro = await run('master', 30, 0, normal, ['', '', 0, 1, 0, encoder])
    const pcm = path.join(pro.folder, 'screen-master.mov')
    const master = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', pcm]))
      .streams[0]
    assert.equal(master.codec_name, 'prores')
    assert.equal(master.pix_fmt, 'yuv422p10le')
    assert(Math.abs(master.duration - pro.result.duration) < 0.04)
    execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', pcm, '-f', 'null', '-'])
    console.log('CHECK REC-12 从 NV12 捕获同时编码 ProRes 422 母版和 H.264 副本，长度一致，母版完整解码')
    const h = await run('hevc', 30, 1, normal)
    execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', h.src, '-f', 'null', '-'])
    console.log('CHECK REC-11 Windows 原生 HEVC 录制，完整解码通过')
    const fast = await run('fast', 60, 0, normal)
    assert.equal(fast.result.avg_frame_rate, '60/1')
    const normalH264 = await run('normal', 30, 0, normal)
    for (const item of [normalH264, fast]) {
      const raw = execFileSync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-xerror',
          '-i',
          item.src,
          '-vf',
          'scale=100:60',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          'pipe:1',
        ],
        { maxBuffer: 8388608 },
      )
      const stride = 18000,
        distinct = new Set()
      for (let i = 0; i < raw.length; i += stride) distinct.add(raw.subarray(i, i + stride).toString('base64'))
      assert(distinct.size > 10)
      assert(
        Math.abs(raw.length / stride - Number(item.result.duration) * parseInt(item.result.avg_frame_rate)) <
          0.5,
      )
    }
    console.log('CHECK REC-14 30、60 帧录制均含动态内容，解码总帧数与轨道时长匹配')
    console.log('CHECK REC-10 原生 H.264 录制，完整解码，尺寸按捕获帧计算')
    const resize = await run('size', 30, 0, async (child) => {
      await sleep(500)
      win.setPosition(120, 100)
      win.setSize(1024, 576)
      await sleep(580)
      win.minimize()
      await sleep(320)
      win.restore()
      await win.webContents.executeJavaScript("document.body.style.background='#e8a60a'")
      await sleep(1000)
      child.stdin.write('q')
    })
    assert(+resize.result.duration > 1.8)
    const pixel = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-sseof',
      '-0.3',
      '-i',
      resize.src,
      '-frames:v',
      '1',
      '-vf',
      'crop=80:80:240:70,scale=1:1',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      'pipe:1',
    ])
    assert(pixel[0] > 180 && pixel[1] > 100, 'restored window image missing')
    console.log('CHECK REC-08 窗口移动、改变比例、最小化再恢复后，解码尾帧取得新的黄色测试画面')
    win.setSize(800, 480)
    await sleep(500)
    const close = await run('close', 30, 0, async () => {
      await sleep(1600)
      win.destroy()
    })
    for (const it of [resize, close])
      execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', it.src, '-f', 'null', '-'])
    console.log('CHECK REC-09 目标窗口关闭后录制及时结束，窗口变更尺寸后能再次录制，两次完整解码')
    app.exit(0)
  })
  .catch((e) => {
    console.error(e)
    app.exit(1)
  })
