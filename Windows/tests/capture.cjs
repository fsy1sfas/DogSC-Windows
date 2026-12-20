const { app, BrowserWindow } = require('electron'),
  path = require('path'),
  fs = require('fs'),
  { spawn } = require('child_process')
const root = path.join(__dirname, '..'),
  dir = path.join(root, 'qa', 'cap-' + Date.now())
fs.mkdirSync(dir, { recursive: true })
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      width: 960,
      height: 540,
      frame: false,
      show: false,
      webPreferences: { backgroundThrottling: false },
    })
    await win.loadFile(path.join(__dirname, 'target.html'))
    console.log(
      await win.webContents.executeJavaScript(
        `Promise.all([...[ 'avc1.420028','hvc1.1.6.L120.B0'].map(codec=>VideoEncoder.isConfigSupported({codec,width:1280,height:720,bitrate:6000000,framerate:30}).then(x=>x.supported)),AudioEncoder.isConfigSupported({codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:128000}).then(x=>x.supported)])`,
      ),
    )
    win.showInactive()
    await delay(350)
    console.log(dir)
    const child = spawn(
      path.join(root, 'bin', 'DogCapture.exe'),
      [win.getNativeWindowHandle().readUInt32LE(), 0, 0, 0, 0, 0, 0, 30, 0, 0, 0],
      { cwd: dir, windowsHide: true },
    )
    child.stderr.on('data', (x) => console.error(x.toString()))
    child.stdout.on('data', async (x) => {
      console.log(x.toString())
      if (!x.toString().includes('ready')) return
      await delay(750)
      child.stdin.write('p')
      await delay(440)
      child.stdin.write('r')
      await delay(500)
      child.stdin.write('m')
      await delay(1350)
      child.stdin.write('q')
    })
    child.on('close', (code) => {
      console.log('exit', code)
      app.exit(code)
    })
    setTimeout(() => {
      child.kill()
      app.exit(4)
    }, 18000)
  })
  .catch((e) => {
    console.error(e)
    app.exit(2)
  })
