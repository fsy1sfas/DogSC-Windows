const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  os = require('node:os')
const { cases, root, baseline } = require('./catalog.cjs')
process.chdir(root)
const parity = process.argv.includes('--parity')
if (parity && !process.argv.includes('--silent')) throw Error('完整的静默验收需要同时传入 --silent --parity')
if (process.argv.includes('--extended') && process.argv.includes('--silent'))
  throw Error('静默模式不打开前台测试窗口')
let supporting

const run = (args) =>
  cp.spawnSync(process.execPath, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: args.includes('--long') ? 7200000 : 240000,
    env: { ...process.env, FORCE_COLOR: '0' },
  })
const results = {}
function collect(log, expect = []) {
  const seen = new Set()
  for (const line of log.split(/\r?\n/)) {
    const m = line.match(/^CHECK ([A-Z]+-\d+) (.+)$/)
    if (m) {
      record(m[1], true, m[2])
      seen.add(m[1])
    }
  }
  for (const id of expect)
    if (!seen.has(id)) {
      console.error('Missing assertion ' + id)
      bad++
    }
}
let bad = 0
function record(id, pass, detail) {
  if (!cases.some((c) => c.id === id)) throw Error('Unknown case ' + id)
  const old = results[id]
  results[id] = {
    pass: pass && old?.pass !== false,
    detail: [old?.detail, detail].filter(Boolean).join(' / '),
  }
}
function inspect(name, r) {
  const log = (r.stdout || '') + '\n' + (r.stderr || '')
  fs.mkdirSync('qa', { recursive: true })
  fs.writeFileSync('qa/' + name + '.log', log)
  if (r.status !== 0) {
    bad++
    console.error(name, '未通过，详见 qa/' + name + '.log')
  }
  return log
}
const unit = run([
  '--test',
  '--test-reporter=tap',
  ...fs
    .readdirSync('tests')
    .filter((f) => f.endsWith('.test.cjs'))
    .sort()
    .map((f) => 'tests/' + f),
])
const log = inspect('unit', unit)
const map = [
  ['EDIT-01', 'EDIT-01 removing '],
  ['EDIT-02', 'EDIT-02 '],
  ['EDIT-03', 'EDIT-03 '],
  ['EDIT-04', 'EDIT-04 '],
  ['EDIT-06', 'ripple delete maps'],
  ['EDIT-09', 'freeze and speed'],
  ['VIS-09', 'aspect ratios remain'],
  ['SUB-01', 'SRT handles'],
  ['FILE-09', 'schema 28 Swift'],
  ['SUB-09', 'rejects stale subtitles'],
]
for (const [id, prefix] of map) {
  const line = log
    .split(/\r?\n/)
    .find((l) => l.match(/^(not )?ok \d+ - /) && l.replace(/^(not )?ok \d+ - /, '').startsWith(prefix))
  record(id, !!line?.startsWith('ok '), line?.split(' - ').slice(1).join(' - ') || '未找到测试输出')
}
for (const m of log.matchAll(
  /^(not )?ok \d+ - ((?:FILE|OUT|EDIT|KEY|VIS|REC|SUB|AV|UI|MCP|PUB)-\d+)\s+(.+)$/gm,
)) {
  if (!results[m[2]]) record(m[2], !m[1], m[3])
}
const swiftCheck = log
  .split(/\r?\n/)
  .find((l) => l.includes('Swift oracle for EDIT-01') && /^(not )?ok /.test(l))
record('EDIT-01', !!swiftCheck?.startsWith('ok '), '原版 ProjectTimelineEditing 实测')
const visual = run(['node_modules/electron/cli.js', '.', '--qa', '--redaction'])
const img = inspect('redaction', visual)
record(
  'EDIT-01',
  img.includes('"caption":[2,4],"mask":[2,4],"marks":[3]'),
  'Chromium 面板输入，字幕和遮挡 2–4 s，仅剩第 3 s 标记',
)
record(
  'EDIT-05',
  visual.status === 0 && img.includes('PASS EDIT-05'),
  img.match(/EDIT-05 (\{.*\})/)?.[1] || '未获得解码数据',
)
collect(img, ['EDIT-07'])
const electron = 'node_modules/electron/cli.js'
collect(inspect('linked-film', run([electron, '.', '--qa', '--linked'])), ['EDIT-18', 'OUT-07'])
if (process.argv.includes('--silent')) {
  const quiet = (flag) => inspect(flag, run([electron, '.', '--qa', '--mute-audio', '--' + flag]))
  if (parity) supporting = require('./offline.cjs')({ inspect, run, collect, electron, root })
  else if (process.argv.includes('--session-ui')) {
    for (const file of ['desktop', 'interaction-extra', 'camera', 'preferences']) {
      const log = fs.readFileSync('qa/round-' + file + '.log', 'utf8')
      if (!log.includes('CHECK ') || /AssertionError|TimeoutError|strict mode violation/.test(log))
        throw Error('请重新核实窗口检查 ' + file)
      collect(log)
    }
  }
  if (process.argv.includes('--session-long')) {
    const log = fs.readFileSync('qa/last-filmlong.log', 'utf8')
    if (!log.includes('CHECK OUT-08') || log.includes('AssertionError')) throw Error('缺少完成的长片记录')
    collect(log, ['OUT-08'])
  }
  for (const flag of ['audio', 'composite', 'workflow', 'visual', 'film', 'v043', 'offline-editor'])
    collect(quiet(flag))
  if (process.env.PACKAGE_PATH) {
    collect(inspect('package', run(['checks/packaged.cjs'])), ['PUB-01'])
    const independent = inspect('self-check', run(['checks/smoke.cjs']))
    collect(independent, ['FILE-12', 'OUT-01'])
    if (
      process.argv.includes('--unpacked') &&
      independent.includes('CHECK OUT-01') &&
      independent.includes('CHECK FILE-12')
    )
      record('OUT-11', true, '全新目录解压后静默启动，录制条、编辑、原生运镜与导出完成；仅使用合成画面')
  }
}
if (process.argv.includes('--extended')) {
  collect(inspect('surface', run([electron, 'tests/record-surface.cjs'])), ['REC-05', 'REC-13'])
  const clock = inspect(
    'source-clocks',
    cp.spawnSync(path.join(root, 'build', 'clock-test.exe'), [], { encoding: 'utf8' }),
  )
  if (!clock.includes('1800 s')) throw Error('原生时钟回归测试未完成')
  collect(inspect('mix', run([electron, '.', '--qa', '--audio'])), ['AV-10', 'AV-11', 'AV-12'])
  collect(inspect('composite', run([electron, '.', '--qa', '--composite'])), [
    'EDIT-17',
    'AV-07',
    'VIS-10',
    'VIS-17',
    'VIS-18',
    'VIS-12',
  ])
  collect(inspect('workflow', run([electron, '.', '--qa', '--workflow'])), [
    'MCP-03',
    'MCP-14',
    'MCP-17',
    'MCP-22',
    'MCP-31',
    'MCP-32',
    'MCP-33',
    'MCP-36',
  ])
  collect(inspect('visual', run([electron, '.', '--qa', '--visual'])), [
    'VIS-01',
    'VIS-02',
    'VIS-04',
    'VIS-07',
    'VIS-08',
  ])
  collect(inspect('camera', run(['tests/camera.cjs'])), ['REC-17', 'REC-20', 'AV-06'])
  collect(inspect('extra-ui', run(['tests/interaction-extra.cjs'])), [
    'EDIT-12',
    'EDIT-13',
    'EDIT-16',
    'VIS-15',
    'KEY-29',
    'UI-07',
  ])
  collect(inspect('interaction', run(['tests/desktop.cjs'])), ['KEY-01', 'KEY-08', 'KEY-23', 'KEY-27'])
  collect(inspect('prefs', run(['tests/preferences.cjs'])), ['UI-02', 'VIS-20', 'REC-23'])
  collect(inspect('editor', run([electron, '.', '--qa'])), ['SUB-04', 'SUB-10'])
  collect(inspect('film', run([electron, '.', '--qa', '--film'])), [
    'OUT-02',
    'OUT-03',
    'OUT-04',
    'OUT-05',
    'OUT-06',
  ])
  collect(inspect('interruption', run([electron, 'tests/interruption.cjs', '--recovery'])), [
    'FILE-06',
    'REC-09',
    'REC-10',
    'REC-11',
    'REC-14',
  ])
}
if (process.argv.includes('--long'))
  collect(inspect('long-test', run([electron, '.', '--qa', '--film', '--long'])), ['OUT-08'])
if (process.env.PACKAGE_PATH && !process.argv.includes('--silent')) {
  collect(inspect('package', run(['checks/packaged.cjs'])), ['PUB-01'])
  collect(inspect('concurrent', run(['tests/concurrent.cjs'])), ['REC-24'])
  const smoke = run(['tests/portable.cjs'])
  const portable = inspect('portable', smoke)
  collect(portable)
  const lines = portable.split(/\r?\n/)
  for (const id of ['FILE-12', 'REC-02', 'REC-03', 'OUT-01', 'OUT-11']) {
    const prefix = 'CHECK ' + id + ' ',
      line = lines.find((l) => l.startsWith(prefix))
    if (line) record(id, true, line.slice(prefix.length))
    else if (id !== 'OUT-11' && smoke.status === 0) record(id, false, '缺少独立包断言')
  }
}
for (const [id, r] of Object.entries(results)) {
  console.log(id, r.pass ? 'PASS' : 'FAIL')
  if (!r.pass) bad++
}
const evidence = {
  baseline,
  supporting,
  verification: parity
    ? '后台静默回归，WGC 私有合成画面、隐藏交互、音频包模拟、原版 Swift 与解压包；SIM 记录不折算为真机通过'
    : process.argv.includes('--silent')
      ? '静默模式，合成文件与隐藏编辑器' +
        (process.argv.includes('--session-ui') ? '，合并同次更新期间已跑通的桌面测试' : '')
      : '交互模式',
  platform: os.type() + ' ' + os.release() + ' ' + os.arch(),
  node: process.version,
  at: new Date().toISOString(),
  unitCount: Number(log.match(/^# tests (\d+)/m)?.[1] || 0),
  unitPassed: Number(log.match(/^# pass (\d+)/m)?.[1] || 0),
  bad,
  results,
}
fs.mkdirSync('checks/evidence', { recursive: true })
fs.writeFileSync('checks/evidence/latest.json', JSON.stringify(evidence, null, 2) + '\n')
require('./report.cjs')
if (bad) process.exitCode = 1
