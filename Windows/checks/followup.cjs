'use strict'
const fs = require('node:fs')
const path = require('node:path')
const baseline = require('./evidence/previous-pass.json')
const start = new Set(baseline.passed)
const plain = (value) =>
  String(value)
    .replaceAll('|', '\\|')
    .replace(/[\r\n]+/g, ' ')
const escapeHtml = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
module.exports = function followup(rows, run) {
  if (!run?.supporting) return
  const previous = rows.filter((row) => start.has(row.id))
  const change = rows.filter((row) => !start.has(row.id))
  const passed = change.filter((row) => row.status === '通过')
  const pending = change.filter((row) => row.status !== '通过')
  const regressions = previous.filter((row) => row.status !== '通过')
  const summary =
    '0.4.3 Beta 1 通过 ' +
    previous.length +
    ' 项。本表核对剩余 ' +
    change.length +
    ' 项，新增通过 ' +
    passed.length +
    ' 项，' +
    pending.length +
    ' 项保留验收条件。全表通过 ' +
    rows.filter((r) => r.status === '通过').length +
    ' / ' +
    rows.length +
    '。'
  const boundary =
    '录制使用独立 WinRT 合成画面，经 Windows Graphics Capture 帧池、显卡转换和编码器输出。模拟端点、遮挡、按键、设备变化和助手回复单列，不能代替真实设备或第三方服务。通过数只统计清单条目。'
  const heading = 'DogSC Windows · 从 0.4.3 Beta 1 到 Beta 3'
  const groups = [
    ['仍需实机或授权', pending],
    ['本轮新增通过', passed],
    ['前版已通过，本轮未确认', regressions],
  ].filter((x) => x[1].length)
  const notes = [
    '# ' + heading,
    summary,
    boundary,
    '[完整验收](../CHECKLIST.md) · [上版提交](https://github.com/fsy1sfas/DogSC-Windows/commit/' +
      baseline.commit +
      ') · [机器记录](evidence/latest.json) · [上游版本](https://github.com/laogou717/dogsc/tree/' +
      run.baseline +
      ')',
  ]
  function detail(r) {
    return r.note || r.expected
  }
  for (const [title, subset] of groups) {
    notes.push(
      '## ' + title + '（' + subset.length + '）',
      [
        '| 编号 | 核对内容 | 状态 | 验证结果或仍缺的条件 |',
        '|---|---|---|---|',
        ...subset.map(
          (r) =>
            '| [' +
            r.id +
            '](' +
            r.link +
            ') | ' +
            plain(r.action) +
            ' | ' +
            r.status +
            ' | ' +
            plain(detail(r)) +
            ' |',
        ),
      ].join('\n'),
    )
  }
  fs.writeFileSync(path.join(__dirname, 'FOLLOWUP.md'), notes.join('\n\n') + '\n')
  const doc = [
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      heading +
      '</title><style>',
    'body{font:15px/1.7 "Microsoft YaHei UI",sans-serif;margin:auto;padding:34px max(20px,4vw);max-width:1180px;color:#202b40;background:#f7f9fc}h1{font-size:clamp(22px,3vw,36px);margin:0 0 10px}header{border-bottom:2px solid #2459b7;padding-bottom:22px}small,a{color:#33598d}button,input{font:inherit;border:1px solid #cad4e2;border-radius:8px;background:white;padding:7px 14px;margin:5px 6px 0 0}button{cursor:pointer}button[aria-pressed=true]{background:#2156bc;color:white}section{margin:25px 0}article{display:grid;grid-template-columns:90px minmax(140px,2fr) 78px 4fr;gap:16px;border-bottom:1px solid #dfe6f0;padding:13px 15px;background:white;align-items:start}article[hidden],section[hidden]{display:none}article span{color:#92530c}article[data-done="1"] span{color:#147656}b{font-weight:500}h2{font-size:19px}p{margin:8px 0}article p{margin:0;color:#455268}input{max-width:75%}@media(max-width:780px){article{grid-template-columns:1fr auto;gap:6px}article b,article p{grid-column:1/-1}article span{grid-column:2;grid-row:1}}@media print{nav{display:none}article{break-inside:avoid}}',
    '</style><header><small>DogSC　/　Windows　/　非官方测试版</small><h1>' +
      heading +
      '</h1><p>' +
      summary +
      '</p><small>' +
      boundary +
      '</small></header>',
    '<nav><button data-state="all" aria-pressed="true">全部</button><button data-state="1">已通过</button><button data-state="0">仍需核验</button><input type="search" placeholder="搜索编号或功能" aria-label="搜索编号或功能"></nav>',
  ]
  for (const [title, subset] of groups) {
    doc.push('<section><h2>' + title + ' · ' + subset.length + '</h2>')
    for (const r of subset)
      doc.push(
        '<article data-done="' +
          Number(r.status === '通过') +
          '"><a href="' +
          escapeHtml(r.link) +
          '">' +
          r.id +
          '</a><b>' +
          escapeHtml(r.action) +
          '</b><span>' +
          r.status +
          '</span><p>' +
          escapeHtml(detail(r)) +
          '</p></article>',
      )
    doc.push('</section>')
  }
  doc.push(
    '<script>let state="all";const field=document.querySelector("input");function apply(){for(const a of document.querySelectorAll("article"))a.hidden=(state!=="all"&&state!==a.dataset.done)||!a.innerText.toLowerCase().includes(field.value.toLowerCase().trim());for(const s of document.querySelectorAll("section"))s.hidden=!s.querySelector("article:not([hidden])")}for(const b of document.querySelectorAll("button"))b.onclick=()=>{state=b.dataset.state;for(const o of document.querySelectorAll("button"))o.setAttribute("aria-pressed",String(o===b));apply()};field.oninput=apply</script></html>',
  )
  fs.writeFileSync(path.join(__dirname, '../build/本轮40项.html'), doc.join('\n'))
  console.log(summary)
}
