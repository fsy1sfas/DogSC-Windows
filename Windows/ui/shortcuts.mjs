import { duration, layout } from './model.mjs'
export const commands = [
  ['s', '分割'],
  ['m', '添加或移除标记'],
  ['d', '删除所选片段'],
  ['q', '向前修剪'],
  ['w', '向后修剪'],
  ['a', '选择工具'],
  ['b', '切割工具'],
  ['h', '平移时间线'],
  ['n', '吸附'],
  ['f', '显示完整时间线'],
  ['space', '播放 / 暂停'],
  ['ctrl+shift+f', '专注预览'],
  ['arrowleft', '后退一帧'],
  ['arrowright', '前进一帧'],
  ['shift+arrowleft', '后退五帧'],
  ['shift+arrowright', '前进五帧'],
  ['arrowup', '上一剪辑点'],
  ['arrowdown', '下一剪辑点'],
  ['ctrl+d', '制作副本'],
  ['ctrl+c', '复制'],
  ['ctrl+x', '剪切'],
  ['ctrl+v', '粘贴'],
  ['ctrl+alt+v', '粘贴属性'],
  ['alt+x', '导出选区'],
]
const name = (e) =>
  e.code === 'Space'
    ? 'space'
    : /^Key[A-Z]$/.test(e.code)
      ? e.code.slice(3).toLowerCase()
      : e.key.toLowerCase()
const chord = (e) =>
  [(e.ctrlKey || e.metaKey) && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', name(e)]
    .filter(Boolean)
    .join('+')
const labels = {
  space: '空格',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
  ctrl: 'Ctrl',
  shift: 'Shift',
  alt: 'Alt',
}
const display = (k) =>
  k
    .split('+')
    .map((x) => labels[x] || x.toUpperCase())
    .join(' + ')
function read() {
  try {
    return JSON.parse(localStorage.shortcuts || '{}')
  } catch {
    return {}
  }
}
export function remap(event) {
  const raw = chord(event),
    map = read()
  const pair = commands.find(([key]) => (map[key] || key) === raw)
  if (!pair && commands.some(([key]) => key === raw)) return null
  if (!pair) return event
  const parts = pair[0].split('+'),
    key = parts.at(-1)
  return {
    key: key === 'space' ? ' ' : key,
    ctrlKey: parts.includes('ctrl'),
    altKey: parts.includes('alt'),
    shiftKey: parts.includes('shift'),
    repeat: event.repeat,
    preventDefault: () => event.preventDefault(),
  }
}
export function shortcutEditor(ctx) {
  const { $, esc } = ctx,
    map = read()
  ctx.popup(
    '<div class="row"><h2>自定义快捷键</h2><button id="defaultsKeys">恢复默认</button></div><p>点击右侧按键后，直接按下新的组合。Esc 取消。</p><div class="bindings">' +
      commands
        .map(
          ([key, n], i) =>
            '<div class="row">' +
            n +
            '<button data-binding="' +
            i +
            '">' +
            esc(display(map[key] || key)) +
            '</button></div>',
        )
        .join('') +
      '</div><p id="keyWarning"></p><div class="row"><button id="cancelMap">取消</button><button id="saveMap" class="accent">完成</button></div>',
  )
  for (const button of document.querySelectorAll('[data-binding]')) {
    const [id] = commands[+button.dataset.binding]
    button.onclick = () => {
      button.textContent = '请按键…'
      button.dataset.listen = '1'
      button.focus()
    }
    button.onblur = () => {
      delete button.dataset.listen
      button.textContent = display(map[id] || id)
    }
    button.onkeydown = (e) => {
      if (!button.dataset.listen) return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        button.blur()
        return
      }
      if (['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) return
      const value = chord(e)
      if (
        !/^(ctrl\+)?(alt\+)?(shift\+)?([a-z0-9]|space|arrow(up|down|right|left)|f[1-9])$/.test(value) ||
        [
          'ctrl+s',
          'ctrl+p',
          'ctrl+y',
          'ctrl+z',
          'ctrl+shift+z',
          'ctrl+shift+v',
          'ctrl+e',
          'ctrl+b',
          'ctrl+o',
          'ctrl+k',
          'ctrl+alt+l',
          'ctrl+alt+i',
          'alt+f4',
          'ctrl+w',
          'ctrl+r',
        ].includes(value)
      ) {
        $('keyWarning').textContent = '此组合由系统或应用保留'
        return
      }
      const conflict = commands.find(([k]) => k !== id && (map[k] || k) === value)
      if (conflict) {
        $('keyWarning').textContent = '已用于“' + conflict[1] + '”'
        return
      }
      $('keyWarning').textContent = ''
      map[id] = value
      button.blur()
    }
  }
  $('defaultsKeys').onclick = () => {
    for (const k of Object.keys(map)) delete map[k]
    for (const b of document.querySelectorAll('[data-binding]'))
      b.textContent = display(commands[+b.dataset.binding][0])
  }
  $('cancelMap').onclick = ctx.hide
  $('saveMap').onclick = () => {
    localStorage.shortcuts = JSON.stringify(map)
    ctx.hide()
    ctx.toast('快捷键已保存')
  }
}
export function toolsKey(ctx, e) {
  const { $, p, t } = ctx,
    key = e.key.toLowerCase()
  const focus = $('editor').classList.contains('focus')
  if ((key === 'escape' && focus) || (e.ctrlKey && e.shiftKey && key === 'f')) {
    e.preventDefault()
    $('editor').classList.toggle('focus')
    ctx.draw()
    return true
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false
  const btn = { a: 'selectTool', b: 'bladeTool', h: 'handTool', n: 'snap', m: 'markNow' }[key]
  if (btn) {
    e.preventDefault()
    if (!e.repeat) $(btn).click()
    return true
  }
  if (key === 'f') {
    e.preventDefault()
    $('zoom').value = 1
    $('zoom').oninput()
    return true
  }
  if (key === 'arrowup' || key === 'arrowdown') {
    e.preventDefault()
    ctx.stop()
    const cuts = layout(p).map((o) => o.start)
    ctx.seek(
      key === 'arrowup'
        ? (cuts.findLast((v) => v < t - 0.001) ?? 0)
        : (cuts.find((v) => v > t + 0.001) ?? duration(p)),
    )
    return true
  }
  return false
}
