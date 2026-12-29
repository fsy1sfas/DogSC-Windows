'use strict'
const fs = require('node:fs'),
  io = fs.promises,
  path = require('node:path'),
  { randomUUID } = require('node:crypto')
const previous = (dir) => path.join(dir, 'Windows.previous.json')
const manifest = (dir) => path.join(dir, 'Windows.json')
function mediaPath(dir, name) {
  if (
    typeof name !== 'string' ||
    !/^[a-z0-9_-]+\.(mp4|mov|webm|weba|m4a|wav|mp3|ogg|flac|png|jpg|jpeg|webp|gif)$/i.test(name)
  )
    throw Error('素材名称无效')
  const filename = path.join(dir, name),
    stat = fs.lstatSync(filename)
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('素材不是工程中的普通文件')
  return { filename, stat }
}
function decode(raw) {
  const doc = JSON.parse(raw)
  if (doc?.format !== 1) throw Object.assign(Error('工程版本不兼容，未修改原件'), { code: 'VERSION' })
  const s = doc.state
  if (
    !Array.isArray(s?.assets) ||
    !s.assets.length ||
    !Array.isArray(s.clips) ||
    !s.clips.length ||
    !s.settings
  )
    throw Error('工程内容不完整')
  const names = new Set(s.assets.map((a) => a.name))
  if (
    s.clips.some(
      (c) => !names.has(c.asset) || !(c.rate > 0) || !(c.start >= 0) || !(c.freeze > 0 || c.length > 0),
    )
  )
    throw Error('主轨引用失效')
  return s
}
async function readProject(dir, locate) {
  let state,
    damaged = false
  try {
    state = decode(await io.readFile(manifest(dir), 'utf8'))
  } catch (e) {
    if (e.code && e.code !== 'ENOENT') throw e
    try {
      state = decode(await io.readFile(previous(dir), 'utf8'))
      damaged = true
    } catch {
      throw e
    }
  }
  for (const a of state.assets) {
    try {
      mediaPath(dir, a.name)
    } catch (e) {
      if (!locate || e.code !== 'ENOENT') throw e
      const source = await locate(a)
      if (!source) throw Error('缺失素材未重新连接，工程未打开')
      const inf = await io.lstat(source)
      if (
        !inf.isFile() ||
        inf.isSymbolicLink() ||
        path.extname(source).toLowerCase() !== path.extname(a.name).toLowerCase() ||
        (a.bytes && a.bytes !== inf.size)
      )
        throw Error('选择的文件类型或大小不同，请选择原素材')
      await io.copyFile(source, path.join(dir, a.name), fs.constants.COPYFILE_EXCL)
      mediaPath(dir, a.name)
    }
  }
  return { state, damaged }
}
async function replace(dst, data, promote = io.rename) {
  const tmp = dst + '.' + randomUUID() + '.tmp'
  let h
  try {
    h = await io.open(tmp, 'wx')
    await h.writeFile(data)
    await h.sync()
    await h.close()
    h = null
    await promote(tmp, dst)
  } catch (e) {
    if (h) await h.close().catch(() => {})
    await io.unlink(tmp).catch(() => {})
    throw e
  }
}
function saves(promote = io.rename) {
  let tail = Promise.resolve()
  return function enqueue(dir, state) {
    const raw = JSON.stringify({ format: 1, state })
    const task = tail.then(async () => {
      decode(raw)
      const dst = manifest(dir)
      let prior
      try {
        prior = await io.readFile(dst)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
      if (prior) {
        let good = true
        try {
          decode(prior.toString('utf8'))
        } catch (e) {
          if (e.code === 'VERSION') throw e
          good = false
        }
        if (good) await replace(previous(dir), prior)
        else await replace(path.join(dir, 'Windows.damaged-' + randomUUID() + '.json'), prior)
      }
      await replace(dst, raw, promote)
      return dir
    })
    tail = task.catch(() => {})
    return task
  }
}
async function checkOutput(dst, ext, paths) {
  if (path.extname(dst).toLowerCase() !== '.' + ext) throw Error('导出文件扩展名必须为 .' + ext)
  const canonical = async (p) =>
    (
      await io.realpath(p).catch((e) => {
        if (e.code !== 'ENOENT') throw e
        return path.resolve(p)
      })
    ).toLowerCase()
  const name = await canonical(dst)
  const stat = async (p) =>
    io.stat(p, { bigint: true }).catch((e) => {
      if (e.code !== 'ENOENT') throw e
      return null
    })
  const target = await stat(dst)
  for (const p of paths) {
    if (name === (await canonical(p))) throw Error('不能覆盖工程或原始素材')
    if (target) {
      const source = await stat(p)
      if (source && target.dev === source.dev && target.ino === source.ino)
        throw Error('不能覆盖原始素材的链接')
    }
  }
}
async function startOutput(dst, ext, paths) {
  await checkOutput(dst, ext, paths)
  const tmp = dst + '.' + randomUUID() + '.tmp'
  return { tmp, target: dst, handle: await io.open(tmp, 'wx'), ext, paths }
}
async function finish(out, ok, promote = io.rename) {
  const { tmp, target, handle, ext, paths } = out
  try {
    if (ok) await handle.sync()
    await handle.close()
    if (ok) {
      await checkOutput(target, ext, paths)
      await promote(tmp, target)
      return target
    }
    await io.unlink(tmp)
  } catch (e) {
    await handle.close().catch(() => {})
    await io.unlink(tmp).catch(() => {})
    throw e
  }
}
module.exports = { mediaPath, readProject, saves, startOutput, finish, checkOutput, manifest, previous }
