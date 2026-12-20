const t = document.querySelector('textarea'),
  go = document.querySelector('#go')
t.value = localStorage.note || ''
t.oninput = () => (localStorage.note = t.value)
let run = false,
  prev = 0,
  px = 0
go.onclick = () => {
  run = !run
  go.textContent = run ? '暂停' : '滚动'
  px = t.scrollTop
  prev = performance.now()
}
for (const [id, d] of [
  ['sm', -2],
  ['lg', 2],
])
  document.getElementById(id).onclick = () =>
    (t.style.fontSize = Math.max(12, Math.min(88, parseFloat(getComputedStyle(t).fontSize) + d)) + 'px')
function loop(time) {
  if (run) {
    px += ((time - prev) * Number(document.querySelector('input').value)) / 1000
    t.scrollTop = px
    prev = time
  }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
