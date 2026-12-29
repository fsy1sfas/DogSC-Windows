'use strict'
const fs = require('node:fs/promises')

// A bounded header walk skips over mdat by size. Do not read a 1 GB video
// into memory to find out if a driver ignored the keyframe request.
async function fragments(file, limit = 4) {
  const handle = await fs.open(file, 'r')
  try {
    const { size } = await handle.stat(),
      head = Buffer.alloc(16)
    let offset = 0,
      count = 0
    for (let i = 0; i < 128 && offset + 8 <= size && count < limit; i++) {
      const { bytesRead } = await handle.read(head, 0, 16, offset)
      if (bytesRead < 8) break
      const type = head.toString('ascii', 4, 8)
      let bytes = head.readUInt32BE(0),
        min = 8
      if (bytes === 1) {
        if (bytesRead < 16) break
        min = 16
        bytes = Number(head.readBigUInt64BE(8))
      }
      if (bytes === 0) bytes = size - offset
      if (!Number.isSafeInteger(bytes) || bytes < min || bytes > size - offset) break
      if (type === 'moof') count++
      offset += bytes
    }
    return { size, count }
  } finally {
    await handle.close()
  }
}
async function checkAVC(filename, seconds, goal) {
  if (!Number.isFinite(seconds) || seconds < 4) return null
  const { size, count } = await fragments(filename)
  const bits = (size * 8) / seconds
  // Allow initial bursts and VBR variation. A sustained 220 Mbps is twice
  // the maximum configured rate for any H.264 recording preset.
  const excessive = bits > Math.max(goal * 1.7, 24000000)
  if (count >= 2 && !excessive) return null
  return { sparse: count < 2, excessive, mbps: Math.round(bits / 1e5) / 10 }
}
module.exports = { checkAVC, fragments }
