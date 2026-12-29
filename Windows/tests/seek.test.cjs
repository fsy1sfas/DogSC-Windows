const { test } = require('node:test'),
  assert = require('node:assert/strict')
const path = require('node:path'),
  fs = require('node:fs/promises'),
  os = require('node:os')
class Slow extends EventTarget {
  time = 0
  writes = []
  readyState = 4
  seeking = false
  get currentTime() {
    return this.time
  }
  set currentTime(v) {
    this.time = v
    this.writes.push(v)
    this.seeking = true
    this.readyState = 1
  }
  finish() {
    this.seeking = false
    this.readyState = 4
    this.dispatchEvent(new Event('seeked'))
  }
}
test('issue 1: coalesce 600 pending seeks and wait for final requested frame', async () => {
  const { seekMedia, ensureFrame, waitingForFrame } = await import('../ui/seeking.mjs')
  const v = new Slow()
  seekMedia(v, 1, false, true)
  for (let i = 0; i < 600; i++) seekMedia(v, i / 30, false, true)
  assert.deepEqual(v.writes, [1])
  let done = false
  const result = ensureFrame(v, 200).then(() => (done = true))
  v.finish()
  await Promise.resolve()
  assert.equal(done, false)
  assert(waitingForFrame(v))
  assert.deepEqual(v.writes, [1, 599 / 30])
  v.finish()
  await result
  assert.equal(done, true)
  assert(!waitingForFrame(v))
  seekMedia(v, 599 / 30, false, true)
  assert.equal(v.writes.length, 2)
})
test('issue 1: stalled playback never seeks on each animation frame or discards an explicit scrub', async () => {
  const { seekMedia, cancelSeek } = await import('../ui/seeking.mjs')
  const v = new Slow()
  seekMedia(v, 2, true)
  for (let i = 0; i < 240; i++) seekMedia(v, 3 + i / 60, true)
  assert.deepEqual(v.writes, [2])
  v.finish()
  for (let i = 0; i < 20; i++) seekMedia(v, 10 + i / 60, true)
  assert.deepEqual(v.writes, [2])
  seekMedia(v, 15, true, true)
  seekMedia(v, 7, true, true)
  seekMedia(v, 7.02, true)
  v.finish()
  assert.equal(v.writes.at(-1), 7)
  seekMedia(v, 22, false, true)
  cancelSeek(v)
  v.finish()
  assert(!v.writes.includes(22))
})
test('issue 1: snapshots never share a held or disposed frame', async () => {
  const { ensureFrame, seekMedia } = await import('../ui/seeking.mjs')
  const v = new Slow()
  seekMedia(v, 1, false, true)
  await assert.rejects(ensureFrame(v, 10), /未共享/)
  const p = ensureFrame(v)
  v.dispatchEvent(new Event('emptied'))
  await assert.rejects(p, /未共享/)
})
test('issue 1: recording health skips large mdat and detects one fragment or excessive bitrate', async () => {
  const { checkAVC, fragments } = require('../recording-health.cjs')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dogsc-metadata-')),
    file = path.join(dir, 'probe.mp4')
  const header = (kind, bytes) => {
    const h = Buffer.alloc(8)
    h.writeUInt32BE(bytes)
    h.write(kind, 4)
    return h
  }
  try {
    const box = Buffer.concat([header('moof', 8), header('mdat', 24), Buffer.from('moofmoofmoofmoof')])
    await fs.writeFile(file, box)
    assert.equal((await fragments(file)).count, 1)
    assert.equal((await checkAVC(file, 38, 110000000)).sparse, true)
    await fs.appendFile(file, box)
    assert.equal(await checkAVC(file, 8, 110000000), null)
    await fs.truncate(file, 12000000)
    assert.equal(await checkAVC(file, 4, 2000000), null)
    await fs.truncate(file, 13000000)
    assert.equal((await checkAVC(file, 4, 2000000)).excessive, true)
    await fs.writeFile(file, header('moof', 1))
    assert.equal((await fragments(file)).count, 0)
  } finally {
    await fs.unlink(file)
    await fs.rmdir(dir)
  }
})
