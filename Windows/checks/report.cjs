const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { cases, root, baseline } = require('./catalog.cjs')
const file = path.join(__dirname, 'evidence/latest.json')
const run = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
if (run) assert.equal(run.baseline, baseline)
const rows = cases.map((row) => {
  const auto = run?.results[row.id]
  if (!auto) {
    const simulations = run?.supporting?.lines?.filter((x) => x.startsWith('SIM ' + row.id + ' ')) || []
    if (!simulations.length) return row
    const label = row.status === '待测' ? '部分' : row.status
    return {
      ...row,
      status: label,
      note: [row.note, '有离屏或模拟记录，保留实机验收。'].filter(Boolean).join(' '),
    }
  }
  return { ...row, status: auto.pass ? '通过' : '失败', note: auto.detail }
})
const groups = [...new Set(rows.map((r) => r.group))]
const statuses = ['失败', '待测', '部分', '缺失', '待设备', '待授权', '通过']
for (const r of rows) assert(statuses.includes(r.status), r.id)
const count = (s, a = rows) => a.filter((r) => r.status === s).length
const missing = rows.filter((x) => x.priority === 'P0' && x.status !== '通过')
const stats = statuses.map((s) => s + ' ' + count(s)).join(' · ')
const head = 'DogSC Windows 桌面版逐项验收'
const desc =
  '对照神烦老狗 DogSC v0.4.3 (28) · ' +
  baseline.slice(0, 7) +
  '　｜　' +
  rows.length +
  ' 项　｜　P0 未通过 ' +
  missing.length +
  ' 项'
const at = run
  ? '测试时间 ' +
    run.at.slice(0, 19).replace('T', ' ') +
    ' UTC · ' +
    run.platform +
    ' · Node ' +
    run.node +
    ' · 单元测试 ' +
    run.unitPassed +
    '/' +
    run.unitCount +
    ' · ' +
    (run.verification || '')
  : '尚未运行'
const info =
  '本表只评估 Windows 桌面版。原 REC-18 外接 iPhone / iPad 直连已移出范围，未计作通过。Mac 工程验证采用同源 Swift 模型与合成媒体，真机差异另记。「通过」仅表示这一行的条件与断言通过。项目拆分的粒度不同，各行可能覆盖同一操作，不把行数折算为移植完成率。未测项不推断为正常。'
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const table = (s) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')
let md =
  '# ' +
  head +
  '\n\n' +
  desc +
  '\n\n**' +
  stats +
  '**\n\n' +
  at +
  '\n\n' +
  info +
  '\n\n[缺陷记录与复测步骤](checks/README.md) · [本轮机器结果](checks/evidence/latest.json) · [原版使用说明](../Resources/Agent/DogSC-Guide.md)\n\n'
md +=
  'P0 优先排查录制丢失、隐私、工程损坏、音画和导出错误。P1 逐项核对操作与体验。两级都在移植范围内。发布检查单独执行。\n\n'
md +=
  '| 模块 | 总项 | ' + statuses.join(' | ') + ' |\n|---|---:|' + statuses.map((v) => '---:|').join('') + '\n'
for (const g of groups) {
  const a = rows.filter((r) => r.group === g)
  md += '| ' + g + ' | ' + a.length + ' | ' + statuses.map((s) => count(s, a)).join(' | ') + ' |\n'
}
for (const g of groups) {
  md +=
    '\n## ' +
    g +
    '\n\n| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |\n|---|---|---|---|---|---|\n'
  for (const r of rows.filter((x) => x.group === g))
    md +=
      '| [' +
      r.id +
      '](' +
      r.link +
      ') | ' +
      [r.priority, r.status, r.action, r.expected, r.note].map(table).join(' | ') +
      ' |\n'
}
fs.writeFileSync(path.join(root, 'CHECKLIST.md'), md)
const opts = (arr) => arr.map((s) => '<option>' + esc(s) + '</option>').join('')
const html =
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
  head +
  '</title><style>' +
  '*{box-sizing:border-box}body{margin:0;background:#f7f7f3;color:#262824;font:14px/1.6 "Microsoft YaHei UI",sans-serif}main{width:min(1500px,96%);margin:28px auto}h1{font-size:29px;margin:0}p{margin:5px 0;color:#5a6059}.metrics,nav{display:flex;flex-wrap:wrap;gap:9px;margin:17px 0}input,select,button{border:1px solid #dcded7;background:white;color:inherit;border-radius:8px;padding:9px 12px;font:inherit}button{flex:1;min-width:90px;cursor:pointer;text-align:left}button b{font-size:24px;margin-left:10px}nav{align-items:center}input{flex:1;min-width:190px}a{color:#256482}table{border-collapse:collapse;width:100%;background:#fff;font-size:13px}td,th{padding:12px;vertical-align:top;border-bottom:1px solid #e5e6e1;text-align:left;overflow-wrap:anywhere}th{background:#26352f;color:#fff;position:sticky;top:0}td:first-child{width:13%;min-width:116px}td:nth-child(2){width:9%;min-width:76px}td:nth-child(3),td:nth-child(4){width:26%}td:last-child{color:#676960}tr:hover{background:#f8fbf6}small{display:block;color:#71756c}em{font-style:normal;border-radius:4px;padding:3px 7px;background:#f0f0ec}[data-status=通过] em{color:#17664c;background:#dbf4e8}[data-status=失败] em,[data-status=缺失] em{color:#a83f24;background:#ffece2}[data-status=部分] em{color:#815800;background:#fff2c9}#stat{font-weight:bold}details{margin:12px 0}summary{cursor:pointer;color:#22674d}@media(max-width:820px){.wrap{overflow:auto}table{min-width:900px}}' +
  '</style><main><h1>' +
  head +
  '</h1><p>' +
  desc +
  '</p><p>' +
  at +
  '</p><section class="metrics">' +
  statuses
    .map((s) => '<button data-status="' + s + '"><em>' + s + '</em><b>' + count(s) + '</b></button>')
    .join('') +
  '</section><p>' +
  info +
  '</p>' +
  '<details><summary>如何核对结果</summary><p>点击编号查看对应的原版文档或源码。P0 优先处理工程、隐私和导出风险。P1 对齐操作与体验。待设备与待授权的项目仍然计入未验收。点击状态数字可筛选。</p><p>EDIT-01 复现了右栏修改入点时，字幕与遮挡被压短的问题。测试素材为 10 秒，4–6 秒遮挡。切去头 2 秒，旧版得到 3.2–4.8 秒，修复后为 2–4 秒。EDIT-05 另外检查导出视频全部 240 帧。</p></details>' +
  '<nav><select id="group"><option value="">全部模块</option>' +
  opts(groups) +
  '</select><select id="priority"><option value="">全部级别</option>' +
  opts(['P0', 'P1']) +
  '</select><select id="status"><option value="">全部状态</option>' +
  opts(statuses) +
  '</select><input id="query" placeholder="查编号、功能、证据，例如 遮挡"><label><input type="checkbox" id="open" style="min-width:0"> 仅未通过</label><span id="stat"></span></nav>' +
  '<div class="wrap"><table><thead><tr><th>编号 · 原版出处</th><th>验收</th><th>操作</th><th>验收条件</th><th>证据或差异</th></tr></thead><tbody>' +
  rows
    .map(
      (r) =>
        '<tr data-group="' +
        r.group +
        '" data-status="' +
        r.status +
        '" data-priority="' +
        r.priority +
        '"><td><a target="_blank" rel="noopener" href="' +
        r.link +
        '">' +
        r.id +
        '</a><small>' +
        r.group +
        '</small></td><td><em>' +
        r.status +
        '</em><small>' +
        r.priority +
        '</small></td><td>' +
        esc(r.action) +
        '</td><td>' +
        esc(r.expected) +
        '</td><td>' +
        esc(r.note) +
        '</td></tr>',
    )
    .join('') +
  '</tbody></table></div></main><script>const el=id=>document.getElementById(id);function update(){let n=0;for(const tr of document.querySelectorAll("tbody tr")){const ok=["group","priority","status"].every(k=>!el(k).value||el(k).value===tr.dataset[k])&&(!el("open").checked||tr.dataset.status!=="通过")&&tr.textContent.toLowerCase().includes(el("query").value.trim().toLowerCase());tr.hidden=!ok;if(ok)n++}el("stat").textContent=n+" 项"}document.oninput=update;for(const b of document.querySelectorAll("button"))b.onclick=()=>{el("open").checked=false;el("status").value=el("status").value===b.dataset.status?"":b.dataset.status;update()};update()</script></html>'
fs.mkdirSync(path.join(root, 'build'), { recursive: true })
fs.writeFileSync(path.join(root, 'build', '验收清单.html'), html)
console.log(desc + '\n' + stats)

require('./followup.cjs')(rows,run)
