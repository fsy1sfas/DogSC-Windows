const test = require('node:test'),
  assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
test('VIS-14 与上游 Swift 对照 108 种样机场景、横竖尺寸和圆角', async () => {
  const { frames, frameLayout, selectFrame } = await import('../ui/chrome.mjs')
  const list = [],
    observed = []
  for (const [label, [style]] of Object.entries(frames)) {
    if (style === 'none') continue
    for (const [width, height] of [
      [1920, 1080],
      [1080, 1920],
      [1280, 1280],
    ]) {
      for (const aspect of [16 / 9, 9 / 19.5]) {
        for (const frameScale of [0.6, 1, 1.6]) {
          const s = { padding: 10 }
          selectFrame(s, label)
          s.frameScale = frameScale
          const q = frameLayout(s, width, height, aspect)
          list.push({
            style,
            width,
            height,
            aspect,
            padding: s.padding,
            frameScale,
            toolbarScale: s.toolbarScale,
          })
          observed.push([q.sx, q.sy, q.sw, q.sh, ...q.outer, q.outerRadius, q.contentRadius, q.toolbarHeight])
        }
      }
    }
  }
  const refs = JSON.parse(
    execFileSync('bin/DogPlanner.exe', ['--chrome'], { input: JSON.stringify(list), windowsHide: true }),
  )
  assert.equal(refs.length, 108)
  refs.forEach((row, i) => {
    assert.equal(row.length, 11)
    row.forEach((n, j) =>
      assert(
        Math.abs(n - observed[i][j]) < 0.00001,
        JSON.stringify({ spec: list[i], actual: observed[i], swift: row, field: j }),
      ),
    )
  })
})
