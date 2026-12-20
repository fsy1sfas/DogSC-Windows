const { _electron } = require('playwright-core')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { execFileSync: exec } = require('node:child_process')
const root = path.resolve(__dirname, '..'),
  dir = path.join(root, 'qa', 'frame-clock-' + Date.now())
fs.mkdirSync(dir, { recursive: true })
let app
async function main() {
  const stage = process.env.PACKAGE_PATH
  assert(stage)
  const source = path.join(dir, 'source.mp4')
  exec('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=640x360:r=30',
    '-frames:v',
    '89',
    '-c:v',
    'libx264',
    '-movflags',
    'frag_keyframe+empty_moov',
    '-bf',
    '0',
    source,
  ])
  app = await _electron.launch({
    executablePath: path.join(stage, 'DogSC-Windows.exe'),
    args: ['--user-data-dir=' + path.join(dir, 'profile')],
  })
  const w = await app.firstWindow()
  w.setDefaultTimeout(8000)
  const $ = (s) => w.locator(s)
  await app.evaluate(
    ({ app, dialog }, [dir, source]) => {
      app.setPath('videos', dir)
      dialog.showOpenDialog = async () => ({ filePaths: [source] })
      dialog.showSaveDialog = async () => ({ filePath: dir + '/out.mp4' })
    },
    [dir, source],
  )
  await $('#wheel').click()
  await $('#arm').click()
  await $('#endTour').click()
  await $('#import').click()
  await $('#view').waitFor()
  await $('#scrub').evaluate((el) => {
    el.value = 1.1
    el.dispatchEvent(new Event('input'))
    el.blur()
  })
  await $('#split').click()
  await w.waitForFunction(() => document.querySelectorAll('.clip.video').length === 2)
  await $('#save').click()
  await w.waitForTimeout(300)
  await $('#export').click()
  await $('#confirm').click()
  await $('#modal').waitFor({ state: 'hidden', timeout: 25000 })
  const result = JSON.parse(
    exec('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path.join(dir, 'out.mp4')]),
  ).streams[0]
  assert.equal(result.avg_frame_rate, '30/1')
  assert.equal(+result.nb_frames, 89)
  console.log(
    'Source 89 frames, split at 1.1s; output',
    result.nb_frames,
    result.avg_frame_rate,
    result.duration,
  )
  await app.close()
}
main().catch(async (e) => {
  console.error(e)
  if (app) await app.evaluate(({ app }) => app.exit(1)).catch(() => {})
  process.exitCode = 1
})
