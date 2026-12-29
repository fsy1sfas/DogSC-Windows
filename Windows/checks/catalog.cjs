const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const root = path.resolve(__dirname, '..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const baseline = 'f57b46968b81fbf4bed287fe6e5ee68eb65639bc'
const repo = 'https://github.com/laogou717/dogsc/blob/' + baseline + '/'
const refs = {
  D: 'docs/design-system.md',
  ProjectStore: 'Sources/DogSCApp/Persistence/ProjectStore.swift',
  ProjectOpening: 'Sources/DogSCApp/Persistence/ProjectOpening.swift',
  ExportFileTransaction: 'Sources/DogSCApp/Export/ExportFileTransaction.swift',
  RecordingRecoveryJournal: 'Sources/DogSCApp/Persistence/RecordingRecoveryJournal.swift',
  KEY: 'Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift',
  MCP: 'Sources/DogSCAgentProtocol/AgentToolCatalog.swift',
}
function source(ref) {
  if (/^G\d+$/.test(ref)) return repo + 'Resources/Agent/DogSC-Guide.md#L' + ref.slice(1)
  const [key, n] = ref.split(':')
  assert(refs[key], ref)
  assert(fs.existsSync(path.resolve(root, '..', refs[key])))
  return repo + refs[key] + (n ? '#L' + n : '')
}
const cases = []
let group
function put(id, priority, ref, status, action, expected, note = '') {
  assert(group && id && action && expected && !cases.some((x) => x.id === id), id)
  cases.push({ id, priority: 'P' + priority, group, ref, link: source(ref), status, action, expected, note })
}
for (const line of read('checks/cases.txt').split(/\r?\n/)) {
  if (line.startsWith('[')) {
    group = line.slice(1, -1)
    continue
  }
  if (line && !line.startsWith('#')) put(...line.split('|'))
}
group = '快捷键与手势'
const stable = require('./stable-ids.json')
const commands = [
  'play',
  'previousFrame',
  'backFive',
  null,
  null,
  null,
  'split',
  'trimBefore',
  'trimAfter',
  'remove',
  null,
  null,
  null,
  'copy',
  'pasteAttributes',
  null,
  null,
  null,
  null,
  null,
  null,
  null,
  'exportSelection',
]
const shortcuts = read('../Sources/DogSCApp/Editor/Shell/EditorShortcuts.swift').split(/\r?\n/)
const rows = read('../' + refs.KEY).split(/\r?\n/)
const used = new Set()
function keyCase(n, key, title, line) {
  put(
    'KEY-' + String(n).padStart(2, '0'),
    1,
    'KEY:' + line,
    '待测',
    '聚焦编辑器，操作 ' + key.replaceAll('⌘', 'Ctrl+').replaceAll('⌥', 'Alt+').replaceAll('⇧', 'Shift+'),
    title,
    '同时在文本输入框内复测，不能误触时间线',
  )
}
for (const [i, [key, title]] of stable.keys.entries()) {
  const tag = commands[i] ? 'Entry(.' + commands[i] + ')' : 'keys: "' + key + '"'
  const n = rows.findIndex((s) => s.includes(tag))
  if (n < 0) throw Error('请核对快捷键 ' + key)
  used.add(n)
  keyCase(i + 1, key, title, n + 1)
}
let count = stable.keys.length
read('../' + refs.KEY)
  .split(/\r?\n/)
  .forEach((line, i) => {
    const m = line.match(/Entry\(keys: "([^"]+)", action: "([^"]+)"/)
    if (!m || used.has(i)) return
    const n = ++count
    const status = '待测'
    put(
      'KEY-' + String(n).padStart(2, '0'),
      1,
      'KEY:' + (i + 1),
      status,
      '聚焦编辑器，操作 ' + m[1].replaceAll('⌘', 'Ctrl+').replaceAll('⌥', 'Alt+').replaceAll('⇧', 'Shift+'),
      m[2],
      '同时在文本输入框内复测，不能误触时间线',
    )
  })
for (const [i, line] of rows.entries())
  for (const [, cmd] of line.matchAll(/Entry\(\.(\w+)\)/g)) {
    if (commands.includes(cmd)) continue
    const title = shortcuts.find((x) => x.includes('case .' + cmd + ': "'))?.split('"')[1]
    if (title) keyCase(++count, title, title, i + 1)
  }
group = 'MCP 工具'
const names = new Set(require('../mcp.cjs').tools.map((x) => x.name))
const notes = {
  project_summary: '核对标题、时长、播放头与对象数',
  media_list: '按工程与种类过滤，核对素材和缺失状态',
  media_import: '导入独立副本，移走外部原件后仍可用',
  image_download: '下载许可测试图并校验内容类型',
  sound_download: '下载授权测试声并校验时长',
  timeline_add_audio: '指定起点加入音轨并核对波形',
  timeline_add_video: '加入叠加视频并核对时间与层级',
  subtitles_get: '读取字幕 ID、双语文本、起止时间',
  subtitles_update_text: '按 ID 改文本，不变时间，拒绝过期版本',
  subtitles_set: '批量替换并撤销，非法时间整体拒绝',
  subtitles_style: '修改字号、字色并核对预览',
  template_read: '按名称查看模板字段，目录外文件拒绝',
  html_create: '从受控模板创建独立动效',
  html_update: '编辑字段，时间与其他对象不变',
  html_preview: '取开始、中点和结束帧并核对像素',
  sound_create: '生成短提示音并验证解码',
  timeline_insert_black: '插入黑场，核对后续对象移动',
  timeline_get: '对照主轨、效果、时间及关联 ID',
  timeline_inspect: '用两个 ID 过滤，未知 ID 无结果',
  timeline_update: '同批修改后一次撤销，拒绝无效字段',
  timeline_add_sticker: '用项目图像添加贴图并校验位置',
  timeline_cut: '确认前不执行，确认后受影响轨道正确前移',
  timeline_remove: '按 ID 删除，只影响指定对象',
  pointer_events: '按区间读取点击并与记录对时',
  zoom_add: '设置起止、倍率和焦点，对照实际镜头',
  motion3d_add: '核对入场、透视和出场',
  highlight_add: '创建柔化，逐帧确认区域',
  settings_get: '对照画布、音频、光标和输出设置',
  settings_set: '批量修改偏好，越界值拒绝',
  app_help: '回答可用的 Windows 操作路径，不虚构命令',
  marker_add: '添加带名称的标记或范围并检查撤销',
  canvas_review: '授权后检查有序帧与还原播放头',
  audio_preview_cuts: '检查口播剪切建议，不改动时间线',
  canvas_snapshot: '核对指定时间的图片及像素尺寸',
  audio_transcribe: '本地测试音生成带时间码听写',
  audio_analyze_edits: '检测受控录音中的已知停顿',
  subtitles_set_from_words: '按已识别词分组，时间不重叠',
  subtitles_align_to_speech: '校准偏移字幕，保留人工校对文字',
  audio_export: '按选定范围输出声音，检查采样率和时长',
}
let tools = 0
read('../' + refs.MCP)
  .split(/\r?\n/)
  .forEach((line, i) => {
    const m = line.match(/^\s*name: "(\w+)",/)
    if (!m) return
    const key = m[1]
    assert(notes[key], key)
    assert(stable.tools.includes(key))
    tools++
    put(
      'MCP-' + String(1 + stable.tools.indexOf(key)).padStart(2, '0'),
      1,
      'MCP:' + (i + 1),
      names.has(key) ? '待测' : '缺失',
      '在测试工程调用 ' + key,
      notes[key],
      names.has(key) ? '已注册，尚未逐项对照参数与返回值' : 'Windows 未注册此接口',
    )
  })
assert.equal(tools, 39)
module.exports = { cases, baseline, root }
