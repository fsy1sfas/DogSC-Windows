import fs from 'node:fs'
import path from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import { NtExecutable, NtExecutableResource, Resource, Data } from 'resedit'
const dir = process.argv[2]
const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version
const file = path.join(dir, 'DogSC-Windows.exe')
const exe = NtExecutable.from(fs.readFileSync(file))
const res = NtExecutableResource.from(exe)
const iconPng = fs.readFileSync('../Resources/AppIconMaster.png').toString('base64')
const svg =
  '<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image width="1024" height="1024" xlink:href="data:image/png;base64,' +
  iconPng +
  '"/></svg>'
const sizes = [16, 24, 32, 48, 64, 128, 256]
const header = Buffer.alloc(6 + 16 * sizes.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let total = header.length
const images = sizes.map((size, i) => {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()
  const p = 6 + i * 16
  header[p] = size % 256
  header[p + 1] = size % 256
  header.writeUInt16LE(1, p + 4)
  header.writeUInt16LE(32, p + 6)
  header.writeUInt32LE(png.length, p + 8)
  header.writeUInt32LE(total, p + 12)
  total += png.length
  return png
})
const ico = Buffer.concat([header, ...images])
const icons = Data.IconFile.from(ico)
for (const group of Resource.IconGroupEntry.fromEntries(res.entries)) {
  Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    group.id,
    group.lang,
    icons.icons.map((i) => i.data),
  )
}
for (const vi of Resource.VersionInfo.fromEntries(res.entries)) {
  for (const pair of vi.getAllLanguagesForStringValues()) {
    const parts = version.split('-')[0].split('.').map(Number)
    vi.setFileVersion(...parts, 0, pair.lang)
    vi.setProductVersion(...parts, 0, pair.lang)
    vi.setStringValues(pair, {
      FileDescription: 'DogSC Windows (unofficial)',
      ProductName: 'DogSC Windows',
      OriginalFilename: 'DogSC-Windows.exe',
      InternalName: 'DogSC-Windows',
      ProductVersion: version,
      CompanyName: 'fsy1sfas',
      LegalCopyright: 'DogSC © 2026 神烦老狗 · Windows port by fsy1sfas · MIT',
    })
  }
  vi.outputToResourceEntries(res.entries)
}
res.outputResource(exe)
fs.writeFileSync(file, Buffer.from(exe.generate()))
fs.writeFileSync(path.join(dir, 'resources/app/Windows/ui/app.ico'), ico)
