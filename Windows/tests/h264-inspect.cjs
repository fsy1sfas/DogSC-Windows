'use strict'
const fs = require('node:fs'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict')
// Read only container headers and the slice header byte of each length-prefixed
// NAL unit. A key flag alone doesn't prove that a decoder refresh was written.
function inspect(file) {
  const raw = cp.execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height,duration,codec_name,profile,nal_length_size,r_frame_rate:packet=pts_time,pos,size,flags',
      '-of',
      'json',
      file,
    ],
    { maxBuffer: 64 * 1024 * 1024, windowsHide: true },
  )
  const {
    streams: [v],
    packets,
  } = JSON.parse(raw)
  assert.equal(v.codec_name, 'h264')
  const fd = fs.openSync(file, 'r'),
    size = fs.fstatSync(fd).size,
    h = Buffer.alloc(16)
  const read = (at, n) => {
    assert.equal(fs.readSync(fd, h, 0, n, at), n)
    return h
  }
  try {
    let moof = 0,
      mdat = 0,
      filler = 0,
      refresh = [],
      flags = [],
      payload = 0
    const bytes = +v.nal_length_size
    assert(bytes >= 1 && bytes <= 4)
    for (let pos = 0; pos + 8 <= size;) {
      read(pos, 8)
      let length = h.readUInt32BE(0)
      const kind = h.toString('ascii', 4, 8)
      if (length === 0) length = size - pos
      else if (length === 1) length = Number(read(pos + 8, 8).readBigUInt64BE())
      assert(length >= 8 && pos + length <= size)
      if (kind === 'moof') moof++
      if (kind === 'mdat') mdat++
      pos += length
    }
    for (const [i, p] of packets.entries()) {
      let at = Number(p.pos),
        end = at + Number(p.size),
        found = false
      assert(at >= 0 && end <= size)
      payload += Number(p.size)
      if (p.flags.includes('K')) flags.push(i)
      while (at < end) {
        read(at, bytes + 1)
        const length = h.readUIntBE(0, bytes),
          type = h[bytes] & 31
        assert(length > 0 && at + bytes + length <= end, 'invalid NAL boundary')
        if (type === 5) found = true
        if (type === 12) filler += length + bytes
        at += length + bytes
      }
      if (found) refresh.push(i)
    }
    const duration = +v.duration
    const idrTimes = refresh.map((i) => Number(packets[i].pts_time))
    const maxGap = Math.max(...idrTimes.map((t, i) => (idrTimes[i + 1] ?? duration) - t))
    return {
      width: v.width,
      height: v.height,
      fps: v.r_frame_rate,
      profile: v.profile,
      frames: packets.length,
      duration,
      bytes: size,
      mbps: +((size * 8) / duration / 1e6).toFixed(3),
      fillerBytes: filler,
      fillerPercent: +((filler / payload) * 100).toFixed(4),
      idr: refresh,
      keys: flags,
      maxGap: +maxGap.toFixed(4),
      moof,
      mdat,
    }
  } finally {
    fs.closeSync(fd)
  }
}
module.exports = { inspect }
if (require.main === module)
  for (const file of process.argv.slice(2)) console.log(JSON.stringify(inspect(file)))
