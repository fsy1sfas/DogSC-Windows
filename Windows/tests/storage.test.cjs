const { test } = require('node:test'),
  assert = require('node:assert/strict')
const fs = require('fs/promises'),
  path = require('path'),
  os = require('os')
const {
  mediaPath,
  readProject,
  saves,
  startOutput,
  finish,
  checkOutput,
  manifest,
  previous,
} = require('../storage.cjs')
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'DogSC-工程 甲-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const src = path.join(dir, 'source.mp4')
  await fs.writeFile(src, 'source-bytes')
  const state = (title) => ({
    title,
    settings: {},
    assets: [{ name: 'source.mp4' }],
    clips: [{ asset: 'source.mp4', start: 0, length: 5, rate: 1 }],
  })
  const save = saves()
  await save(dir, state('base'))
  return { dir, src, state, save, target: path.join(dir, 'final.mp4') }
}
const fail = async () => {
  throw Object.assign(Error('test disk full'), { code: 'ENOSPC' })
}
test('FILE-01 slow earlier write must not overwrite latest save', async (t) => {
  const { dir, state } = await fixture(t)
  const save = saves(async (a, b) => {
    if ((await fs.readFile(a, 'utf8')).includes('first')) await new Promise((r) => setTimeout(r, 120))
    return fs.rename(a, b)
  })
  await Promise.all([save(dir, state('first')), save(dir, state('second'))])
  assert.equal((await readProject(dir)).state.title, 'second')
  assert.equal(JSON.parse(await fs.readFile(previous(dir))).state.title, 'first')
})
test('FILE-02 interrupted save preserves last valid bytes', async (t) => {
  const { dir, state } = await fixture(t)
  const before = await fs.readFile(manifest(dir))
  await assert.rejects(saves(fail)(dir, state('failed')), { code: 'ENOSPC' })
  assert.deepEqual(await fs.readFile(manifest(dir)), before)
  assert(!(await fs.readdir(dir)).find((x) => x.endsWith('.tmp')))
})
test('FILE-03 refuse project, original and hard-link aliases', async (t) => {
  const { dir, src } = await fixture(t)
  const dst = manifest(dir),
    alias = path.join(dir, 'alias.mp4')
  await fs.link(src, alias)
  const before = await fs.readFile(dst)
  for (const name of [src, alias, dst]) await assert.rejects(startOutput(name, 'mp4', [dst, src]))
  assert.deepEqual(await fs.readFile(dst), before)
  assert.equal(await fs.readFile(src, 'utf8'), 'source-bytes')
})
test('FILE-04 cancelled output leaves the previous destination untouched', async (t) => {
  const { target, src } = await fixture(t)
  await fs.writeFile(target, 'valid')
  const out = await startOutput(target, 'mp4', [src])
  await out.handle.writeFile('incomplete')
  await finish(out, false)
  assert.equal(await fs.readFile(target, 'utf8'), 'valid')
  await assert.rejects(fs.stat(out.tmp), { code: 'ENOENT' })
})
test('FILE-05 reject missing or external media, then reopen known-good state', async (t) => {
  const { dir, src } = await fixture(t)
  for (const name of ['missing.mp4', '../source.mp4', src, 'a/b.mp4', 'C:\\test.mp4', 'a:secret.mp4'])
    assert.throws(() => mediaPath(dir, name))
  const alt = path.join(dir, 'bad.mp4')
  // A directory junction can be created without Developer Mode.
  await fs.symlink(os.tmpdir(), alt, 'junction')
  assert.throws(() => mediaPath(dir, 'bad.mp4'))
  await fs.unlink(alt).catch(async () => fs.rmdir(alt))
  assert.equal((await readProject(dir)).state.title, 'base')
})
test('FILE-11 locate a moved project asset, verify its copy and preserve the edit', async (t) => {
  const { dir, src } = await fixture(t)
  const target = path.join(dir, 'moved.mp4')
  await fs.rename(src, target)
  await assert.rejects(readProject(dir))
  const fixed = await readProject(dir, async (asset) => (asset.name === 'source.mp4' ? target : null))
  assert.equal(fixed.state.clips[0].asset, 'source.mp4')
  assert.equal(await fs.readFile(src, 'utf8'), 'source-bytes')
  await saves()(dir, fixed.state)
  assert.deepEqual((await readProject(dir)).state, fixed.state)
})
test('FILE-07 damage recovery preserves corrupted bytes and reads previous version', async (t) => {
  const { dir, state, save } = await fixture(t)
  await save(dir, state('next'))
  await fs.writeFile(manifest(dir), 'corrupt')
  const restored = await readProject(dir)
  assert(restored.damaged)
  assert.equal(restored.state.title, 'base')
  await save(dir, restored.state)
  const backup = (await fs.readdir(dir)).find((n) => n.startsWith('Windows.damaged-'))
  assert.equal(await fs.readFile(path.join(dir, backup), 'utf8'), 'corrupt')
  assert(!(await readProject(dir)).damaged)
})
test('FILE-08 do not recover or overwrite a future format', async (t) => {
  const { dir, state, save } = await fixture(t)
  await save(dir, state('updated'))
  const original = JSON.stringify({ format: 2, state: state('future') })
  await fs.writeFile(manifest(dir), original)
  await assert.rejects(readProject(dir), { code: 'VERSION' })
  await assert.rejects(save(dir, state('old')), { code: 'VERSION' })
  assert.equal(await fs.readFile(manifest(dir), 'utf8'), original)
  const other = await fixture(t)
  assert.equal((await readProject(other.dir)).state.title, 'base')
})
test('OUT-09 simulated ENOSPC on promotion discards staging and permits retry', async (t) => {
  const { target, src } = await fixture(t)
  await fs.writeFile(target, 'old')
  const out = await startOutput(target, 'mp4', [src])
  await out.handle.writeFile('partial')
  await assert.rejects(finish(out, true, fail), { code: 'ENOSPC' })
  assert.equal(await fs.readFile(target, 'utf8'), 'old')
  await assert.rejects(fs.stat(out.tmp), { code: 'ENOENT' })
  const retry = await startOutput(target, 'mp4', [src])
  await retry.handle.writeFile('new')
  await finish(retry, true)
  assert.equal(await fs.readFile(target, 'utf8'), 'new')
})
