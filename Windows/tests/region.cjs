const { BrowserWindow } = require('electron'),
  path = require('node:path'),
  assert = require('node:assert/strict')
module.exports = async function () {
  const win = new BrowserWindow({
    show: false,
    frame: false,
    skipTaskbar: true,
    width: 1000,
    height: 700,
    webPreferences: { sandbox: true, backgroundThrottling: false },
  })
  try {
    await win.loadFile(path.resolve(__dirname, '../ui/area.html'))
    const stats = await win.webContents.executeJavaScript('(' + run.toString() + ')()')
    assert(stats.ratios.every((v, i) => Math.abs(v - [1.5, 16 / 9, 1, 9 / 16, 4 / 3][i]) < 0.025))
    assert.equal(stats.delta, 11)
    assert(stats.reset && stats.replaced && stats.rolledBack)
    assert(!win.isVisible())
    console.log('CHECK KEY-41 五种选区比例均核对实际宽高')
    console.log('CHECK KEY-42 R 清除选区并禁用确认')
    console.log('CHECK KEY-43 Alt 从已有矩形内部重新框选')
    console.log('CHECK KEY-44 方向键与 Shift 移动共 11 个物理像素')
    console.log('CHECK KEY-45 拖动中 Esc 回到上次选区，再按请求关闭')
  } finally {
    win.destroy()
  }
}
function run() {
  document.body.setPointerCapture = () => {}
  const box = document.querySelector('#box'),
    key = (key, shiftKey = false) => onkeydown({ key, shiftKey, preventDefault() {} })
  const event = (x, y, alt = false) => ({
    button: 0,
    pointerId: 1,
    clientX: x,
    clientY: y,
    altKey: alt,
    target: box,
  })
  const measure = () =>
    ['left', 'top', 'width', 'height'].map((k) => Math.round(parseFloat(box.style[k]) * devicePixelRatio))
  function drag(x, y, ex, ey) {
    onpointerdown(event(x, y, true))
    onpointerup(event(ex, ey))
  }
  const ratios = []
  for (let i = 1; i <= 5; i++) {
    key(String(i))
    drag(20, 20, 620, 420)
    const [, , w, h] = measure()
    ratios.push(w / h)
  }
  const before = measure()
  key('ArrowRight')
  key('ArrowRight', true)
  const delta = measure()[0] - before[0]
  drag(80, 80, 220, 210)
  const next = measure(),
    replaced = next[2] < before[2] && next[0] > before[0]
  onpointerdown(event(120, 110))
  onpointermove(event(140, 140))
  key('Escape')
  const rolledBack = measure().join() === next.join()
  key('r')
  const reset = document.querySelector('#confirm').disabled && measure()[2] === 0
  let closed = false
  window.host = { area: (value) => (closed = value === null) }
  key('Escape')
  return { ratios, delta, replaced, rolledBack: rolledBack && closed, reset }
}
