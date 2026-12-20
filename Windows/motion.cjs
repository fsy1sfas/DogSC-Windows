'use strict'
// Motion pages live in a dedicated, ephemeral Chromium session. No file://,
// network, navigation, preload or renderer IPC. Only user-selected HTML enters
// this process. The project persists rendered pixels, never executable pages.
const { BrowserWindow, session, dialog } = require('electron')
const { randomUUID } = require('node:crypto'),
  fs = require('node:fs/promises'),
  path = require('node:path')
let view, bucket
function close() {
  if (view && !view.isDestroyed()) view.destroy()
  view = null
  bucket = null
}
async function prepare(html) {
  close()
  if (Buffer.byteLength(html) > 4 * 1024 * 1024) throw Error('模板请控制在 4 MB 以内')
  bucket = session.fromPartition('motion-' + randomUUID())
  bucket.setPermissionCheckHandler(() => false)
  bucket.setPermissionRequestHandler((wc, perm, cb) => cb(false))
  bucket.on('will-download', (e) => e.preventDefault())
  bucket.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !d.url.startsWith('data:') }))
  const w = (view = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    width: 1280,
    height: 720,
    useContentSize: true,
    webPreferences: {
      session: bucket,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      disableDialogs: true,
      offscreen: true,
    },
  }))
  w.webContents.setAudioMuted(true)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  w.webContents.on('will-attach-webview', (e) => e.preventDefault())
  const csp =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'; connect-src 'none'\">"
  await w.loadURL(
    'data:text/html;charset=utf-8,' +
      encodeURIComponent('<!doctype html>' + csp + '<style>html,body{margin:0;overflow:hidden}</style>' + html),
  )
  return w.webContents.executeJavaScript(
    "(()=>{const e=document.getElementById('dogsc-params');return {duration:Math.min(60,Math.max(.1,Number(document.querySelector('meta[name=dogsc-duration]')?.content)||3)),params:e?JSON.parse(e.textContent):{}}})()",
  )
}
async function open(main) {
  const pick = await dialog.showOpenDialog(main, {
    title: '导入本地 HTML 动效',
    filters: [{ name: 'DogSC HTML', extensions: ['dmhtml', 'html'] }],
  })
  if (pick.canceled) return
  const info = await dialog.showMessageBox(main, {
    type: 'question',
    message: '渲染本地 HTML 动效？',
    detail: '模板将运行在独立的离线沙箱中。只打开可信模板。工程中存放渲染后的视频，修改源文件后请重新导入。',
    buttons: ['渲染', '取消'],
    cancelId: 1,
  })
  if (info.response) return
  const src = pick.filePaths[0]
  if ((await fs.stat(src)).size > 4194304) throw Error('模板超过 4 MB')
  const source = await fs.readFile(src, 'utf8')
  return { ...(await prepare(source)), source, name: path.basename(src) }
}
const seek = async (time, params) => {
  const { __layout = {}, ...values } = params
  for (const [k, v] of Object.entries(values)) {
    document.documentElement.style.setProperty('--' + k, String(v))
    for (const el of document.querySelectorAll('[data-param]'))
      if (el.dataset.param === k) el.textContent = String(v)
  }
  if (typeof window.dogsc?.seek === 'function') await window.dogsc.seek(time)
  for (const anim of document.getAnimations()) {
    anim.pause()
    anim.currentTime = time * 1000
  }
  for (const [i, node] of [...document.querySelectorAll('[data-param]')].entries()) {
    const item = __layout[i] || {}
    node.style.translate = (Number(item.x) || 0) + 'px ' + (Number(item.y) || 0) + 'px'
    node.style.visibility = item.hidden ? 'hidden' : 'visible'
  }
  await document.fonts.ready
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
}
async function frame(t, params) {
  if (!view || !Number.isFinite(t) || t < 0 || t > 60) throw Error('动效时间无效')
  const wc = view.webContents
  await wc.executeJavaScript('(' + seek.toString() + ')(' + String(t) + ',' + JSON.stringify(params) + ')')
  return (await wc.capturePage()).resize({ width: 1280, height: 720 }).toPNG()
}
async function preview(params) {
  const png = await frame(0.8, params)
  const boxes = await view.webContents.executeJavaScript(
    `[...document.querySelectorAll('[data-param]')].map((el,i)=>{const r=el.getBoundingClientRect();return {i,x:r.left/innerWidth,y:r.top/innerHeight,w:r.width/innerWidth,h:r.height/innerHeight,name:el.dataset.param}})`,
  )
  return { png, boxes }
}
module.exports = { open, prepare, frame, close, preview }
