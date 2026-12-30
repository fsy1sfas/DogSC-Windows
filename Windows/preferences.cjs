const { app, dialog } = require('electron')
const fs = require('node:fs'),
  io = fs.promises,
  path = require('node:path'),
  { randomUUID } = require('node:crypto')
const options = ['projects', 'exports', 'library']
const location = () => path.join(app.getPath('userData'), 'locations.json')
let config
function read() {
  if (config) return config
  try {
    config = JSON.parse(fs.readFileSync(location(), 'utf8'))
  } catch {
    config = {}
  }
  return config
}
// This preference is shared by the recorder and editor, independently of a project.
// An untouched profile keeps the existing per-project choice until the first toggle.
function autoZoom(value) {
  const file = path.join(app.getPath('userData'), 'auto-zoom.json')
  if (value === undefined) {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
      return typeof saved === 'boolean' ? saved : null
    } catch (err) {
      if (err.code === 'ENOENT') return null
      if (err instanceof SyntaxError) return false
      throw err
    }
  }
  if (typeof value !== 'boolean') throw Error('自动聚焦开关无效')
  // Serialize these tiny writes so rapid toggles always commit in click order.
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(tmp, JSON.stringify(value) + '\n', { flag: 'wx' })
    fs.renameSync(tmp, file)
  } finally {
    fs.rmSync(tmp, { force: true })
  }
  return value
}
function directory(key) {
  const cached = read()[key]
  if (typeof cached === 'string' && path.isAbsolute(cached)) return cached
  if (key === 'exports') return app.getPath('videos')
  if (key === 'library') return path.join(app.getPath('videos'), 'DogSC', '收藏')
  return path.join(app.getPath('videos'), 'DogSC')
}
async function write(next) {
  const tmp = location() + '.' + randomUUID() + '.tmp'
  await io.writeFile(tmp, JSON.stringify(next), { flag: 'wx' })
  await io.rename(tmp, location())
  config = next
}
function show() {
  return { prefix: read().prefix || '', ...Object.fromEntries(options.map((k) => [k, directory(k)])) }
}
async function select(win, key, reset) {
  if (!options.includes(key)) throw Error('无法修改此选项')
  const next = { ...read() }
  if (reset) delete next[key]
  else {
    const d = await dialog.showOpenDialog(win, {
      title: '选择默认目录',
      defaultPath: directory(key),
      properties: ['openDirectory', 'createDirectory'],
    })
    if (d.canceled) return show()
    next[key] = d.filePaths[0]
  }
  await write(next)
  return show()
}
async function prefix(value) {
  if (typeof value !== 'string' || value.length > 40 || /[\\/:*?"<>|\x00-\x1f]/.test(value))
    throw Error('命名请使用 40 位以内的合法文件名')
  await write({ ...read(), prefix: value.trim() })
}
async function favorite(pathname, name) {
  const root = directory('library')
  await io.mkdir(root, { recursive: true })
  const ext = path.extname(pathname),
    label = path
      .basename(name || pathname)
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
      .slice(0, 70)
  const n = path.basename(label, ext) + '-' + randomUUID().slice(0, 8) + ext
  await io.copyFile(pathname, path.join(root, n), fs.constants.COPYFILE_EXCL)
  return n
}
async function favorites() {
  const root = directory('library')
  await io.mkdir(root, { recursive: true })
  return (await io.readdir(root, { withFileTypes: true }))
    .filter((e) => e.isFile() && /\.(mp4|mov|webm|m4a|wav|mp3|ogg|flac|png|jpg|jpeg|webp|gif)$/i.test(e.name))
    .map((e) => e.name)
}
async function fromLibrary(dir, name) {
  if (!(await favorites()).includes(name)) throw Error('收藏中未找到这个素材')
  const dest = randomUUID() + path.extname(name)
  await io.copyFile(path.join(directory('library'), name), path.join(dir, dest), fs.constants.COPYFILE_EXCL)
  return dest
}
module.exports = { autoZoom, directory, show, select, prefix, favorite, favorites, fromLibrary }
