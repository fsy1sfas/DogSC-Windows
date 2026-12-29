'use strict'
const fs = require('node:fs/promises'),
  path = require('node:path'),
  { createHash, randomUUID } = require('node:crypto')
const hash = (data) => createHash('sha256').update(data).digest('hex')
const valid = /^([a-f0-9]{64})-([a-f0-9]{64})\.dscache$/
const GB = 1e9
module.exports = function vault(base, current) {
  const dir = path.join(base, 'PreparedVideo-v043')
  const project = () => hash(current() || 'no-project')
  const filename = (key) => {
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) throw Error('无效缓存名称')
    return path.join(dir, project() + '-' + key + '.dscache')
  }
  let queue = Promise.resolve()
  function enqueue(action) {
    const next = queue.then(action, action)
    queue = next.catch(() => {})
    return next
  }
  async function entries() {
    await fs.mkdir(dir, { recursive: true })
    const rows = []
    for (const item of await fs.readdir(dir, { withFileTypes: true })) {
      if (!item.isFile() || !valid.test(item.name)) continue
      const file = path.join(dir, item.name),
        st = await fs.lstat(file).catch(() => null)
      if (st?.isFile())
        rows.push({ file, size: st.size, at: st.mtimeMs, current: item.name.startsWith(project() + '-') })
    }
    return rows.sort((a, b) => a.at - b.at)
  }
  const drop = async (r) =>
    fs.unlink(r.file).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  return {
    cacheInfo: (clear = false) =>
      enqueue(async () => {
        const info = { current: 0, other: 0 }
        for (const r of await entries()) {
          if ((clear === 'others' && !r.current) || clear === 'all') await drop(r)
          else info[r.current ? 'current' : 'other'] += r.size
        }
        return info
      }),
    cacheGet: async (key) => {
      const file = filename(key)
      const st = await fs.lstat(file).catch(() => null)
      if (!st?.isFile() || st.size < 65 || st.size > 128 * 1024 * 1024) return null
      const b = await fs.readFile(file).catch(() => null)
      if (!b || hash(b.subarray(64)) !== b.toString('ascii', 0, 64)) return null
      await fs.utimes(file, new Date(), new Date()).catch(() => {})
      return b.subarray(64)
    },
    cachePut: (key, bytes, gb) => {
      const file = filename(key)
      return enqueue(async () => {
        if (
          !(bytes instanceof Uint8Array) ||
          !bytes.length ||
          bytes.length > 120 * 1024 * 1024 ||
          file !== filename(key)
        )
          return false
        const rows = await entries(),
          disk = await fs.statfs(dir)
        let free = disk.bavail * disk.bsize,
          used = rows.reduce((n, r) => n + r.size, 0)
        const limit =
          gb > 0 && Number.isInteger(gb)
            ? Math.min(gb, 65536) * GB
            : Math.min(32 * GB, Math.max(GB, free * 0.12))
        const size = bytes.length + 64
        if (size > limit || free < size + GB) return false
        for (const r of rows) {
          if (used + size <= limit) break
          await drop(r)
          used -= r.size
        }
        const tmp = file + '.' + randomUUID() + '.tmp'
        try {
          await fs.writeFile(tmp, Buffer.concat([Buffer.from(hash(bytes)), bytes]), { flag: 'wx' })
          await fs.rename(tmp, file)
          return true
        } finally {
          await fs.unlink(tmp).catch(() => {})
        }
      })
    },
  }
}
