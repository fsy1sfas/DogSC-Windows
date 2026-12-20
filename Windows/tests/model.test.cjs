const { test, before } = require('node:test'),
  assert = require('node:assert/strict'),
  { spawnSync } = require('node:child_process')
let m
before(async () => {
  m = await import('../ui/model.mjs')
})
function fixture() {
  const p = m.project(),
    a = {
      name: 'test.mp4',
      duration: 10,
      events: [
        [0, 0.3, 0.2, 0],
        [1, 0.38, 0.24, 1],
        [4, 0.56, 0.34, 1],
        [9, 0.42, 0.62, 2],
      ],
      w: 1920,
      h: 1080,
    }
  p.assets.push(a)
  p.clips.push(m.newClip(a))
  p.markers = [1, 5, 9]
  p.captions = [{ id: 'hello', text: '你好', start: 2, end: 8 }]
  return p
}
test('ripple delete maps marker, subtitle and source clocks', () => {
  const p = fixture()
  const c = m.split(p, 2)
  m.split(p, 6)
  m.remove(p, c.id)
  assert.deepEqual(p.markers, [1, 5])
  assert.equal(m.duration(p), 6)
  assert.equal(m.position(p, 2).source, 6)
  assert.equal(p.captions[0].end, 4)
  assert.deepEqual(
    m
      .projectedEvents(p)
      .filter((e) => e[3])
      .map((e) => e[0]),
    [1, 5],
  )
})
test('freeze and speed preserve source frames', () => {
  const p = fixture()
  const hold = m.freeze(p, 3, 2)
  assert.equal(m.duration(p), 12)
  assert.equal(m.position(p, 4.8).source, 3)
  assert.equal(m.position(p, 5.5).source, 3.5)
  m.remove(p, hold.id)
  assert.equal(m.duration(p), 10)
  m.speed(p, p.clips[1].id, 2)
  assert.equal(m.duration(p), 6.5)
  assert.equal(m.position(p, 4).source, 5)
})
test('SRT handles UTF-8 BOM, CRLF and bilingual text', () => {
  const cues = m.parseSrt(
    '\ufeff1\r\n00:00:00,200 --> 00:00:03,100\r\n录屏\r\nRecord\r\n\r\n2\r\n00:00:04,000 --> 00:00:12,000\r\n结束',
    10,
  )
  assert.equal(cues.length, 2)
  assert.equal(cues[1].end, 10)
  assert.equal(m.srt(m.parseSrt(m.srt(cues), 10)), m.srt(cues))
})
test('aspect ratios remain even', () => {
  const p = fixture()
  assert.deepEqual(m.dimensions(p, '1080p'), [1920, 1080])
  p.settings.aspect = '9:16'
  assert.deepEqual(m.dimensions(p, '4K'), [2160, 3840])
})
test('real Swift planner retains final click and exact frame schedule', () => {
  const r = spawnSync('bin/DogPlanner.exe', [], { input: JSON.stringify(m.planInput(fixture())) })
  assert.equal(r.status, 0, r.stderr?.toString())
  const i = r.stdout.indexOf(10),
    meta = JSON.parse(r.stdout.subarray(0, i))
  assert.equal(meta.count, 600)
  assert.equal(meta.schema, 28)
  assert.equal(meta.zones.length, 3)
  assert.equal(r.stdout.length - i - 1, 600 * 32)
  const sample = (j) => r.stdout.readFloatLE(i + 1 + j * 32)
  assert.equal(sample(0), 1)
  assert(Math.max(...Array.from({ length: 60 }, (_, i) => sample(540 + i))) > 1.59)
  assert(sample(599) < 1.01)
})
