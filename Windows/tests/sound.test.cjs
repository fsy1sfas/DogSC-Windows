const { test, before } = require('node:test'),
  assert = require('node:assert/strict')
let sound, model
before(async () => {
  sound = await import('../ui/audio.mjs')
  model = await import('../ui/model.mjs')
})
test('AV-13 detach a timed voice, move it, relink and restore its old state', () => {
  const o = {
    id: model.uid(),
    type: '画中画',
    volume: 0.72,
    rate: 2,
    start: 1.2,
    end: 4.5,
    asset: 'pip',
    offset: 4,
    fade: true,
  }
  const p = { overlays: [o] },
    initial = structuredClone(p)
  sound.detach(p, o)
  assert.equal(p.overlays.length, 2)
  assert.equal(o.volume, 0)
  const track = p.overlays[1]
  assert.equal(track.parent, o.id)
  assert.equal(track.offset, 4)
  track.start += 1
  track.end += 1
  const saved = structuredClone(p)
  sound.relink(p, o)
  assert.deepEqual(p, initial)
  assert.equal(saved.overlays[1].start, 2.2)
  assert.equal(saved.overlays[1].rate, 2)
})
test('two calibration anchors stay on source time after a ripple', () => {
  const a = { name: 'a.mp4', duration: 10 },
    p = model.project()
  p.assets = [a]
  p.clips = [model.newClip(a)]
  sound.anchor(a, 2, 0.1)
  sound.anchor(a, 8, 0.4)
  assert.equal(sound.cameraTime(a, 4), 4.2)
  model.trim(p, p.clips[0].id, 'in', 1)
  assert.equal(sound.cameraTime(a, model.position(p, 3).source), 4.2)
  assert.equal(sound.cameraTime(a, 7), 7.35)
})
test('normalization limits gain, keeps silence silent, ducking falls and recovers', () => {
  const levels = [0, 0.05, 0.25, 0].map((rms) => ({ squares: rms * rms * 100, count: 100, peak: rms * 1.5 }))
  const rec = { envelope: sound.envelope(levels) }
  assert.equal(sound.gainAt(rec, 0), 1)
  assert(Math.abs(sound.gainAt(rec, 0.75) * 0.05 - sound.gainAt(rec, 1.25) * 0.25) < 1e-6)
  assert.equal(sound.duckAt(rec, 0.6), 0.32)
  assert.equal(sound.duckAt(rec, 1.95), 1)
})
