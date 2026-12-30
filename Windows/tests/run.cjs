const { BrowserWindow } = require('electron'),
  fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict')
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
module.exports = async ({
  main,
  app,
  send,
  startFolder,
  videos,
  openProject,
  startCapture,
  command,
  fileInfo,
  folder,
  setMode,
  calls,
}) => {
  const js = (script) => main.webContents.executeJavaScript(script)
  main.webContents.on('console-message', (e, ...args) => {
    if (e.level === 'error' || e.level === 'warning') console.log('UI', e.message, e.lineNumber)
  })
  const watchdog = setTimeout(() => app.exit(7), process.argv.includes('--long') ? 7200000 : 240000)
  const screenshot = async (name) => {
    await delay(550)
    fs.writeFileSync(path.join(videos(), name + '.png'), (await main.webContents.capturePage()).toPNG())
  }
  try {
    await new Promise((r) => main.webContents.once('did-finish-load', r))
    console.log('UI ready', await js('!!window.qa'))
    if (process.argv.includes('--auto-zoom')) {
      await require('./auto-zoom.cjs')({ app, main, js, startFolder, fileInfo, setMode, videos, screenshot })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--issue1-preview')) {
      calls.targets = () => []
      calls.devices = () => []
      await require('./issue1-preview.cjs')({ main, js, startFolder, fileInfo, videos })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--parity')) {
      await require('./parity.cjs')({
        js,
        main,
        app,
        startFolder,
        openProject,
        folder,
        setMode,
        calls,
        send,
        command,
        startCapture,
        videos,
        fileInfo,
        screenshot,
      })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--reference043')) {
      const ref = path.join(__dirname, '..', 'qa', 'reference043.dogscwin', 'Windows.json')
      const data = await openProject(ref)
      assert.equal(data.state.title, '海风日历 · 北岬灯塔')
      await js('qa.loadProject(' + JSON.stringify(data) + ')')
      main.setBounds({ x: 24, y: 24, width: 1440, height: 940 })
      await delay(1100)
      await js('(' + reference.toString() + ')()')
      await delay(750)
      main.webContents.invalidate()
      await screenshot('dogsc-editor-043')
      await screenshot('dogsc-editor-043')
      console.log('reference at', await js('qa.state.t'), await js('qa.state.page'))
      assert(!main.isVisible())
      console.log('Verified: opened isolated Beta 2 example, generated hidden editor preview')
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--v043')) {
      await require('./release043.cjs')({ main, js, startFolder, fileInfo, setMode, screenshot, videos })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--export-demo')) {
      await require('./showcase-export.cjs')({ main, js, videos, openProject })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--composite')) {
      await require('./composite.cjs')({ js, startFolder, fileInfo })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--showcase')) {
      await require('./showcase.cjs')({ js, app, main, videos, startCapture, command, folder })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--visual')) {
      await require('./visual.cjs')({ js })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--workflow')) {
      await require('./mcp-workflow.cjs')({ js, main, videos, startFolder, fileInfo })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--audio')) {
      await require('./audio-mix.cjs')({ js, startFolder, fileInfo })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--linked')) {
      await require('./linked-film.cjs')({ js, startFolder, fileInfo })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--film')) {
      await require('./film.cjs')({
        app,
        js,
        startFolder,
        fileInfo,
        videos,
        long: process.argv.includes('--long'),
      })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    await require('./trim-ui.cjs')(js)
    if (process.argv.includes('--redaction')) {
      await require('./redaction.cjs')({ app, js, startFolder, fileInfo })
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    if (process.argv.includes('--trim-only')) {
      clearTimeout(watchdog)
      app.exit(0)
      return
    }
    const quiet = process.argv.includes('--offline-editor')
    if (quiet) {
      const dir = await startFolder()
      require('node:child_process').execFileSync(
        'ffmpeg',
        [
          '-nostdin',
          '-v',
          'error',
          '-f',
          'lavfi',
          '-i',
          'testsrc2=s=640x360:r=30:d=4',
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          path.join(dir, 'screen.mp4'),
        ],
        { windowsHide: true },
      )
      await js(
        'qa.complete(' +
          JSON.stringify({ media: [fileInfo('screen.mp4')], events: [], frames: 120, fps: 30 }) +
          ')',
      )
    } else {
      const target = new BrowserWindow({
        width: 960,
        height: 540,
        frame: false,
        show: false,
        webPreferences: { backgroundThrottling: false },
      })
      await target.loadFile(path.join(__dirname, 'target.html'))
      target.showInactive()
      await delay(500)
      await startCapture(
        { fps: 30, system: false, mic: false },
        { hwnd: target.getNativeWindowHandle().readUInt32LE() },
      )
      for (let j = 0; j < 120; j++) {
        if (await js("document.getElementById('clock').textContent!=='00:00.00'")) break
        await delay(100)
      }
      await delay(600)
      command('p')
      await delay(450)
      command('r')
      command('m')
      await delay(2150)
      command('q')
      for (let i = 0; i < 120; i++) {
        if (await js('!!window.qa.state.plan')) break
        await delay(100)
      }
      target.destroy()
    }
    console.log(
      'project',
      folder(),
      await js('JSON.stringify([qa.state.p.clips,qa.state.p.markers,qa.state.plan?.count])'),
    )
    assert(await js('!!qa.state.plan'))
    await require('./editor-fixtures.cjs')(js)
    await require('./narration.cjs')(js)
    await js(
      'qa.state.p.assets[0].events=[[0,.18,.34,0],[.55,.19,.38,1],[1.4,.73,.32,0],[1.7,.77,.36,1]];qa.state.updatePlan()',
    )
    await js(
      "qa.state.seek(.42);qa.state.addEffect('字幕');qa.state.p.captions[0].text='Windows · 运镜与字幕测试';qa.state.p.captions[0].end=2.2;qa.state.select(null);qa.state.seek(1.1);document.querySelector('#motion').open=true;qa.save(false)",
    )
    if (!quiet) main.showInactive()
    await delay(500)
    console.log(
      await js(
        'JSON.stringify([qa.state.t,document.getElementById("position").textContent,qa.media.get("screen.mp4").el.readyState])',
      ),
    )
    await screenshot('editor')
    if (fs.existsSync(path.join(videos(), 'test.wav'))) {
      fs.copyFileSync(path.join(videos(), 'test.wav'), path.join(folder(), 'mic.wav'))
      const file = fileInfo('mic.wav')
      await js(
        "(async()=>{const {loadMedia}=await import('./media.mjs');const f=" +
          JSON.stringify(file) +
          ";const rec=await loadMedia(f);qa.media.set(f.name,rec);qa.state.p.assets.push({name:f.name,kind:'mic',duration:rec.duration});qa.state.p.assets[0].mic='mic.wav';await qa.save(false);await qa.state.transcribe()})()",
      )
      const heard = await js("document.querySelector('#dialogContent').textContent")
      if (heard.includes('你好世界今天天气很好'))
        console.log('CHECK SUB-03 Windows 生成的普通话测试句已在听写结果中命中')
      await js("document.querySelector('dialog').close()")
    }
    const motions = require('../motion.cjs')
    const all = () => BrowserWindow.getAllWindows()
    const count = all().length
    await motions.prepare(
      '<script>window.open("https://example.invalid/test");window.offline=fetch("https://example.invalid/test").then(()=>false,()=>true);</script>',
    )
    const isolated = all().find((b) => b !== main)
    assert(isolated && all().length === count + 1)
    assert.equal(await isolated.webContents.executeJavaScript('window.offline'), true)
    assert.equal(
      await isolated.webContents.executeJavaScript("typeof require+':'+typeof host"),
      'undefined:undefined',
    )
    motions.close()
    await delay(150)
    assert.equal(all().length, count)
    console.log('CHECK VIS-23 动效模板请求外部地址和新窗口均被禁用，页面无 Node 或宿主桥，关闭后窗口数复原')
    const cfg = await require('../motion.cjs').prepare(
      fs.readFileSync(path.join(__dirname, 'motion.dmhtml'), 'utf8'),
    )
    await js('qa.state.motion(' + JSON.stringify({ ...cfg, name: '测试动效' }) + ')')
    await js("document.querySelector('#bake').click()")
    for (let i = 0; i < 180; i++) {
      if (!(await js("document.getElementById('modal').open"))) break
      await delay(120)
    }
    console.log('motion', await js('JSON.stringify(qa.state.p.overlays)'))
    assert(await js("qa.state.p.overlays.some(o=>o.type==='画中画')"))
    for (const codec of fs.existsSync(path.join(videos(), 'test.wav'))
      ? ['avc', 'hevc', 'audio']
      : ['avc', 'hevc']) {
      console.log(
        codec,
        await js(
          "(async()=>{const q=qa.state.p;q.settings.codec='" +
            codec +
            "';q.settings.resolution='720p';q.settings.tiltY=" +
            (codec === 'avc' ? 0 : 13) +
            ';return await qa.exportFilm(q,qa.media,()=>{},()=>false)})()',
        ),
      )
    }
    const data = await openProject(path.join(folder(), 'Windows.json'))
    assert.equal(data.state.captions[0].text, 'Windows · 运镜与字幕测试')
    console.log('PASS')
    clearTimeout(watchdog)
    app.exit(0)
  } catch (e) {
    console.error(e)
    await screenshot('error')
    app.exit(1)
  }
}

async function reference() {
  const s = qa.state,
    p = s.p
  const { uid } = await import('./model.mjs')
  p.settings.capSize = 4.3
  p.settings.capHeight = 88
  p.settings.capBG = 81
  p.settings.showWave = false
  p.settings.showThumb = true
  p.settings.preset = 1
  p.captions = [
    [0, 2.8, '点右上角的「星夜」', 'Switch to night mode.'],
    [3.1, 6.1, '镜头会跟着点击放大', 'The camera follows your click.'],
    [6.3, 9.1, '再点左下角的声音开关', 'Try the sound switch.'],
    [9.5, 12.8, '录完以后，还能调整运镜', 'Fine-tune the zoom after recording.'],
  ].map(([start, end, text, en]) => ({ start, end, type: '字幕', id: uid(), text: text + '\n' + en }))
  s.$('tabs').querySelector('[data-page="字幕"]').click()
  s.seek(4.2)
  s.select(p.captions[1].id)
  await s.updatePlan()
}
