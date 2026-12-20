const box = document.querySelector('#box'),
  help = document.querySelector('aside')
let a = null,
  result
onpointerdown = (e) => {
  if (e.button !== 0) return
  a = [e.clientX, e.clientY]
  document.body.setPointerCapture(e.pointerId)
}
onpointermove = (e) => {
  if (!a) return
  const b = [Math.max(0, Math.min(innerWidth, e.clientX)), Math.max(0, Math.min(innerHeight, e.clientY))]
  const r = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]
  for (const [i, key] of ['left', 'top', 'width', 'height'].entries()) box.style[key] = r[i] + 'px'
  result = r.map((v) => Math.floor(v * devicePixelRatio))
  result[2] &= ~1
  result[3] &= ~1
  help.textContent = result[2] + ' × ' + result[3] + '　·　松开鼠标确认'
}
onpointerup = (e) => {
  if (!a) return
  onpointermove(e)
  a = null
  if (result[2] >= 64 && result[3] >= 64) host.area(result)
  else help.textContent = '选区最小为 64 × 64 像素，请重新拖动'
}
onkeydown = (e) => {
  if (e.key === 'Escape') host.area(null)
}
