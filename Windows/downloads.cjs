// Explicitly reviewed, single-file HTTPS imports. No browser sessions, redirects,
// credentials, executable content or private network destinations.
const dns = require('node:dns').promises,
  https = require('node:https'),
  net = require('node:net')
const path = require('node:path'),
  fs = require('node:fs/promises'),
  { randomUUID } = require('node:crypto')
function publicAddress(address) {
  if (!net.isIPv4(address)) return false
  const [a, b, c] = address.split('.').map(Number)
  return !(
    [0, 10, 127].includes(a) ||
    a >= 224 ||
    (a === 100 && b >= 64 && b < 128) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0 || b === 88)) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  )
}
function parse(raw) {
  if (typeof raw !== 'string' || raw.length > 4096) throw Error('链接无效')
  const u = new URL(raw)
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.port ||
    net.isIP(u.hostname) ||
    !u.hostname.includes('.')
  )
    throw Error('仅支持公共 HTTPS 直链')
  return u
}
function format(kind, b) {
  if (b.length < 12) throw Error('素材不完整')
  const ascii = (n, l) => b.toString('ascii', n, n + l)
  if (kind === 'image') {
    if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png'
    if (b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpg'
    if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp'
    if (ascii(0, 4) === 'GIF8') return 'gif'
  } else {
    if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') return 'wav'
    if (ascii(0, 3) === 'ID3' || (b[0] === 255 && (b[1] & 224) === 224)) return 'mp3'
    if (ascii(0, 4) === 'fLaC') return 'flac'
    if (ascii(0, 4) === 'OggS') return 'ogg'
  }
  throw Error('素材格式不支持，请使用直接指向图片或音频的地址')
}
async function download(dir, kind, args) {
  if (!dir || !['image', 'sound'].includes(kind)) throw Error('无效素材请求')
  const url = parse(args.url),
    source = parse(args.sourceURL),
    license = kind === 'sound' ? parse(args.licenseURL) : null
  const answers = await dns.lookup(url.hostname, { family: 4, all: true })
  if (!answers.length || !answers.every((v) => publicAddress(v.address))) throw Error('仅允许公共网络素材')
  const data = await new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        family: 4,
        agent: false,
        lookup: (_host, _opts, cb) => cb(null, answers[0].address, 4),
        headers: { Accept: kind === 'image' ? 'image/*' : 'audio/*' },
        signal: AbortSignal.timeout(25000),
      },
      (r) => {
        if (r.statusCode !== 200) {
          r.destroy()
          return reject(Error('请提供直接素材链接，HTTP ' + r.statusCode))
        }
        const parts = []
        let size = 0
        r.on('data', (b) => {
          size += b.length
          if (size > 32 * 1024 * 1024) {
            r.destroy()
            reject(Error('文件超过 32 MB'))
          } else parts.push(b)
        })
        r.on('end', () => resolve(Buffer.concat(parts)))
        r.on('error', reject)
      },
    )
    req.on('error', reject)
  })
  const name = randomUUID() + '.' + format(kind, data)
  await fs.writeFile(path.join(dir, name), data, { flag: 'wx' })
  const info = (u) => (u ? u.origin + u.pathname : null)
  return { name, label: String(args.name || name).slice(0, 120), source: info(source), license: info(license) }
}
module.exports = { download, parse, format, publicAddress }
