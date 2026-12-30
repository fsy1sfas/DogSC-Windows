'use strict'
const os = require('node:os')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto')
const dir = process.env.PACKAGE_PATH,
  app = path.join(dir, 'resources/app'),
  base = path.join(app, 'Windows')
const digest = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const source = path.join(__dirname, '..')
assert.equal(require(path.join(app, 'package.json')).version, require('../package.json').version)
for (const fixture of ['visual-fixture.exe', 'audio-test.exe', 'clock-test.exe']) {
  assert(!fs.existsSync(path.join(base, 'bin', fixture)), fixture + ' should be test-only')
}
for (const filename of [
  'DogSC-Windows.exe',
  'DogSC-LICENSE.txt',
  'LICENSE',
  'LICENSES.chromium.html',
  'resources/app/LICENSE',
  'resources/app/Resources/Fonts/LICENSE.txt',
  'resources/app/Windows/notices/Swift-LICENSE.txt',
  'resources/app/Windows/node_modules/mediabunny/LICENSE',
  'resources/app/Windows/node_modules/lucide/LICENSE',
]) {
  assert(fs.statSync(path.join(dir, filename)).size > 0, filename)
}
for (const file of [
  'AppIconMaster.png',
  'Support/Soundtrack/FeltKeys.pcm',
  ...fs
    .readdirSync(path.join(source, '../Resources/Support/Soundtrack/Interaction'))
    .map((n) => 'Support/Soundtrack/Interaction/' + n),
]) {
  assert.equal(digest(path.join(app, 'Resources', file)), digest(path.join(source, '../Resources', file)))
}
assert.equal(digest(path.join(dir, 'DogSC-LICENSE.txt')), digest(path.join(source, '../LICENSE')))
assert(fs.readFileSync(path.join(dir, 'DogSC-LICENSE.txt'), 'utf8').includes('神烦老狗'))
assert(fs.readFileSync(path.join(dir, 'Windows-README.md'), 'utf8').includes('非官方'))
for (const f of fs.readdirSync(dir, { recursive: true })) {
  const name = f.replaceAll('\\', '/')
  assert(
    !/(^|\/)(qa|\.git|\.env|cookies\.json|auto-zoom\.json|recording\.json|events\.csv|Windows\.json)(\/|$)|\.dogscwin|\.dogscproject|\.(log|tmp|pfx|pem|p12|wav|mp4|mov|webm|mp3|m4a|sqlite|key|bak)$/i.test(
      name,
    ),
    'unexpected content: ' + name,
  )
  assert(!fs.lstatSync(path.join(dir, f)).isSymbolicLink())
}
for (const f of fs.readdirSync(base, { recursive: true })) {
  const name = f.replaceAll('\\', '/')
  if (!/^(ui\/|bin\/|[^/]+\.cjs$|mcp-tools\.json)/.test(name) || name === 'ui/app.ico') continue
  const filename = path.join(base, f)
  if (!fs.statSync(filename).isFile()) continue
  assert.equal(digest(filename), digest(path.join(source, f)), name)
  const raw = fs.readFileSync(filename)
  for (const privatePath of [source, os.homedir()]) {
    for (const encoding of ['utf8', 'utf16le'])
      assert(!raw.includes(Buffer.from(privatePath, encoding)), name + ' local source path')
  }
  if (!/\.dll$/i.test(name))
    assert(!/ghp_[a-zA-Z0-9]{20,}|SESSDATA=|BEGIN (RSA )?PRIVATE KEY/.test(raw.toString('utf8')))
}
console.log(
  'CHECK PUB-01 核对原作者许可、字体、运行库与第三方声明，程序和源码逐文件摘要一致，未包含录音、工程、凭证、日志或测试目录',
)
