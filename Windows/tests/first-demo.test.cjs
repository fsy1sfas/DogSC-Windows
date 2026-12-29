// Read-only release provenance. Local video and account data never go into
// source control. The public fields were checked with the creator CLI.
const test = require('node:test'),
  assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path')
test('PUB-03 早期视频为非官方 Windows 测试，核对稿件、首版时长、署名与下载入口', () => {
  const demo = require('../checks/evidence/first-demo.json')
  const receipt = require('../checks/evidence/release-beta2.json')
  const readme = fs.readFileSync(path.resolve(__dirname, '../../README.md'), 'utf8')
  const license = fs.readFileSync(path.resolve(__dirname, '../../LICENSE'), 'utf8')
  assert.equal(demo.video, receipt.example_video)
  assert.match(demo.sha256, /^[0-9a-f]{64}$/)
  assert.equal(demo.recorded_version, receipt.example_version)
  assert.equal(demo.duration, 110)
  assert.equal((Date.parse(demo.first_release_time) - Date.parse(demo.source_baseline)) / 1000, 7978)
  assert.equal(demo.elapsed_seconds, receipt.elapsed_to_first_release_seconds)
  for (const t of ['神烦老狗', '非官方', 'Windows', 'DogSC']) assert(demo.title.includes(t))
  assert(license.includes('神烦老狗'))
  for (const t of [
    'https://github.com/fsy1sfas/DogSC-Windows/releases',
    receipt.upstream,
    receipt.example_video,
    '早期版本实测',
  ])
    assert(readme.includes(t), t)
})
