// Abrupt process loss, using the same WGC/D3D11/H.264 path as DogCapture.
// Only the private fixture we started can be terminated by this test.
'use strict'
const fs = require('node:fs'),
  path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const { workspace } = require('./silent-capture.cjs')
const { inspect } = require('./h264-inspect.cjs')
const recovery = require('../recovery.cjs')
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
async function run() {
  const dir = workspace(),
    source = path.join(dir, 'source.dogscwin'),
    destination = path.join(dir, 'restored.dogscwin')
  fs.mkdirSync(source)
  const file = path.join(source, 'screen.mp4')
  const exe = path.resolve(__dirname, '../build/visual-fixture.exe')
  const child = spawn(
    exe,
    ['0', '0', '0', '0', '0', '0', '0', '30', '0', '0', '0', 'issue1-4k', '', '0', '1', '0'],
    { cwd: source, stdio: 'pipe', windowsHide: true },
  )
  let log = ''
  child.stdout.on('data', (b) => (log += b.toString()))
  child.stderr.on('data', (b) => (log += b.toString()))
  const finished = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', resolve)
  })
  try {
    for (let i = 0; i < 240 && !log.includes('ready ') && child.exitCode === null; i++) await delay(50)
    assert(log.includes('ready '), log)
    fs.writeFileSync(path.join(source, 'recording.json'), JSON.stringify({ v: 1, pid: child.pid, fps: 30 }))
    await delay(400)
    child.stdin.write('m')
    await delay(7000)
    assert.equal(child.exitCode, null, log)
    assert(!log.includes('done '))
    assert(child.kill())
    await finished
    const n = fs.statSync(file).size
    assert(n > 0, 'no fragment written before stop')
    assert.deepEqual(
      (await recovery.pending(dir)).map((item) => item.name),
      ['source.dogscwin'],
    )
    fs.mkdirSync(destination)
    const recovered = await recovery.recover(source, destination)
    assert(recovered.events.some((e) => e[3] === 4))
    assert.equal(fs.statSync(file).size, n)
    const final = path.join(destination, 'screen.mp4')
    const info = inspect(final)
    assert(info.moof >= 2)
    assert(info.idr.length >= 2)
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', final, '-f', 'null', '-'], {
      windowsHide: true,
      timeout: 60000,
    })
    console.log('recovery verified', JSON.stringify(info))
    fs.writeFileSync(
      path.join(__dirname, '../qa/issue1-interrupted.json'),
      JSON.stringify(info, null, 2) + '\n',
    )
  } finally {
    if (child.exitCode == null && !child.killed) child.kill()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
