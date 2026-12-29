const box = document.querySelector('#box'),
  help = document.querySelector('aside'),
  bar = document.querySelector('nav')
const ratios = [0, 16 / 9, 1, 9 / 16, 4 / 3],
  labels = ['自由', '横屏', '正方形', '竖屏', '4∶3']
const clamp = (x, a, b) => Math.max(a, Math.min(x, b)),
  px = (x) => Math.round(x * devicePixelRatio)
const w = px(innerWidth),
  h = px(innerHeight)
let index = 0,
  rect = null,
  drag = null
bar.innerHTML =
  labels.map((l, i) => '<button data-r="' + i + '">' + (i + 1) + ' ' + l + '</button>').join('') +
  '<button id="clear">重选 R</button><button id="confirm">确认录制 ↵</button>'
const confirmArea = document.querySelector('#confirm')
function draw() {
  for (const b of bar.querySelectorAll('[data-r]')) b.classList.toggle('active', +b.dataset.r === index)
  confirmArea.disabled = !rect || rect[2] < 64 || rect[3] < 64
  const r = rect || [0, 0, 0, 0]
  for (const [i, k] of ['left', 'top', 'width', 'height'].entries())
    box.style[k] = r[i] / devicePixelRatio + 'px'
  help.textContent = rect
    ? r[2] + ' × ' + r[3] + '　·　方向键微调　Shift 加速　Alt 重新框选　Esc 取消'
    : '拖动选择录制区域　·　1–5 切换比例　·　Esc 取消'
}
function choose(i) {
  index = i
  if (rect && ratios[i]) {
    const ratio = ratios[i],
      width = Math.min(w - rect[0], rect[2], (h - rect[1]) * ratio) & ~1
    rect = [rect[0], rect[1], width, Math.round(width / ratio) & ~1]
  }
  draw()
}
for (const b of bar.querySelectorAll('[data-r]')) b.onclick = () => choose(+b.dataset.r)
document.querySelector('#clear').onclick = () => {
  rect = null
  draw()
}
confirmArea.onclick = () => {
  if (!confirmArea.disabled) host.area(rect)
}
onpointerdown = (e) => {
  if (e.button !== 0 || e.target.closest('nav')) return
  drag = { x: px(e.clientX), y: px(e.clientY), before: rect, move: rect && !e.altKey && e.target === box }
  document.body.setPointerCapture(e.pointerId)
}
onpointermove = (e) => {
  if (!drag) return
  const { x, y, move, before } = drag,
    dx = clamp(px(e.clientX), 0, w) - x,
    dy = clamp(px(e.clientY), 0, h) - y
  if (move) {
    const [ox, oy, W, H] = before
    rect = [clamp(ox + dx, 0, w - W), clamp(oy + dy, 0, h - H), W, H]
  } else {
    const ratio = ratios[index]
    const W = (ratio ? Math.min(Math.abs(dx), Math.abs(dy) * ratio) : Math.abs(dx)) & ~1
    const H = (ratio ? Math.round(W / ratio) : Math.abs(dy)) & ~1
    rect = [dx < 0 ? x - W : x, dy < 0 ? y - H : y, W, H]
  }
  draw()
}
onpointerup = (e) => {
  if (drag) {
    onpointermove(e)
    drag = null
    draw()
  }
}
onkeydown = (e) => {
  if (e.key === 'Escape') {
    if (drag) {
      rect = drag.before
      drag = null
      draw()
    } else host.area(null)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    confirmArea.click()
  } else if (e.key.toLowerCase() === 'r') {
    rect = null
    drag = null
    draw()
  } else if (/^[1-5]$/.test(e.key)) choose(+e.key - 1)
  else if (rect && e.key.startsWith('Arrow')) {
    const step = e.shiftKey ? 10 : 1
    rect[0] = clamp(
      rect[0] + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0),
      0,
      w - rect[2],
    )
    rect[1] = clamp(
      rect[1] + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0),
      0,
      h - rect[3],
    )
    draw()
  }
}
draw()
