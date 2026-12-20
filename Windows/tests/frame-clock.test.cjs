const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
test('microsecond-rounded source durations produce one sample per actual frame', async () => {
  const { project, planInput, newClip, canonicalTime } = await import('../ui/model.mjs')
  for (const fps of [30, 60]) {
    for (let frames = 1; frames <= 2400; frames++) {
      const seconds = Number((frames / fps).toFixed(6))
      assert.equal(canonicalTime(seconds, fps), frames / fps)
    }
    for (const frames of [88, 89, 90, 91]) {
      const p = project()
      p.assets.push({ name: 'test.mp4', duration: Number((frames / fps).toFixed(6)) })
      p.clips.push(newClip(p.assets[0]))
      const r = spawnSync('bin/DogPlanner.exe', { input: JSON.stringify(planInput(p, fps)) })
      assert.equal(r.status, 0)
      assert.equal(JSON.parse(r.stdout.subarray(0, r.stdout.indexOf(10))).count, frames)
    }
  }
  assert.equal(canonicalTime(1.00002, 30), 1.00002)
})
