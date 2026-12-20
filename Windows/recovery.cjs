'use strict'
// Restore only complete MP4 atoms to a new project. Never truncate a source
// recording or change its manifest. WAV checkpoints use the same source clock.
const fs = require('node:fs'),
  io = fs.promises,
  path = require('node:path')
const { mediaPath } = require('./storage.cjs')
async function safe(dir, name) {
  const p = path.join(dir, name),
    s = await io.lstat(p)
  if (s.isSymbolicLink() || !s.isFile()) throw Error('不是工程普通文件')
  return p
}
async function limit(filename) {
  const f = await io.open(filename, 'r')
  try {
    const n = (await f.stat()).size,
      b = Buffer.alloc(16)
    let pos = 0,
      good = 0,
      moov = false,
      frag = false
    while (pos + 8 <= n) {
      const { bytesRead } = await f.read(b, 0, 16, pos)
      if (bytesRead < 8) break
      const tag = b.toString('ascii', 4, 8)
      let size = b.readUInt32BE()
      if (size === 1) {
        if (bytesRead < 16) break
        size = Number(b.readBigUInt64BE(8))
        if (size < 16) break
      }
      if (size < 8 || pos + size > n || !Number.isSafeInteger(size)) break
      pos += size
      if (tag === 'moov') moov = true
      if (tag === 'moof') frag = true
      if (tag === 'mdat') good = pos
    }
    return moov && good ? (frag ? good : pos) : 0
  } finally {
    await f.close()
  }
}
async function pending(root) {
  const rows = []
  await io.mkdir(root, { recursive: true })
  for (const name of (await io.readdir(root))
    .filter((s) => s.endsWith('.dogscwin'))
    .sort()
    .reverse()) {
    const p = path.join(root, name)
    try {
      if (
        !(await io.lstat(p)).isDirectory() ||
        fs.existsSync(path.join(p, 'Windows.json')) ||
        fs.existsSync(path.join(p, 'recovered.json'))
      )
        continue
      const j = JSON.parse(await io.readFile(await safe(p, 'recording.json'), 'utf8'))
      if (j.v !== 1 || ![30, 60].includes(j.fps)) continue
      if (Number.isInteger(j.pid) && j.pid > 0) {
        try {
          process.kill(j.pid, 0)
          continue
        } catch (e) {
          if (e.code !== 'ESRCH') continue
        }
      }
      const bytes = await limit(mediaPath(p, 'screen.mp4').filename)
      if (bytes) rows.push({ name, bytes })
    } catch {}
  }
  return rows
}
async function recover(dir, dest) {
  const j = JSON.parse(await io.readFile(await safe(dir, 'recording.json'), 'utf8'))
  const video = mediaPath(dir, 'screen.mp4').filename
  const bytes = await limit(video)
  if (!bytes) throw Error('没有完整视频片段，原文件已保留')
  const file = path.join(dest, 'screen.mp4')
  await io.copyFile(video, file, fs.constants.COPYFILE_EXCL)
  await io.truncate(file, bytes)
  let events = []
  try {
    events = (await io.readFile(await safe(dir, 'events.csv'), 'utf8'))
      .split(/\r?\n/)
      .map((s) => s.split(',').map(Number))
      .filter((v) => v.length === 4 && v.every(Number.isFinite))
  } catch {}
  const media = ['screen.mp4']
  for (const name of ['system.wav', 'mic.wav']) {
    if (!fs.existsSync(path.join(dir, name))) continue
    const src = mediaPath(dir, name),
      out = path.join(dest, name)
    if (src.stat.size < 48) continue
    await io.copyFile(src.filename, out, fs.constants.COPYFILE_EXCL)
    const f = await io.open(out, 'r+')
    try {
      const h = Buffer.alloc(44)
      await f.read(h, 0, 44, 0)
      if (h.toString('ascii', 0, 4) !== 'RIFF' || h.toString('ascii', 36, 40) !== 'data') continue
      const size = Math.min(4294967256, Math.floor((src.stat.size - 44) / 4) * 4)
      h.writeUInt32LE(size + 36, 4)
      h.writeUInt32LE(size, 40)
      await f.write(h, 0, 44, 0)
      media.push(name)
    } finally {
      await f.close()
    }
  }
  return { events, media, fps: j.fps, recovered: true }
}
module.exports = { pending, recover, limit }
