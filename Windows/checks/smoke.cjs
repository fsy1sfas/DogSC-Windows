'use strict'
const assert = require('node:assert/strict'),
  { spawnSync } = require('node:child_process'),
  path = require('node:path'),
  fs = require('node:fs')
const exe = path.join(process.env.PACKAGE_PATH, 'DogSC-Windows.exe')
const r = spawnSync(exe, ['--self-check', '--mute-audio', '--disable-breakpad'], {
  windowsHide: true,
  timeout: 140000,
  encoding: 'utf8',
})
if (r.status !== 0) throw Error('Self check ' + r.status + ' ' + r.stderr.slice(-1100))
const res = JSON.parse(r.stdout.split(/\r?\n/).find((line) => line.startsWith('{"valid":')))
assert.equal(res.clips, 2)
assert.equal(res.markers, 1)
const ff = (exe, args) => {
  const r = spawnSync(exe, args, { windowsHide: true, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout
}
const tracks = JSON.parse(ff('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', res.output])).streams
const v = tracks.find((t) => t.codec_type === 'video'),
  a = tracks.find((t) => t.codec_type === 'audio')
assert.equal(v.avg_frame_rate, '30/1')
assert.equal(v.codec_name, 'h264')
assert.equal(v.width, 1920)
assert.equal(v.height, 1080)
assert.equal(+v.nb_frames, 89)
assert.equal(a.codec_name, 'aac')
assert(Math.abs(a.duration - v.duration) < 1 / 30)
ff('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', res.output, '-f', 'null', '-'])
const hashes = ff('ffmpeg', [
  '-nostdin',
  '-v',
  'error',
  '-i',
  res.output,
  '-an',
  '-vf',
  'scale=128:72',
  '-f',
  'framemd5',
  '-',
])
  .split(/\r?\n/)
  .filter((x) => x.startsWith('0,'))
  .map((x) => x.split(',').pop())
assert(new Set(hashes).size > 65)
console.log('CHECK FILE-12 隐藏窗口打开独立包，合成工程分割、点标记、范围和字幕，重开仍为两段并保留标记')
console.log(
  'CHECK OUT-01 独立包 H.264 1920×1080，89 帧与 AAC 轨完整解码，轨道长度差 ' +
    Math.round(Math.abs(a.duration - v.duration) * 1000) +
    ' ms',
)
console.log('Self-check data: ' + path.dirname(res.output))
