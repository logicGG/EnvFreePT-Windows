'use strict';
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const standard = (id) => STANDARDS.find((x) => x.id === id);
const Report = (() => {
  const css = `
@page{size:A4;margin:14mm 15mm 16mm;@bottom-left{content:"EnvFreePT    /    Web 安全测评记录";font:10px sans-serif;color:#456379}@bottom-right{content:counter(page) "    /    " counter(pages);font:10px sans-serif;color:#456379}}
*{box-sizing:border-box}body{font:14px/1.67 "Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;color:#192f43;margin:0 auto;max-width:900px;padding:31px 42px;background:white;overflow-wrap:anywhere;print-color-adjust:exact;-webkit-print-color-adjust:exact}
h1,h2,h3,p{margin:0}h1{font-size:26px;line-height:1.45;margin:14px 0 5px;letter-spacing:-.6px}h2{font-size:17px;margin:22px 0 9px;break-after:avoid}h3{font-size:14px;margin-bottom:4px;break-after:avoid}header,.top,.row{display:flex;justify-content:space-between;flex-wrap:wrap;align-items:center;gap:7px}
header{border-bottom:1.5px solid #95b8b7;padding:0 0 10px;margin-bottom:12px;color:#0a675c;font-weight:650}
.mono,code{font:12px/1.6 Consolas,"Liberation Mono",monospace;overflow-wrap:anywhere;word-break:break-all}
.muted,small{color:#485d70;font-size:12.5px}.intro{border-top:3px solid #155a65;background:#eff6f7;border-radius:4px;padding:13px 15px;margin:16px 0}.intro h2{font-size:21px;margin:0 0 3px}
.intro.fail{background:#fff1eb;border-color:#b34a22}.fail{color:#9e3b19}.ok{color:#056456}.unknown,.review,.todo{color:#90520c}.intro p{color:#293f50}
.demo,.draft{padding:3px 9px;border:1px solid #b98436;color:#80490f;font-weight:600;border-radius:5px;font-size:12px}.demo{background:#fff4df}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0 17px}.stats div{border-bottom:1px solid #bac9d0;padding:0 7px 8px}.stats b{display:block;font-size:22px;line-height:1.4}
table{border-collapse:collapse;width:100%;table-layout:fixed;margin:7px 0;font-size:13px}th,td{text-align:left;padding:7px 9px;vertical-align:top;border-bottom:1px solid #d9e2e6;white-space:pre-line}
th{background:#edf3f5;font-weight:650}thead{display:table-header-group}tr{break-inside:avoid}dt,dd{margin:0}
.fact{display:grid;grid-template-columns:102px minmax(0,1fr);padding:5px 0;border-bottom:1px solid #e0e8eb;break-inside:avoid}.fact span:first-child{font-weight:600;color:#40576d}
.user{white-space:pre-wrap}.paper{break-before:page}.entry{padding:10px 0;border-top:1px solid #ccd9df;break-inside:avoid}.entry p{margin-top:4px}.entry code{font-size:12.2px}
.tag{display:inline-block;font-size:12px;font-weight:650;white-space:nowrap}.fine{margin-top:14px;padding-top:10px;border-top:1px solid #d3dfe0;color:#4e6577;font-size:12px;break-inside:avoid}
.subtitle{font-size:12px;color:#3e5e70}.sub{font-size:12px;font-weight:400}.gap{margin:6px 0}footer{margin-top:18px;color:#496177;font-size:12px}
@media print{body{font-size:12.6px;max-width:none;padding:0}h1{font-size:24px}h2{font-size:16px;margin:16px 0 7px}h3{font-size:13px}table,td,th{font-size:12px}td,th{padding:6px 7px}.entry{padding:8px 0}.entry code{font-size:11.8px}.evidence-sheet .entry{padding:7px 0;font-size:12px;line-height:1.44}.evidence-sheet .entry p{margin:2px 0}.evidence-sheet .entry h3{margin-bottom:2px}.evidence-sheet code{line-height:1.25}.evidence-sheet .entry .muted{font-size:11.5px}.decision-sheet .entry{padding:11px 0}.decision-sheet .entry p{margin-top:5px}.muted,small,.fine{font-size:11.5px}.fact{padding:4px 0}.stats b{font-size:20px}}
@media screen and (max-width:620px){body{padding:20px 13px;font-size:13px}.stats{grid-template-columns:1fr 1fr}.fact{grid-template-columns:75px minmax(0,1fr)}th,td{padding:5px;font-size:12px}.paper{margin-top:28px}}
`;
  const fact = (name, value) =>
    `<div class="fact"><span>${esc(name)}</span><span class="user">${esc(value)}</span></div>`;
  const tag = (key, text = LABELS[key]) => `<span class="tag ${key}">${esc(text)}</span>`;
  const article = (title, body) => `<div class="entry"><h3>${esc(title)}</h3>${body}</div>`;
  const standardList = (ids) => ids.map((id) => standard(id).number).join('、');
  const dataTable = (headers, rows, widths) =>
    `<table><colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((cells) => '<tr>' + cells.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('')}</tbody></table>`;
  function summary(r) {
    const a = Engine.analysis(r);
    return `<div class="intro ${a.state}"><h2>${a.conclusion}</h2><p>${a.bins.fail ? '本轮有 ' + a.bins.fail + ' 项不符合。' : ''}${a.gaps ? '尚有 ' + a.gaps + ' 项缺少充分判定。' : ''}${a.pending.length ? '有 ' + a.pending.length + ' 份材料的提示尚未处理。' : ''}${a.state === 'ok' ? '所列适用项均有人工判定和复核记录，结论仅适用于本轮样品及确认的项目判据。' : a.checked ? '复核结果仅适用于本轮列明的范围。' : '当前为内部草稿，不应作为已复核结论。'}</p></div>
   <div class="stats">${[
     ['适用且符合', a.bins.ok],
     ['不符合', a.bins.fail],
     ['待判或证据不足', a.gaps],
     ['不适用', a.bins.na],
   ]
     .map(([n, k]) => `<div><b>${k}</b>${n}</div>`)
     .join('')}</div>`;
  }
  function trackTable(r) {
    return dataTable(
      ['工作范围', '项目数', '符合', '不符合', '待核对', '不适用'],
      r.meta.tracks.map((t) => {
        const a = Engine.analysis(r).entries.filter((x) => x.track === t);
        const n = (...keys) => a.filter((x) => keys.includes(x.result)).length;
        return [TRACKS[t].name, a.length, n('ok'), n('fail'), n('unknown', 'todo'), n('na')];
      }),
      [26, 14, 13, 15, 17, 15]
    );
  }
  async function html(s, idx, redacted = false, generatedAt = now(), proof = null) {
    Engine.validate(s);
    const r = s.rounds[idx],
      m = r.meta,
      a = Engine.analysis(r),
      ret = Engine.delta(s.rounds.slice(0, idx), r);
    const stamp = esc(generatedAt.slice(0, 19)).replace('T', ' ') + ' UTC';
    const code = redacted ? '脱敏汇总' : m.code;
    const v = `第 ${idx + 1} 轮 · ${a.checked ? '有复核记录' : '草稿'}`;
    const header = (label) =>
      `<header><span>EnvFreePT　/　${label}</span><span class="sub">${esc(code)}　 ·　 ${v}</span>${s.demo ? '<span class="demo">虚构样例 · 不可用于实际交付</span>' : ''}</header>`;
    const title = redacted ? 'Web 安全测评汇总' : m.name + ' · Web 安全测评记录';
    let body =
      header('测评摘要') +
      '<h1>' +
      esc(title) +
      '</h1><p class="subtitle">' +
      esc(redacted ? '已移除用户录入内容、文件指纹和证据正文。' : m.version + '　·　' + m.env) +
      '　 ·　 生成于 ' +
      stamp +
      '</p>' +
      summary(r);
    if (!redacted) {
      body +=
        '<h2>样品与测评边界</h2>' +
        fact('测评期间', m.start + ' 至 ' + m.end) +
        fact('授权依据', m.authority) +
        fact('范围', m.scope) +
        fact('排除与限制', m.exclusions) +
        fact('项目判据', m.basis);
    }
    body += '<h2>分项覆盖</h2>' + trackTable(r);
    if (!redacted)
      body +=
        '<h2>评审记录</h2>' +
        fact('测评人', m.assessor) +
        (r.review
          ? fact('复核人', r.review.by + '　 /　' + r.review.at.slice(0, 19).replace('T', ' ') + ' UTC') +
            fact('复核意见', r.review.note)
          : '<p>尚无独立复核记录。</p>');
    body +=
      '<p class="fine">本记录根据登记的材料和人工判据形成。工作台未连接被测系统，不代替现场验证、正式等保测评、认证或资质报告。未发现问题不能证明系统不存在风险。复核姓名及意见未经身份认证，不具备电子签名效力。</p>';
    if (!redacted) {
      const group = Math.ceil(a.count / Math.ceil(a.count / 6));
      for (const [pos, c] of a.entries.entries()) {
        if (pos % group === 0)
          body +=
            (pos ? '</section>' : '') +
            '<section class="paper decision-sheet">' +
            header('判定与整改') +
            '<h2>逐项判定　' +
            (pos + 1) +
            '–' +
            Math.min(pos + group, a.count) +
            ' / ' +
            a.count +
            '</h2>';
        const d = c.decision;
        body += `<div class="entry"><div class="row"><h3>${esc(c.id)}　${esc(c.title)}</h3>${tag(c.result)}</div>
       <p class="muted">判据　${esc(c.criterion)}</p>
       ${d ? `<p class="user">${esc(d.note)}</p><p class="muted">依据　${esc(d.basis || '待确认')}${d.refs.length ? '　·　' + esc(standardList(d.refs)) : ''}　 |　 证据　${esc(d.eids.join('、') || '未关联')}</p>` : '<p class="muted">尚未登记判定及证据。</p>'}
       ${d?.result === 'fail' ? `<p class="fail user">整改优先级　${esc(d.priority)}　 /　 ${esc(d.owner)}　 /　 ${esc(d.due)}<br>${esc(d.fix)}</p>` : ''}</div>`;
      }
      body +=
        '</section><section class="paper evidence-sheet">' +
        header('材料与核对') +
        '<h2>证据索引　' +
        r.evidence.length +
        ' 份</h2><p class="muted">SHA-256 指纹可供原始材料持有人独立比对。原件需另行保管，本记录不包含文件原文。</p>';
      for (const e of r.evidence) {
        const linked = r.decisions.filter((d) => d.eids.includes(e.id)).map((d) => d.id);
        const decision = Engine.evidenceStatus(r, e);
        body += article(
          e.id + '　' + e.title,
          `<p class="muted">${esc(e.kind)}　 /　 ${esc(e.source)}　 /　 ${esc(e.date)}　 /　 ${e.bytes} 字节</p>
       <p>${esc(e.summary)}</p>${e.alerts.length || Engine.linkedFail(r, e.id).length ? '<p class="fail">' + esc([...e.alerts, decision].join(' ')) + '</p>' : ''}
       <p class="muted">关联检查　${esc(linked.join('、') || '未直接引用')}</p><code>${e.sha256}</code>`
        );
      }
      if (!r.evidence.length) body += '<p>未登记任何材料。</p>';
      body += '</section><section class="paper">' + header('复测与依据') + '<h2>问题跟踪</h2>';
      if (ret.length)
        body += dataTable(
          ['上轮问题', '本轮处理', '本轮佐证'],
          ret.map((x) => [
            esc(x.id + ' ' + x.title),
            esc(x.state),
            esc(Engine.row(r, x.id)?.eids.join('、') || '无'),
          ]),
          [44, 28, 28]
        );
      else body += '<p>没有需要从上一轮转入的问题。</p>';
      body +=
        '<h2>轮次记录</h2>' +
        dataTable(
          ['轮次与版本', '测评期', '记录结论', '复核'],
          s.rounds
            .slice(0, idx + 1)
            .map((round, i) => [
              i + 1 + ' / ' + esc(round.meta.version),
              esc(round.meta.start + ' 至 ' + round.meta.end),
              esc(Engine.analysis(round).conclusion),
              esc(round.review?.by || '无'),
            ]),
          [19, 33, 27, 21]
        );
      body +=
        '<h2>项目选用的参考标准</h2><p class="muted">下表只列题录。关联栏指人工选择的参考关系，具体条款需查阅逐项依据和正式文本。未关联表示项目尚未将该标准映射到单项，不能推断已覆盖全文。</p>';
      if (m.standards.length)
        body += dataTable(
          ['标准编号', '名称', '人工关联项'],
          m.standards.map((id) => [
            esc(standard(id).number),
            esc(standard(id).name),
            esc(
              r.decisions
                .filter((d) => d.refs.includes(id))
                .map((d) => d.id)
                .join('、') || '未关联'
            ),
          ]),
          [27, 46, 27]
        );
      else body += '<p>本轮按项目自定判据记录，未选用国标题录。</p>';
      body +=
        '<h2>结论规则与限制</h2><p>已记录的不符合项优先保留，证据不足单独列出。所有适用项均有证据、所有提示均被处置且有不同姓名的复核记录，才能给出范围内符合。处置优先级由项目人员填写，并非国家标准定级。</p>';
      body +=
        '<p class="fine">本轮 JSON 记录的 SHA-256 供复核内容一致性使用，不能证明报告来源。<br><code>' +
        (await Engine.hash(JSON.stringify(r))) +
        '</code></p>';
      if (proof)
        body += '<p class="fine">历次记录 SHA-256　<code>' + esc(proof.historyDigest) + '</code></p>';
      body += '</section>';
    } else {
      body +=
        '<h2>披露范围</h2><p>仅展示工作方向、统计与状态。此汇总不含具体系统、标准选择、意见或证据内容，不适合单独作为验收依据。</p>';
    }
    body +=
      '<footer>EnvFreePT　' +
      VERSION +
      '　 /　 规则集 ' +
      RULESET +
      '　 /　 ' +
      v +
      (s.demo ? '　 /　 演示数据' : '') +
      '</footer>';
    return (
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>' +
      esc(title) +
      '</title><style>' +
      css +
      '</style></head><body>' +
      body +
      '</body></html>'
    );
  }
  return { html, summary, trackTable };
})();
