'use strict'
// Portable installs: obtain a verified side-by-side ZIP, never replace a running executable.
const fs = require('node:fs/promises'),
  path = require('node:path'),
  crypto = require('node:crypto')
const owner = 'fsy1sfas/DogSC-Windows'
function parts(tag) {
  const m = /^(?:windows-)?(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(tag)
  return m ? [+m[1], +m[2], +m[3], m[4] ? +m[4] : Infinity] : null
}
function compare(a, b) {
  const l = parts(a),
    r = parts(b)
  if (!l || !r) throw Error('版本格式无效')
  for (let i = 0; i < l.length; i++) if (l[i] !== r[i]) return l[i] > r[i] ? 1 : -1
  return 0
}
function choose(rows, current) {
  for (const x of rows
    .filter((x) => !x.draft && x.tag_name?.startsWith('windows-') && parts(x.tag_name))
    .sort((x, y) => compare(y.tag_name, x.tag_name))) {
    if (compare(x.tag_name, current) <= 0) return null
    const version = x.tag_name.slice(8),
      name = 'DogSC-Windows-' + version + '-x64.zip'
    const asset = x.assets?.find((a) => a.name === name)
    if (!asset || !(asset.size > 0 && asset.size <= 1.2e9) || !/^sha256:[0-9a-f]{64}$/.test(asset.digest))
      continue
    return {
      version,
      name,
      bytes: asset.size,
      digest: asset.digest.slice(7),
      url: 'https://github.com/' + owner + '/releases/download/' + x.tag_name + '/' + name,
      notes: (x.body || '').slice(0, 2400),
    }
  }
  return null
}
async function lookup(current) {
  const r = await fetch('https://api.github.com/repos/' + owner + '/releases?per_page=30', {
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
    headers: { 'User-Agent': 'DogSC-Windows/' + current },
  })
  if (!r.ok) throw Error('GitHub 版本查询失败，状态码 ' + r.status)
  return choose(await r.json(), current)
}
function install({ main, idle, send, dialog, shell, app, version }) {
  let offer = null,
    running = false
  async function check(manual) {
    if (!idle() || running) return '录制或导出结束后再检查'
    running = true
    try {
      offer = await lookup(version)
      if (!offer) return '当前已是最新版 ' + version
      if (!idle()) return '任务结束后可查看新版'
      const { response } = await dialog.showMessageBox(main(), {
        type: 'info',
        title: 'DogSC Windows',
        message: '发现新版 ' + offer.version,
        detail: offer.notes.slice(0, 560) + '\n\n下载并校验 ZIP 后，解压到新目录使用。旧版和工程将保留。',
        buttons: ['稍后', '下载新版'],
        cancelId: 0,
        defaultId: 0,
      })
      if (!response || !idle()) return '新版 ' + offer.version + ' 可用'
      const selected = await dialog.showSaveDialog(main(), {
        title: '下载更新包',
        defaultPath: path.join(app.getPath('downloads'), offer.name),
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
      })
      if (selected.canceled) return '已取消下载'
      const filename = selected.filePath
      if (!filename.toLowerCase().endsWith('.zip')) throw Error('请选择 ZIP 文件')
      const tmp = filename + '.' + crypto.randomUUID() + '.tmp'
      let handle
      try {
        const signal = AbortSignal.timeout(600000)
        let response = await fetch(offer.url, { redirect: 'manual', signal })
        if (response.status === 302) {
          const redirect = new URL(response.headers.get('location'))
          if (
            redirect.protocol !== 'https:' ||
            !['release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(
              redirect.hostname,
            )
          )
            throw Error('下载来源不符合预期')
          response = await fetch(redirect, { redirect: 'error', signal })
        }
        if (!response.ok) throw Error('更新包下载失败')
        handle = await fs.open(tmp, 'wx')
        let received = 0,
          last = -1
        const hash = crypto.createHash('sha256')
        for await (const chunk of response.body) {
          received += chunk.byteLength
          if (received > offer.bytes) throw Error('文件长度异常')
          hash.update(chunk)
          await handle.writeFile(chunk)
          const percent = Math.floor((received * 100) / offer.bytes)
          if (last !== percent) {
            send('updateProgress', percent)
            main().setProgressBar(percent / 100)
            last = percent
          }
        }
        await handle.sync()
        await handle.close()
        handle = null
        if (received !== offer.bytes || hash.digest('hex') !== offer.digest)
          throw Error('下载包校验失败，已丢弃')
        await fs.copyFile(tmp, filename, require('node:fs').constants.COPYFILE_EXCL)
        shell.showItemInFolder(filename)
        return '下载完成，已核对 SHA-256'
      } finally {
        await handle?.close().catch(() => {})
        await fs.unlink(tmp).catch(() => {})
        if (!main().isDestroyed()) main().setProgressBar(-1)
      }
    } catch (e) {
      if (manual) throw Error(e.code === 'EEXIST' ? '此文件已存在，请换个文件名' : e.message)
      return '暂时无法检查更新'
    } finally {
      running = false
    }
  }
  return check
}
module.exports = { install, lookup, choose, compare }
