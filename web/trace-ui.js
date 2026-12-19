'use strict';
function traceView({ head, btn, ico, options, sectionTop, badge, tagResult, empty }) {
  let screen = 'matrix',
    term = '',
    kind = 'all',
    ref = '',
    snapshot = null;
  function reset() {
    screen = 'matrix';
    term = '';
    kind = 'all';
    ref = '';
    snapshot = null;
  }
  const item = (id, action = 'decision') => btn(action, id, '', 'record-link', id);
  const links = (ids, action) => ids.map((id) => item(id, action)).join('') || '<small>未关联</small>';
  function table(t) {
    const list = t.rows.filter((row) => Trace.matches(row, term, kind, ref));
    const header = `<div class="matrix-count" role="status">显示 ${list.length} / ${t.rows.length} 项　·　选择编号可查看原记录</div>`;
    if (!list.length) return header + empty('没有匹配的判据', '请调整关键字或筛选条件。');
    return (
      header +
      `<div class="trace-heading"><span>检查项</span><span>根据实际填写的依据</span><span>本轮证据</span><span>状态</span></div>` +
      list
        .map(
          (q) => `<article class="trace-row">
        <div><button class="trace-title" data-act="decision" data-arg="${q.id}"><code>${q.id}</code>${esc(q.title)}</button></div>
        <div class="trace-basis"><p>${esc(q.basis || '尚未填写实际依据')}</p>
        <small>${q.refs.length ? '人工关联　' + esc(Trace.titles(q.refs)) : '尚未关联国标'}</small></div>
        <div class="trace-links">${links(q.eids, 'detail')}</div>
        <div>${tagResult(q.result)}${q.hasPending ? '<small>材料待核</small>' : ''}</div>
      </article>`
        )
        .join('')
    );
  }
  function matrix(t) {
    return `<div class="trace-filter">
      <label class="trace-search">${ico('search', 16)}<input id="trace-search" type="search" maxlength="150" aria-label="检索判据与材料" placeholder="搜索判据、条款、材料或责任人" value="${esc(term)}"></label>
      <select id="trace-ref" aria-label="选择主题或引用标准">${options([['', '所有参考标准'], ...t.standards.map((s) => [s.id, s.number])], ref)}</select>
      <select id="trace-kind" aria-label="筛选判据">${options(
        [
          ['all', '全部判据'],
          ['gap', '未判或证据不足'],
          ['alert', '引用待核材料'],
          ['fail', '不符合'],
          ['na', '不适用'],
          ['used', '已关联国标'],
          ['unlinked', '未关联国标'],
        ],
        kind
      )}</select></div>
      <div id="trace-results">${table(t)}</div>`;
  }
  function subjects(t) {
    if (!t.standards.length) return empty('未选择国标题录', '可在判据对照中查看项目自定依据。');
    return (
      `<p class="mini trace-tip">主题建议来自判据模板。人工关联来自实际填写的判定。两者均不能说明条款覆盖率。</p>` +
      t.standards
        .map(
          (
            z
          ) => `<article class="trace-subject"><div><code>${z.number}</code><h3>${esc(z.name)}</h3><small>${esc(z.use)}</small></div>
       <div><small>主题建议</small><div class="trace-links">${links(z.planned)}</div></div>
       <div><small>人工关联</small><div class="trace-links">${links(z.used)}</div></div></article>`
        )
        .join('')
    );
  }
  function materials(t) {
    const list = [...t.evidence].sort((a, b) => Number(b.pending) - Number(a.pending));
    return (
      `<p class="mini trace-tip">优先列出有待处置提示的材料。第二列和第三列分别表示判据直接引用，以及独立佐证与成对判据的关系。</p>` +
      (list
        .map(
          (
            e
          ) => `<article class="trace-subject"><div>${item(e.id, 'detail')}<h3>${esc(e.title)}</h3>${e.pending ? badge('提示待核', 'unknown') : ''}<small>${esc(e.kind)}</small></div>
        <div><small>关联判据</small><div class="trace-links">${links(e.links)}</div></div>
        <div><small>引用此材料的其他记录</small><div class="trace-links">${links(e.usedBy, 'detail')}</div></div></article>`
        )
        .join('') || empty('本轮还没有材料', '在证据工具中登记材料后即可查看。'))
    );
  }
  function timeline(t) {
    return (
      `<p class="mini trace-tip">截至所选轮次结束日 ${esc(t.asOf)}。同一检查项关闭后再次出现偏差，将作为新问题单独跟踪。</p>` +
      (t.issues
        .map(
          (
            q
          ) => `<article class="trace-subject"><div><code>${q.key}</code><h3>${esc(q.title)}</h3><small>${esc(q.owner)}　·　${q.due}</small></div>
        <div><small>首次发现 R${q.opened}　·　末次不符合 R${q.lastFailed}</small><p>${esc(q.fix)}</p></div>
        <div>${badge(q.state, q.closed ? 'ok' : 'unknown')}${q.overdue ? badge('已逾期', 'fail') : ''}<small>${q.closed ? '关闭于 R' + q.closed : '尚未关闭'}</small><small>${esc(q.eids.join('、'))}</small></div></article>`
        )
        .join('') || empty('尚未记录不符合项', '请继续核对未判事项和材料缺口。'))
    );
  }
  const tabs = [
    ['matrix', '判据与证据'],
    ['subjects', '标准选用'],
    ['materials', '材料引用'],
    ['timeline', '历次问题'],
  ];
  function render(project, idx) {
    const t = Trace.derive(project, idx);
    snapshot = t;
    const { summary: s } = t;
    return (
      head(
        '依据对照',
        '按所选轮次追溯判据、材料、国标关联及历次问题。',
        (t.rows.some((q) => q.gap) || t.evidence.some((e) => e.pending)
          ? btn('request-sheet', '补证清单', 'list')
          : '') + btn('trace-export', '导出对照底稿', 'down', 'primary')
      ) +
      `<div class="trace-strip">${[
        ['人工关联的标准', s.used + ' / ' + t.standards.length],
        ['未被引用的材料', s.unused + ' 份'],
        ['未关闭问题', s.open + ' 项'],
        ['轮次结束时已逾期', s.overdue + ' 项'],
      ]
        .map(([label, v]) => `<div><small>${label}</small><strong>${v}</strong></div>`)
        .join('')}</div>
      <div class="panel spaced trace-panel">
      <div class="tabs">${tabs.map(([id, name]) => `<button type="button" data-act="trace-tab" data-arg="${id}" aria-pressed="${screen === id}">${name}</button>`).join('')}</div>
      ${{ matrix, subjects, materials, timeline }[screen](t)}</div>`
    );
  }
  function filter(el) {
    const results = document.getElementById('trace-results');
    if (!snapshot || !results) return;
    if (el.id === 'trace-search') term = el.value;
    else if (el.id === 'trace-kind') kind = el.value;
    else if (el.id === 'trace-ref') ref = el.value;
    else return;
    results.innerHTML = table(snapshot);
  }
  return {
    render,
    filter,
    reset,
    tab: (id) => {
      if (tabs.some(([key]) => key === id)) screen = id;
    },
  };
}
