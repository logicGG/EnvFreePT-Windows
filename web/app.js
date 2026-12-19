'use strict';
(async () => {
  const $ = (id) => document.getElementById(id);
  const root = $('shell'),
    dlg = $('dialog');
  const bits = {
    search: 'M21 21l-5.4-5.4M17.5 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
    home: 'M3 3h7v8H3zM14 3h7v4h-7zM3 15h7v6H3zM14 11h7v10h-7z',
    scope: 'M6 4H4v17h16V4h-2M8 3h8v4H8zM8 12h8M8 16h5',
    file: 'M5 2h9l5 5v15H5zM14 2v6h5M8 13h8M8 17h5',
    archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
    check: 'M3 6l2 2 4-5M12 6h9M3 14l2 2 4-5M12 14h9M12 20h9',
    repeat: 'M19 3v5h-5M5 21v-5h5M19 8a8 8 0 0 0-15 2m1 6a8 8 0 0 0 15-2',
    book: 'M12 6C9 4 6 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2v15',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.83Q12 12.2 12 14m0 3h.01',
    plus: 'M12 5v14M5 12h14',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    open: 'M3 18V5h6l2 3h10v3M3 19l3-8h16l-3 8z',
    down: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    upload: 'M12 16V3M6 9l6-6 6 6M3 16v5h18v-5',
    close: 'M6 6l12 12M18 6 6 18',
    edit: 'M5 15 16 4l4 4L9 19l-5 1zM14 6l4 4',
    lock: 'M6 10h12a2 2 0 0 1 2 2v8H4v-8a2 2 0 0 1 2-2M8 10V7a4 4 0 1 1 8 0v3m-4 5v1',
    shield: 'M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6zM8 12l3 3 5-6',
    layers: 'M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
    sliders: 'M4 6h6m4 0h6M4 12h10m4 0h2M4 18h2m4 0h10M10 4h4v4h-4zM14 10h4v4h-4zM6 16h4v4H6z',
    window: 'M3 4h18v16H3zM3 9h18M6 6.5h.1m3 0h.1',
    code: 'M7 6l-5 6 5 6M17 6l5 6-5 6M14 4 10 20',
    report: 'M5 2h10l4 4v16H5zM9 17v-4m3 4V8m3 9v-6',
    time: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18m0 4v5l4 2',
    flag: 'M5 21V4c5-4 9 3 15-1v10c-6 4-10-3-15 1',
    chev: 'M9 5l7 7-7 7',
    warning: 'M12 3 2 21h20zM12 9v5m0 3h.01',
    tick: 'M5 12l5 5L20 6',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
    box: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10',
  };
  const ico = (id, size = 18) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${bits[id] || bits.file}"/></svg>`;
  const navs = {
    overview: ['home', '项目总览'],
    plan: ['scope', '范围与依据'],
    evidence: ['archive', '证据工具'],
    checks: ['check', '逐项判定'],
    trace: ['layers', '依据对照'],
    follow: ['repeat', '整改复测'],
    report: ['report', '复核报告'],
    standards: ['book', '标准目录'],
    guide: ['help', '使用说明'],
  };
  const groups = Object.keys(navs);
  const badge = (text, style = 'neutral') => `<span class="pill ${style}">${esc(text)}</span>`;
  const btn = (act, label, icon = '', style = '', arg = '') =>
    `<button type="button" data-act="${act}" data-arg="${esc(arg)}" class="btn ${style}">${icon ? ico(icon, 16) : ''}${esc(label)}</button>`;
  const jump = (where, label) => btn('nav', label, 'chev', 'text-btn tail', where);
  const alert = (content, kind = 'info') =>
    `<div class="notice ${kind}">${ico(kind === 'info' ? 'shield' : 'warning', 17)}<div>${content}</div></div>`;
  const empty = (msg, detail, action = '') =>
    `<div class="empty">${ico('layers', 28)}<h3>${esc(msg)}</h3><p>${esc(detail)}</p>${action}</div>`;
  const chip = (text, color = '') => `<span class="chip ${color}">${esc(text)}</span>`;
  const field = (label, name, value = '', opt = {}) => {
    const {
      type = 'text',
      required = true,
      placeholder = '',
      hint = '',
      rows = 2,
      max = 150,
      lock = false,
      wide = false,
    } = opt;
    const attrs = `name="${name}" id="field-${name}" ${required ? 'required' : ''} ${lock ? 'readonly' : ''} maxlength="${max}" placeholder="${esc(placeholder)}"`;
    const input =
      type === 'area'
        ? `<textarea ${attrs} rows="${rows}">${esc(value)}</textarea>`
        : `<input ${attrs} type="${type}" value="${esc(value)}">`;
    return `<label class="field ${wide ? 'wide' : ''}"><span>${esc(label)}${required && !lock ? '<i> *</i>' : ''}</span>${input}${hint ? '<small>' + esc(hint) + '</small>' : ''}</label>`;
  };
  const area = (label, name, value = '', opt = {}) =>
    field(label, name, value, { type: 'area', max: 1200, wide: true, ...opt });
  const options = (pairs, val) =>
    pairs
      .map(([k, n]) => `<option value="${esc(k)}" ${k === val ? 'selected' : ''}>${esc(n)}</option>`)
      .join('');
  const choose = (label, name, pairs, val, opts = {}) =>
    `<label class="field ${opts.wide ? 'wide' : ''}"><span>${esc(label)}</span><select name="${name}" id="field-${name}" required>${options(pairs, val)}</select></label>`;
  const check = (name, key, title, desc, on = false, disabled = false) =>
    `<label class="choice"><input type="checkbox" name="${name}" value="${esc(key)}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span><b>${esc(title)}</b>${desc ? '<small>' + esc(desc) + '</small>' : ''}</span></label>`;
  const kv = (k, v) => `<div class="kv"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`;
  const tagResult = (k) => badge(LABELS[k], k);
  const fsize = (b) =>
    b >= 1048576 ? (b / 1048576).toFixed(2) + ' MiB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KiB' : b + ' B';
  const tname = (t) => (t === 'ALL' ? '通用' : TRACKS[t].name);
  const niceTime = (iso) => iso.slice(0, 16).replace('T', ' ') + ' UTC';
  const dateStamp = () => now().slice(0, 19).replaceAll(/[:T]/g, '-');
  const plain = (fd, k) => String(fd.get(k) ?? '').trim();
  let project,
    idx = 0,
    view = 'overview',
    filter = 'all',
    resultFilter = 'all',
    dirty = false,
    submitting = false,
    notifyTimer,
    modalHandler;
  const current = () => project.rounds[idx];
  const editable = () => idx === project.rounds.length - 1 && !current().review;
  const prev = () => project.rounds[idx - 1];
  function notify(message, error = false) {
    clearTimeout(notifyTimer);
    const n = $('toast');
    n.textContent = message;
    n.hidden = false;
    n.className = error ? 'bad' : '';
    notifyTimer = setTimeout(() => (n.hidden = true), error ? 6700 : 3500);
  }
  function errorMessage(e) {
    const message = e instanceof Error ? e.message : String(e);
    if (dlg.open && $('form-error')) {
      $('form-error').textContent = message;
      $('form-error').hidden = false;
      $('form-error').scrollIntoView({ block: 'nearest' });
    } else notify(message, true);
  }
  function modal(title, body, save, handler, size = '') {
    dlg.className = size;
    modalHandler = handler;
    dlg.innerHTML = `<form id="modal-form" autocomplete="off"><div class="modal-head"><h2 id="dialog-title">${esc(title)}</h2><button type="button" data-act="close" class="square" aria-label="关闭">${ico('close')}</button></div><div class="modal-body">${body}</div><div class="modal-footer"><p id="form-error" role="alert" hidden></p><div class="actions">${btn('close', save ? '取消' : '关闭')}${save ? `<button type="submit" class="btn primary">${esc(save)}</button>` : ''}</div></div></form>`;
    if (!dlg.open) dlg.showModal();
    dlg.querySelector('.modal-body').scrollTop = 0;
  }
  function saveFile(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function saveDialog() {
    modal(
      '导出完整工作档案',
      `<p class="muted">包含所有轮次、依据、材料摘要、人员和工作记录，不包含原始证据文件。</p>
 ${choose(
   '保存方式',
   'saveType',
   [
     ['protected', '口令加密 · 推荐'],
     ['plain', '普通 JSON · 明文'],
   ],
   'protected',
   { wide: true }
 )}
 <fieldset class="fields" id="vault-fields">
 ${password('新口令', 'password') + password('确认口令', 'confirmPassword')}
 <p class="wide mini">至少 12 个字符，建议使用唯一的长口令。仅在本机处理，没有口令找回功能。请将口令和文件分开保管。</p></fieldset>
 <div id="plain-warning" hidden>${alert('普通档案为明文。请保存到获准位置，不要直接对外分享。', 'warn')}</div>`,
      '保存到文件',
      async (fd) => {
        const encrypted = plain(fd, 'saveType') === 'protected';
        if (encrypted) Engine.assert(fd.get('password') === fd.get('confirmPassword'), '两次口令不一致');
        await exportCase(encrypted ? String(fd.get('password')) : null);
      }
    );
  }
  function password(label, name, existing = false) {
    return `<label class="field wide"><span>${esc(label)}</span><input name="${name}" id="field-${name}" type="password" maxlength="256" autocomplete="${existing ? 'off' : 'new-password'}" required></label>`;
  }
  function unlockDialog(packet) {
    modal(
      '打开加密工作档案',
      `<p class="muted">仅在本地解密。档案完整性验证通过后才会加载。</p>${password('档案口令', 'password', true)}`,
      '解密并打开',
      async (fd) => {
        const opened = await Vault.open(packet, String(fd.get('password')));
        if (canReplace()) {
          setCase(opened);
          notify('档案已在本机解密并加载。复核人身份仍需独立确认。');
        }
      }
    );
  }
  async function exportCase(passwordValue) {
    const snapshot = project;
    const bundle =
      passwordValue !== null ? await Vault.save(snapshot, passwordValue) : await Engine.seal(snapshot);
    saveFile(
      'EnvFreePT-R' +
        snapshot.rounds.length +
        '-' +
        dateStamp() +
        (passwordValue !== null ? '.locked.eft.json' : '.eft.json'),
      bundle,
      'application/json;charset=utf-8'
    );
    if (snapshot === project) dirty = false;
    updateSave();
    notify(
      passwordValue !== null
        ? '已请求下载加密档案。请确认文件可重新打开。'
        : '已请求下载明文档案，请核对并妥善保管。'
    );
  }
  function updateSave() {
    const n = $('dirty');
    if (n) {
      n.hidden = !dirty;
      n.textContent = dirty ? '有未导出改动' : '';
    }
  }
  const desk = workspaceTools({
    modal,
    btn,
    alert,
    notify,
    password,
    state: () => ({ project, idx }),
    saveFile,
    dateStamp,
  });
  function setCase(s, mark = false, sameProject = false) {
    Engine.payloadForExport(s);
    if (!sameProject) desk.reset();
    matrix.reset();
    project = s;
    if (sameProject) desk.changed(s);
    idx = s.rounds.length - 1;
    dirty = mark;
    view = 'overview';
    filter = 'all';
    resultFilter = 'all';
    render(true);
  }
  function mutate(change) {
    Engine.assert(editable(), '该轮次已经锁定');
    const copy = COPY(project),
      r = copy.rounds[idx];
    change(r, copy);
    Engine.payloadForExport(copy);
    project = copy;
    dirty = true;
    desk.changed(copy);
    render();
  }
  const canReplace = () =>
    !dirty || window.confirm('当前档案有尚未导出的改动。确认放弃这些改动并切换项目吗？');
  function navigate(to, track = 'all') {
    if (view !== to) matrix.reset();
    view = to;
    filter = track;
    resultFilter = 'all';
    render(true);
  }
  const sectionTop = (title, info = '', action = '') =>
    `<div class="section-top"><div><h2>${esc(title)}</h2>${info ? '<p>' + esc(info) + '</p>' : ''}</div>${action}</div>`;
  const head = (title, desc, action = '') =>
    `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div><div class="actions">${action}</div></div>`;
  const matrix = traceView({ head, btn, ico, options, sectionTop, badge, tagResult, empty });
  const statusTitle = (r) => (r.review ? '已复核' : Engine.analysis(r).ready ? '待复核' : '测评中');
  function rail() {
    const links = groups
      .map(
        (id, i) =>
          `${id === 'standards' ? '<div class="rail-label">资料</div>' : ''}<button data-act="nav" data-arg="${id}" class="rail-link ${view === id ? 'active' : ''}" ${view === id ? 'aria-current="page"' : ''}>${ico(navs[id][0], 19)}${navs[id][1]}${id === 'standards' ? '<small>' + STANDARDS.length + '</small>' : ''}</button>`
      )
      .join('');
    return `<aside><div class="brand"><svg width="36" height="38" viewBox="0 0 36 38" aria-hidden="true"><path d="M18 2 33 9v9c0 9-9 15-15 18C12 33 3 27 3 18V9z" fill="#1ba88c"/><path d="M18 2v34C12 33 3 27 3 18V9z" fill="#2fc6a4"/><path d="m10 18 5 5 11-12" stroke="white" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><div>EnvFreePT<span>Web 安全测评</span></div></div>
 <div class="rail-label">项目工作区</div><nav>${links}</nav><div class="rail-bottom"><div>${ico('lock', 15)}本机处理</div><small>v${VERSION}</small></div></aside>`;
  }
  function render(goTop = false) {
    const r = current(),
      a = Engine.analysis(r);
    const switcher =
      project.rounds.length > 1
        ? `<select id="round-selector" aria-label="选择测评轮次">${options(
            project.rounds.map((x, i) => [String(i), '第 ' + (i + 1) + ' 轮 · ' + x.meta.version]),
            String(idx)
          )}</select>`
        : badge('第 1 轮', 'plain');
    const content = {
      overview,
      plan,
      evidence,
      checks,
      trace: () => matrix.render(project, idx),
      follow,
      report,
      standards,
      guide,
    }[view](r, a);
    root.innerHTML = `${rail()}<div class="main"><header class="topbar">
 <div class="top-left"><select id="mobile-nav" aria-label="工作区导航">${options(
   groups.map((k) => [k, navs[k][1]]),
   view
 )}</select><span class="crumb">测评工作台 ${ico('chev', 14)} <strong>${navs[view][1]}</strong></span>${project.demo ? badge('虚构演示', 'demo') : ''}</div>
 <div class="actions"><small class="unsaved" id="dirty"></small>${btn('new', '新建项目', 'plus', 'flat')}${btn('open', '打开档案', 'open', 'flat')}${btn('save', '导出档案', 'down', 'primary')}</div></header>
 <main><div class="context"><div class="context-title">${view !== 'overview' ? '<strong>' + esc(r.meta.name) + '</strong>' : ''} <code>${esc(r.meta.code)}</code>${switcher}${badge(statusTitle(r), r.review ? 'ok' : 'neutral')}</div><div class="storage"><small>${project.demo ? '示例材料仅供试用，正式工作请新建项目。' : '离开前请导出完整档案。'}</small><button id="backup-chip" data-act="backup" aria-label="管理加密恢复副本">${ico('lock', 14)}<span aria-live="polite">加密备份</span></button></div></div>
 ${!editable() && view !== 'overview' && view !== 'guide' && view !== 'standards' ? '<div class="read-only">' + ico('lock', 14) + ' 本轮已复核锁定。后续材料请登记到新一轮。</div>' : ''}
 ${content}</main></div>`;
    updateSave();
    desk.status();
    if (goTop) window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function metric(label, value, sub, icon, accent = '') {
    return `<div class="metric ${accent}"><div class="metric-head"><span>${label}</span>${ico(icon, 19)}</div><strong>${value}</strong><small>${esc(sub)}</small></div>`;
  }
  function trackProgress(r, a) {
    return r.meta.tracks
      .map((t) => {
        const entries = a.entries.filter((q) => q.track === t),
          n = entries.length;
        const ok = entries.filter((q) => q.result === 'ok').length,
          fail = entries.filter((q) => q.result === 'fail').length,
          na = entries.filter((q) => q.result === 'na').length;
        const done = ok + fail + na;
        return `<button class="flow-row" data-act="track" data-arg="${t}"><div class="track-icon">${ico(TRACKS[t].icon, 20)}</div>
   <div class="grow"><div class="between"><b>${TRACKS[t].name}</b><span class="count">${done} / ${n} 项已判定</span></div>
   <div class="bar"><i style="width:${(100 * ok) / n}%"></i><i class="red" style="width:${(100 * fail) / n}%"></i><i class="slate" style="width:${(100 * na) / n}%"></i></div>
   <div class="track-note">${ok} 符合　${fail} 不符合　${n - done} 待核对${na ? '　' + na + ' 不适用' : ''}</div></div>${ico('chev', 16)}</button>`;
      })
      .join('');
  }
  function overview(r, a) {
    const m = r.meta,
      issues = a.entries.filter((d) => d.result === 'fail'),
      action =
        !editable() || a.ready
          ? btn('nav', '复核与报告', 'arrow', 'primary tail', 'report')
          : r.evidence.length
            ? btn('nav', '继续判定', 'arrow', 'primary tail', 'checks')
            : btn('add-evidence', '登记证据', 'plus', 'primary');
    const needs = issues
      .slice(0, 2)
      .map(
        (x) =>
          `<button class="issue" data-act="decision" data-arg="${x.id}"><div class="between">${badge(x.decision.priority + '优先级', 'fail')}<code>${x.id}</code></div><h3>${esc(x.title)}</h3><p>${esc(x.decision.note)}</p><small>${esc(x.decision.owner)} · ${esc(x.decision.due)} 前</small></button>`
      )
      .join('');
    const activities = r.events
      .slice(-4)
      .reverse()
      .map((e) => `<div class="log"><i></i><span>${esc(e.text)}</span><time>${niceTime(e.at)}</time></div>`)
      .join('');
    return `<div class="page-head"><div><div class="inline"><h1>${esc(m.name)}</h1>${chip(m.version, 'version')}</div><p>${esc(m.env)}　 ·　 ${esc(m.start)} 至 ${esc(m.end)}</p></div><div class="actions">${action}</div></div>
 <div class="metrics">${metric('判定进度', a.done + '<em> / ' + a.count + '</em>', a.gaps ? '尚有 ' + a.gaps + ' 项需核对' : '全部检查项已有判定', 'check')}
 ${metric('证据材料', r.evidence.length, a.pending.length ? '待核实提示 ' + a.pending.length + ' 份' : '原件由项目组另行保管', 'archive')}
 ${metric('不符合项', a.bins.fail, issues.length ? '高优先级 ' + issues.filter((x) => x.decision.priority === '高').length + ' 项' : '仅统计已有证据的判定', 'flag', issues.length ? 'danger' : '')}
 ${metric('参考标准', m.standards.length, '可在依据对照中查看引用', 'book')}</div>
 <div class="dashboard"><div class="panel">${sectionTop('各方向进度', '', jump('checks', '逐项查看'))}${trackProgress(r, a)}</div>
 <div class="panel focus">${sectionTop('当前结论', '', badge(r.review ? '复核记录' : '草稿', r.review ? 'ok' : 'neutral'))}
 <div class="outlook ${a.state}">${ico(a.state === 'ok' ? 'shield' : a.state === 'review' ? 'time' : 'warning', 22)}<strong>${a.conclusion}</strong></div>
 ${needs || `<p class="summary-copy">${a.checked ? '本轮记录已锁定，结论仅限项目列明的核查范围。' : a.ready ? '本轮材料已完成初步判定，需要另一位复核人确认。' : '请登记脱敏材料并补充逐项判定。未判项目不会计为符合。'}</p>`}
 ${a.pending.length ? jump('evidence', '核实 ' + a.pending.length + ' 份材料中的提示') : jump('follow', '查看整改与复测')}</div></div>
 <div class="dashboard bottom"><div class="panel">${sectionTop('最近记录', '', jump('follow', '全部记录'))}${activities || '<p class="muted">本轮暂无新记录</p>'}</div>
 <div class="panel">${sectionTop('项目边界', '', jump('plan', '查看'))}<p class="summary-copy">${esc(m.scope)}</p><p class="mini">测评人　${esc(m.assessor)}</p></div></div>`;
  }

  function plan(r) {
    const m = r.meta;
    return (
      head(
        '范围与依据',
        '样品、授权、准则和工作方向共同限定本轮结论。',
        editable() ? btn('edit-meta', '编辑范围', 'edit', 'primary') : ''
      ) +
      `<div class="panel template-panel"><div><b>复用检查计划</b><p class="mini">仅复用工作方向、题录和自定义判据。导出前请检查自定义文字。</p></div><div class="actions">${btn('profiles', '内置方案', 'layers', 'primary')}${btn('from-plan', '用模板新建', 'open')}${btn('export-plan', '导出模板', 'down')}</div></div>
 <div class="split"><div class="panel">${sectionTop('样品登记')}<dl>${kv('项目编号', m.code) + kv('系统名称', m.name) + kv('版本标识', m.version) + kv('测评环境', m.env) + kv('测评人', m.assessor) + kv('测评时间', m.start + ' 至 ' + m.end) + kv('授权依据', m.authority)}</dl></div>
 <div class="panel">${sectionTop('确认的边界')}<dl>${kv('测评范围', m.scope) + kv('排除与限制', m.exclusions) + kv('判断依据', m.basis)}</dl><div class="chips">${m.tracks.map((t) => chip(tname(t))).join('')}</div></div></div>
 <div class="panel spaced">${sectionTop('参考标准', '勾选题录不会自动确认条款。具体条款在逐项判定时登记。', jump('standards', '全部国标'))}
 ${
   m.standards
     .map((id) => {
       const z = standard(id);
       return `<div class="std-row"><code>${z.number}</code><span>${esc(z.name)}</span>${chip('人工关联 ' + r.decisions.filter((d) => d.refs.includes(id)).length + ' 项')}</div>`;
     })
     .join('') || '<p class="muted">仅按项目自定判据记录。</p>'
 }</div>
 <div class="panel spaced">${sectionTop('检查计划', '以下为项目核对项。请根据正式文本和合同补充专项判据。', editable() && idx === 0 ? btn('custom', '补充检查项', 'plus') : '')}
 ${r.items.map((c) => `<details class="plain-details"><summary><code>${c.id}</code><strong>${esc(c.title)}</strong>${chip(c.optional ? '按需适用' : '必查')}</summary><div>${esc(c.criterion)}<p class="mini">建议材料　${esc(c.hint)}</p></div></details>`).join('')}</div>`
    );
  }
  function evidence(r, a) {
    const tools = [
      ['sliders', '基线对照', '比对项目导出值与批准值'],
      ['window', '黑盒记录', '核对计划覆盖与待确认项'],
      ['code', 'SARIF 摘要', '统计审查结果及运行状态'],
      ['layers', '组件清单', '检查 SPDX 与 CycloneDX 字段'],
      ['shield', '文件指纹', '计算 SHA-256，核对原件'],
    ];
    const sorted = [...r.evidence].sort(
      (x, y) => Number(a.pending.includes(y)) - Number(a.pending.includes(x))
    );
    return (
      head(
        '证据工具',
        '仅处理选中的本地材料。登记摘要与指纹，不复制原件。',
        editable()
          ? (r.meta.tracks.includes('BL') ? btn('pair', '双文件基线核对', 'sliders') : '') +
              btn('add-evidence', '登记证据', 'plus', 'primary')
          : ''
      ) +
      `<div class="toolbox">${tools.map(([icon, name, d], i) => `<button type="button" class="tool" data-act="tool" data-arg="${i}">${ico(icon, 21)}<strong>${name}</strong><small>${d}</small></button>`).join('')}</div>
 <div class="panel spaced">${sectionTop('材料索引 · ' + r.evidence.length, '点击条目可查看指纹、关联检查与提示。“依据对照”可追溯材料引用。', `<div class="actions">${r.evidence.length ? btn('originals', '批量核对原件', 'shield') : ''}${btn('sample-files', '材料格式', 'book', 'flat')}</div>`)}
 ${a.pending.length ? alert('还有 ' + a.pending.length + ' 份材料存在未处置的提示。请关联到不符合项，或用独立材料说明处置依据。', 'warn') : ''}
 ${
   sorted
     .map((e) => {
       const n = r.decisions.filter((d) => d.eids.includes(e.id)).length;
       return `<button class="list-row evidence-row" data-act="detail" data-arg="${e.id}"><span class="icon-square">${ico('file', 20)}</span><div class="grow"><div class="inline"><code>${e.id}</code><b>${esc(e.title)}</b></div><small>${esc(tname(e.track))}　 ·　${esc(e.kind)}　 ·　 ${fsize(e.bytes)}　 ·　 ${e.date}</small></div><div class="e-meta"><code>${e.sha256.slice(0, 12)}…</code><span class="mini">关联 ${n} 项</span></div>${a.pending.includes(e) ? badge('提示待核', 'unknown') : e.alerts.length ? badge('已处置', 'ok') : badge('已登记')}${ico('chev')}</button>`;
     })
     .join('') ||
   empty(
     '还没有证据',
     '先登记一份导出材料或送审记录。',
     editable() ? btn('add-evidence', '登记第一份', 'plus') : ''
   )
 }</div>`
    );
  }
  function checks(r, a) {
    const entries = a.entries.filter(
      (q) => (filter === 'all' || q.track === filter) && (resultFilter === 'all' || q.result === resultFilter)
    );
    return (
      head(
        '逐项判定',
        '从实际材料出发，记录判据、证据编号和人工判断。',
        editable() && idx === 0 ? btn('custom', '补充检查项', 'plus') : ''
      ) +
      `<div class="panel"><div class="between filters"><div class="tabs">${['all', ...r.meta.tracks].map((t) => `<button data-act="filter" data-arg="${t}" aria-pressed="${filter === t}">${t === 'all' ? '全部方向' : tname(t)}</button>`).join('')}</div>
 <select id="result-filter" aria-label="判定结果筛选">${options([['all', '全部状态'], ...Object.entries(LABELS)], resultFilter)}</select></div>
 <div class="check-summary">当前 ${entries.length} 项　 ·　 本轮 ${a.bins.ok} 符合　 ${a.bins.fail} 不符合　 ${a.gaps} 待核对　 ${a.bins.na} 不适用</div>
 ${entries.map((x) => `<button class="list-row check-row" data-act="decision" data-arg="${x.id}"><code>${x.id}</code><div class="grow"><b>${esc(x.title)}</b><small>${esc(x.criterion)}</small></div><span class="mini">${x.decision?.eids.length || 0} 份证据</span>${tagResult(x.result)}${ico('chev')}</button>`).join('') || empty('没有对应的检查项', '试试其他方向或判定状态。')}</div>`
    );
  }
  function follow(r, a) {
    const older = Engine.delta(project.rounds.slice(0, idx), r),
      issues = a.entries.filter((d) => d.result === 'fail');
    return (
      head(
        '整改与复测',
        '复测沿用同一套判据。新一轮需要重新登记证据和人工结论。',
        idx === project.rounds.length - 1 && r.review
          ? btn('retest', '开始复测', 'repeat', 'primary')
          : jump('report', '前往复核')
      ) +
      `<div class="panel">${sectionTop('本轮不符合项 · ' + issues.length, '优先级按项目人员确认的处置顺序记录。')}
 ${
   issues
     .map((x) => {
       const d = x.decision;
       return `<div class="problem"><div class="between"><div class="inline">${badge(d.priority + '优先级', 'fail')}<code>${x.id}</code><b>${esc(x.title)}</b></div>${btn('decision', '查看判定', 'chev', 'text-btn tail', x.id)}</div><dl>${kv('已知事实', d.note) + kv('整改要求', d.fix) + kv('责任与期限', d.owner + '　 /　 ' + d.due) + kv('证据', d.eids.join('、'))}</dl></div>`;
     })
     .join('') ||
   empty(
     '没有已登记的不符合项',
     a.gaps ? '仍有 ' + a.gaps + ' 条待核对，不能推断为通过。' : '本轮没有记录为不符合的条目。'
   )
 }</div>
 <div class="panel spaced">${sectionTop('上轮转入', '更换版本或登记整改说明不会自动关闭原有问题。')}${older.map((q) => `<div class="std-row"><code>${q.id}</code><span>${esc(q.title)}</span>${badge(q.state, q.state === '复测已关闭' ? 'ok' : 'unknown')}</div>`).join('') || '<p class="muted">当前没有上一轮转入的问题。</p>'}</div>
 <div class="panel spaced">${sectionTop('本轮活动记录', '按登记顺序倒序排列，时间为 UTC。此记录未签名。')}${[
   ...r.events,
 ]
   .reverse()
   .map((q) => `<div class="log"><i></i><span>${esc(q.text)}</span><time>${niceTime(q.at)}</time></div>`)
   .join('')}</div>`
    );
  }
  function report(r, a) {
    const blocked = Engine.delta(project.rounds.slice(0, idx), r).filter(
      (x) => x.unchanged || x.state === '待重新核对'
    );
    const actions =
      btn('download-report', '下载完整报告', 'down', 'primary') + btn('redact', '脱敏汇总', 'file');
    return (
      head('复核与报告', '生成独立 HTML 报告。在浏览器中打开报告，通过打印可保存 PDF。', actions) +
      `<div class="split report-grid"><div class="panel"><div class="between"><h2>${esc(r.meta.name)}</h2>${badge(r.review ? '复核记录' : '草稿', r.review ? 'ok' : 'demo')}</div>
 <div class="preview">${Report.summary(r)}${Report.trackTable(r)}</div>
 <p class="mini">此处只显示摘要。完整报告还包括范围、判据、逐项结论、材料指纹、整改及复测记录。</p></div>
 <div class="panel">${sectionTop('复核条件')}
 ${[
   [a.gaps === 0, a.gaps ? '仍有 ' + a.gaps + ' 项待核对' : '全部检查项均已判定'],
   [
     a.pending.length === 0,
     a.pending.length ? '还有 ' + a.pending.length + ' 份材料待处置' : '无未决材料提示',
   ],
   [!blocked.length, blocked.length ? '上轮问题缺少本轮新证据' : '上轮问题已核对或无需转入'],
   [r.review !== null, r.review ? '已记录复核意见' : '尚待另一人复核'],
 ]
   .map(([ok, t]) => `<div class="req ${ok ? 'yes' : ''}">${ico(ok ? 'tick' : 'time', 17)} ${esc(t)}</div>`)
   .join('')}
 ${
   r.review
     ? `<dl>${kv('复核人', r.review.by) + kv('复核意见', r.review.note) + kv('时间', niceTime(r.review.at))}</dl>${idx === project.rounds.length - 1 ? btn('retest', '开始复测', 'repeat') : ''}`
     : a.ready && !blocked.length
       ? btn('review', '记录复核并锁定', 'lock', 'primary full')
       : jump(a.pending.length ? 'evidence' : 'checks', '补充材料与判定')
 }</div></div>
 <div class="spaced">${alert('复核姓名是录入记录，不提供身份认证或电子签名。报告仅适用于登记的范围和证据，不能据此宣称获得等保认证或系统绝对安全。')}</div>
 <div class="panel spaced transfer">${sectionTop('复核交接包', '用锁定档案重新生成报告，检查交接文件是否发生变化。')}
 <div class="transfer-steps"><div>${ico('archive')}<div><b>核对原件</b><small>${r.evidence.length} 份材料按内容匹配</small></div></div>
 <div>${ico('report')}<div><b>生成明文 ZIP</b><small>三种报告与两份校验记录</small></div></div>
 <div>${ico('shield')}<div><b>复核一致性</b><small>凭同版档案比对整包</small></div></div></div>
 ${a.checked ? `<div class="actions">${btn('deliver', '核对并导出交接包', 'down', 'primary')}${btn('verify-delivery', '核对已有交接包', 'check')}</div>` : alert('完成独立复核后可使用交接包。草稿仍可通过下方入口单独导出。')}</div>
 <div class="panel spaced">${sectionTop('分项导出')}<div class="export-line"><div><b>Word 测评记录</b><p>含判断依据、证据和复测记录。编辑后须重新复核，保留原始档案。</p></div>${btn('docx', '导出 Word', 'file')}</div>
 <div class="export-line"><div><b>Excel 工作台账</b><p>七张表汇总判定、证据、整改、标准、轮次及活动。含项目内部资料。</p></div>${btn('xlsx', '导出 Excel', 'list')}</div>
 <div class="export-line"><div><b>可继续编辑的工作档案</b><p>包含所有轮次、材料指纹和备注。支持口令加密或明文 JSON，不含原始证据文件。</p></div>${btn('save', '导出档案', 'down')}</div>
 <div class="export-line"><div><b>项目汇总 · 脱敏</b><p>仅保留工作方向、状态和统计。移除系统名称、人员、自由文本和指纹。</p></div>${btn('redact', '下载汇总', 'down')}</div></div>`
    );
  }
  function standards(r) {
    const selected = r.meta.standards;
    return (
      head(
        '国内标准目录',
        '官方题录核对日为 2026-12-19。适用级别与条款请按正式文本和合同确认。',
        jump('plan', '项目依据')
      ) +
      alert(
        '参考题录共 13 项。建议的主题关联不等于正式条款覆盖。此处仅提供离线题录，完整资料地址见随附文档。'
      ) +
      `<div class="panel spaced">${sectionTop('参考范围', '状态为核对当日的官方记录。')}
 ${STANDARDS.map((z) => `<details class="plain-details"><summary><code>${z.number}</code><strong>${esc(z.name)}</strong>${selected.includes(z.id) ? badge('本项目', 'ok') : badge(z.topic)}</summary><div><p>${esc(z.use)}</p><p class="mini">发布 ${z.issued}　 ·　 实施 ${z.effective}　 ·　 目录状态 ${z.status}</p><code class="url">${esc(z.url)}</code></div></details>`).join('')}</div>`
    );
  }
  function guide() {
    return (
      head('使用说明', '先用演示熟悉证据流转，再新建正式工作档案。', btn('demo', '重载示例', 'repeat')) +
      `<div class="panel instructions">${[
        [
          '01　确定范围',
          '新建项目时填写系统、版本、环境、授权和判据。在“范围与依据”可从十种内置方案开始。选用合适的工作方向及国标题录。支持只做其中一项。涉及个人信息时可额外选择专项。',
        ],
        [
          '02　登记证据',
          '仅导入已授权、已脱敏的材料。支持基线 JSON / CSV、黑盒汇总及逐项清单、SARIF 2.1.0、CycloneDX 与 SPDX JSON。其他文件仅计算指纹。材料摘要不会自动作出安全判定。',
        ],
        [
          '03　人工判定',
          '逐项选择结果、引用证据、写明实际条款或项目判据。必查项不能跳过。不符合项同时登记整改建议、优先级、责任人与期限。',
        ],
        [
          '对照底稿',
          '进入“依据对照”，可用编号、来源、责任人或条款检索。国标筛选包含主题建议与实际引用。缺件时可导出补证清单，精简版省略项目和人工填写的文字。',
        ],
        [
          '04　独立复核',
          '另一人核查原件与登记依据，记录意见后本轮锁定。姓名并非身份认证。材料存在疑点时应保留证据不足或草稿，不强行给出符合结论。',
        ],
        [
          '05　复测与归档',
          '复测保留上一轮记录。关闭上一轮问题须有新的材料、重新判定并复核。完整档案可选口令加密，报告和表格均为明文。报告可在系统浏览器中打印为 PDF。',
        ],
        [
          '06　复核交接包',
          '锁定后重新核对本轮全部原件，可生成独立 ZIP。交接时打开对应档案，切换到同一轮，核对整包与重新生成的文件是否逐字节一致。交接 ZIP 内含明文报告，须按项目要求受控传递。',
        ],
        [
          '数据与退出',
          '默认只在内存中工作。在支持目录选择的浏览器中可点右上角“加密备份”，另存两份轮换的恢复档案。副本不含尚未提交的表单。Ctrl / ⌘ + S 可导出完整项目。导出后可用“打开档案”恢复。SHA-256 仅核对一致性，不能验证来源。桌面版仅向本机请求界面和保活，不向服务器发送测评材料。关闭页面后三分钟左右自动结束本地进程。',
        ],
        [
          '能力边界',
          '本工作台不连接被测网站，不执行样品、不解析原始代码、不运行渗透工具。仅汇总已有材料并保留人工判据。标准目录按项目选用，不提供合规认证。',
        ],
      ]
        .map(([h, p]) => `<h3>${h}</h3><p>${p}</p>`)
        .join('')}
 <div class="actions">${btn('sample-files', '材料格式', 'book') + btn('profiles', '内置方案', 'layers') + btn('new', '新建项目', 'plus', 'primary')}</div></div>`
    );
  }

  function profilePicker() {
    const body =
      alert('选择后将新建空白项目。下列内容是工作判据建议，请先确认适用范围和依据。题录不代表条款覆盖。') +
      PROFILES.map(({ key, name, description, plan }) => {
        const items = [...CATALOG.filter((c) => plan.tracks.includes(c.track)), ...plan.extra];
        return `<article class="preset">
      <div class="between"><h3>${esc(name)}</h3>${btn('use-profile', '使用方案', 'arrow', 'tail', key)}</div>
      <p>${esc(description)}</p>
      <details><summary>${items.length} 项判据　·　${plan.standards.length} 项参考标准</summary>
      <p>${esc(plan.standards.map((id) => standard(id).number).join('、'))}</p>
      <ul>${items.map((c) => `<li><b>${esc(c.id)}　${esc(c.title)}</b>　${c.optional ? '（按需）' : ''}${esc(c.criterion)}</li>`).join('')}</ul>
      </details></article>`;
      }).join('');
    modal('选择内置测评方案', body, null, null, 'large');
  }
  function editMeta(mode, template = null, profileName = '') {
    const fresh = mode === 'new',
      ret = mode === 'retest',
      r = current();
    const m = fresh
      ? {
          name: '',
          code: '',
          version: '',
          env: '',
          assessor: '',
          authority: '',
          scope: '',
          exclusions: '',
          basis: '',
          start: today(),
          end: today(),
          standards: [],
          tracks: ['BL', 'BB', 'CR'],
        }
      : COPY(r.meta);
    const limited =
      !fresh &&
      (ret ||
        idx > 0 ||
        r.evidence.length > 0 ||
        r.decisions.length > 0 ||
        r.items.some((x) => x.id.startsWith('X-')));
    if (ret) {
      m.version = '';
      m.start = m.end = today() < r.meta.end ? r.meta.end : today();
      m.authority = '';
    }
    if (template) {
      m.tracks = template.tracks;
      m.standards = template.standards;
    }
    const pinned = limited && !ret;
    const body = `${fresh && !template ? '<div class="actions">' + btn('profiles', '改用内置方案', 'layers') + '<small>切换方案会清空此表单。</small></div>' : ''}${template ? alert((profileName ? esc(profileName) + '　·　' : '') + '已加载工作方向、标准选择与 ' + template.extra.length + ' 条自定义判据。项目身份和材料须重新登记。') : ''}${ret ? alert('上一轮保持锁定。请登记本次版本和授权。检查项不会继承上一轮结果。') : pinned ? alert('已经登记材料、判定或自定义项。原有测评边界已固定，可修正经办人并延长本轮结束时间。') : ''}
 <div class="fields">${field('项目编号', 'code', m.code, { lock: limited, placeholder: '如 WEB-2026-001' })}
 ${field('系统名称或代号', 'name', m.name, { lock: limited, placeholder: '建议使用不含敏感信息的代号' })}
 ${field('样品版本或构建标识', 'version', m.version, { lock: pinned, placeholder: '与导出材料的版本保持一致' })}
 ${field('测评环境', 'env', m.env, { lock: pinned, placeholder: '如 隔离验收环境' })}
 ${field('测评人', 'assessor', m.assessor)}
 ${field('授权记录编号', 'authority', m.authority, { lock: pinned, placeholder: '填写授权单号，不录入凭据' })}
 ${field('开始日期', 'start', m.start, { type: 'date', lock: pinned })}${field('结束日期', 'end', m.end, { type: 'date' })}
 ${area('测评范围', 'scope', m.scope, { lock: limited, max: 1600, placeholder: '本轮涉及的业务模块、版本和资料范围' })}
 ${area('排除项与限制', 'exclusions', m.exclusions, { lock: limited, max: 1600, placeholder: '列出未覆盖的模块、环境或证据限制' })}
 ${area('项目判断依据', 'basis', m.basis, { lock: limited, max: 1600, placeholder: '填写批准的验收要求、合同条款、基线版本或适用级别与依据' })}
 </div><h3>工作方向</h3><div class="choices">${Object.entries(TRACKS)
   .map(([id, v]) => check('tracks', id, v.name, v.desc, m.tracks.includes(id), limited || !!template))
   .join('')}</div>
 <h3>参考国标 <small>按需选择，具体适用条款需人工确认</small></h3><div class="choices standards-list">${STANDARDS.map((z) => check('standards', z.id, z.number, z.name, m.standards.includes(z.id), limited || !!template)).join('')}</div>`;
    modal(
      fresh ? '新建 Web 测评项目' : ret ? '启动新一轮复测' : '编辑项目信息',
      body,
      fresh ? '创建项目' : ret ? '开始复测' : '应用修改',
      async (fd) => {
        const updated = Object.fromEntries(
          Object.keys(m).map((k) => [
            k,
            ['tracks', 'standards'].includes(k) ? (limited || template ? m[k] : fd.getAll(k)) : plain(fd, k),
          ])
        );
        Engine.validateMeta(updated);
        if (fresh) {
          const data = Engine.newCase(updated);
          if (template) data.rounds[0].items.push(...COPY(template.extra));
          Engine.addEvent(
            data.rounds[0],
            profileName ? '按内置方案创建项目 · ' + profileName : '创建项目并确认测评范围'
          );
          setCase(data, true);
        } else if (ret) {
          const data = COPY(project);
          Engine.addRound(data, updated);
          setCase(data, true, true);
        } else {
          if (pinned) Engine.assert(updated.end >= m.end, '有评估记录时不能提前结束日期');
          mutate((x) => {
            x.meta = updated;
            if (!limited) x.items = COPY(CATALOG.filter((c) => updated.tracks.includes(c.track)));
            Engine.addEvent(x, '更新项目登记信息');
          });
        }
        notify(ret ? '已开始新一轮复测' : '项目信息已登记。请及时导出档案。');
      },
      'large'
    );
  }
  function custom() {
    const r = current();
    let n = 1;
    while (r.items.some((q) => q.id === 'X-' + String(n).padStart(3, '0'))) n++;
    const id = 'X-' + String(n).padStart(3, '0');
    modal(
      '补充检查项',
      `<div class="fields">${choose(
        '工作方向',
        'track',
        r.meta.tracks.map((t) => [t, tname(t)]),
        r.meta.tracks[0]
      )}${choose(
        '适用性',
        'optional',
        [
          ['no', '必查'],
          ['yes', '允许经确认后不适用'],
        ],
        'no'
      )}
 ${field('检查项名称', 'title', '', { max: 120, wide: true })}${area('具体判据', 'criterion', '', { placeholder: '写明应满足的条件和比较口径' })}${area('建议材料', 'hint', '', { required: false, max: 500 })}</div>`,
      '加入计划',
      (fd) => {
        mutate((x) => {
          x.items.push({
            id,
            title: plain(fd, 'title'),
            track: plain(fd, 'track'),
            criterion: plain(fd, 'criterion'),
            hint: plain(fd, 'hint'),
            refs: [],
            optional: plain(fd, 'optional') === 'yes',
          });
          Engine.addEvent(x, '补充检查项 ' + id);
        });
        notify('已加入检查计划 ' + id);
      }
    );
  }
  const toolInfo = [
    [
      '基线对照',
      '项目材料须给出记录编号、批准值和实际值。支持严格相等、数值下限和上限。偏差将提示人工复核，没有内置通用合规阈值。',
      'baseline.json',
    ],
    [
      '黑盒记录',
      '支持已有授权报告的汇总 JSON 或逐项覆盖清单 CSV / JSON。部分执行、跳过和受阻不会计为完成。请另外登记原报告的指纹及范围依据。',
      'blackbox.json',
    ],
    [
      'SARIF 摘要',
      '导入已有 SARIF 2.1.0 JSON。仅统计运行次数、执行情况与提示级别，不复制路径、源码或消息。提示总数不等于实际问题数。',
      'review.sarif',
    ],
    [
      '开源组件清单',
      '支持 CycloneDX JSON 1.4–1.7 与 SPDX JSON 2.2、2.3，仅统计顶层条目的名称、版本和许可字段缺口。不作组件安全判断。',
      'sbom.json',
    ],
    [
      '文件指纹',
      '在本机计算 SHA-256，连接实际材料和本轮判定。在已登记材料的详情中可以再次选择文件，核对其内容是否相同。',
      'scope.txt',
    ],
  ];
  function sampleFiles() {
    modal(
      '材料格式与样例',
      `<p class="muted">下载的演示文件均为虚构数据，不包含真实系统信息。基线和黑盒材料中的 sampleVersion 必须与本轮版本一致。</p>
 <h3>双文件基线与覆盖清单</h3>
 <div class="actions">${Object.keys(Demo.sheets())
   .map((name) => btn('csv-template', name, 'down', '', name))
   .join('')}</div>
 <p class="mini">CSV 使用 UTF-8。前两份用于“双文件基线核对”，覆盖清单用于“黑盒记录”。请保留表头和编号。</p>
 ${toolInfo.map(([name, d, file], i) => `<div class="sample"><div><h3>${name}</h3><p>${d}</p></div>${btn('template', file, 'down', '', i)}</div>`).join('')}`
    );
  }
  function intake(tool = null) {
    const m = current().meta;
    const typed = tool !== null;
    const config = typed ? toolInfo[tool] : null;
    const prescribed = typed ? ['BL', 'BB', 'CR', 'CR', 'ALL'][tool] : 'ALL';
    Engine.assert(prescribed === 'ALL' || m.tracks.includes(prescribed), '本项目未选择该工作方向。');
    const inputMode = typed ? (tool === 4 ? 'fingerprint' : 'parse') : 'auto';
    modal(
      typed ? config[0] : '登记证据',
      `${alert(typed ? config[1] : '文件仅在本地读取。建议选择脱敏原件，并使用不含个人信息的证据名称。')}
 <div class="fields">
 <label class="field wide file-field"><span>选择本地材料 <i>*</i></span><input id="material" name="material" type="file" required><small>指纹登记上限 64 MiB，JSON / 覆盖清单 CSV 上限 8 MiB。仅保存摘要和指纹。</small></label>
 ${field('材料名称或代号', 'title', '', { max: 160, placeholder: '如 审计策略核对记录' })}
 ${field('本轮核对日期', 'date', today() < m.start ? m.start : today() > m.end ? m.end : today(), { type: 'date' })}
 ${choose('工作方向', 'track', [['ALL', '各方向通用'], ...m.tracks.map((k) => [k, tname(k)])], prescribed)}
 ${
   typed
     ? `<input type="hidden" name="mode" value="${inputMode}"><div class="field"><span>处理方式</span>${btn('template', '下载示例', 'down', '', tool)}</div>`
     : choose(
         '处理方式',
         'mode',
         [
           ['auto', '按扩展名识别'],
           ['parse', '按 JSON / 覆盖清单 CSV 核对'],
           ['fingerprint', '仅登记文件指纹'],
         ],
         'auto'
       )
 }
 ${area('材料来源与原件索引', 'source', '', { max: 400, placeholder: '如 运维团队 / 资料册 B-06。请勿填写令牌或客户原始数据。' })}</div>`,
      '核对并登记',
      async (fd) => {
        const file = fd.get('material'),
          facts = await Intake.inspect(file, plain(fd, 'mode'), m.version);
        const requiredKind = ['基线对照', '授权黑盒', 'SARIF', 'SBOM', '文件指纹'][tool];
        if (typed)
          Engine.assert(
            tool === 3 ? /^(CycloneDX|SPDX)/.test(facts.kind) : facts.kind.startsWith(requiredKind),
            '文件与所选工具的类型不符'
          );
        const selected = plain(fd, 'track');
        Engine.assert(
          facts.track === 'ALL' || selected === 'ALL' || selected === facts.track,
          '材料类型与工作方向不匹配'
        );
        const assigned = facts.track === 'ALL' ? selected : facts.track;
        Engine.assert(assigned === 'ALL' || m.tracks.includes(assigned), '材料对应的工作方向未启用');
        const found = current().evidence.find((e) => e.sha256 === facts.sha256);
        Engine.assert(!found, '完全相同的材料已登记为 ' + found?.id + '，请复用原记录。');
        mutate((x) => {
          const id = 'E-' + String(x.evidence.length + 1).padStart(3, '0');
          x.evidence.push({
            ...facts,
            id,
            title: plain(fd, 'title'),
            track: assigned,
            date: plain(fd, 'date'),
            source: plain(fd, 'source'),
            resolution: null,
          });
          Engine.addEvent(x, '登记 ' + id + ' · ' + facts.kind);
        });
        notify(facts.summary.slice(0, 125), !!facts.alerts.length);
        navigate('evidence');
      }
    );
  }
  function originals() {
    const r = current();
    let latest;
    modal(
      '批量核对原件',
      `<p class="muted">按文件内容与本轮 ${r.evidence.length} 条记录比对，文件名可不同。仅作交接核查，不更改本轮判定。</p>
 <label class="field"><span>选择已保管的原始材料</span><input id="original-files" type="file" multiple required><small>单次不超过 250 份、合计不超过 512 MiB。大小不匹配的文件不会读取内容。</small></label>
 <div class="notice" id="batch-info" role="status">请先选择材料。</div>
 <div id="batch-matches"></div>`,
      '导出核对记录',
      () => {
        Engine.assert(latest, '请先等待比对完成。');
        saveFile(
          'EnvFreePT-material-check-' + dateStamp() + '.json',
          JSON.stringify(latest, null, 2),
          'application/json;charset=utf-8'
        );
      }
    );
    const input = $('original-files'),
      summary = $('batch-info'),
      container = $('batch-matches'),
      submit = dlg.querySelector('button[type="submit"]');
    submit.disabled = true;
    input.addEventListener('change', async () => {
      latest = null;
      submit.disabled = true;
      input.disabled = true;
      container.replaceChildren();
      try {
        const counter = await compareOriginals(r, Array.from(input.files), (i, n) => {
          summary.textContent = '正在比对 ' + i + ' / ' + n;
        });
        latest = counter;
        summary.textContent =
          '匹配 ' +
          counter.matched +
          ' / ' +
          r.evidence.length +
          '，缺失 ' +
          counter.missing +
          '，额外文件 ' +
          counter.unknown +
          '，重复 ' +
          counter.repeated +
          '，读取失败 ' +
          counter.unreadable +
          '。';
        summary.className =
          'notice' +
          (counter.missing || counter.unreadable || counter.unknown || counter.repeated ? ' warn' : '');
        container.innerHTML = counter.rows
          .map(
            (x, i) =>
              `<div class="std-row"><code>${x.id}</code><span>${esc(r.evidence[i].title)}</span>${badge(x.matched ? '内容匹配' : '未找到', x.matched ? 'ok' : 'unknown')}</div>`
          )
          .join('');
        submit.disabled = false;
      } catch (e) {
        summary.textContent = e.message;
      } finally {
        input.disabled = false;
      }
    });
  }
  function pairDialog() {
    const m = current().meta;
    modal(
      '双文件基线核对',
      `${alert('用两份材料交叉核对。须有相同的 policyId，且实测版本须与本轮一致。对比结果只作人工判定的证据。')}
 <div class="fields">
 <label class="field wide"><span>已批准判据 · eft.policy/1 <i>*</i></span><input name="policy" type="file" accept=".json,.csv" required></label>
 <label class="field wide"><span>实测导出 · eft.observed/1 <i>*</i></span><input name="observed" type="file" accept=".json,.csv" required></label>
 ${field('判据来源或审批单号', 'policySource', '', { max: 360 })}${field('实测材料索引', 'obsSource', '', { max: 360 })}
 ${field('本轮核对日期', 'date', today() < m.start ? m.start : today() > m.end ? m.end : today(), { type: 'date', wide: true })}</div>
 <div class="actions pair-actions">${btn('pair-preview', '预览明细', 'list')}${btn('pair-sheet', '下载明细表', 'down')}</div>
 <div id="pair-preview" role="status"></div>
 <p class="mini">每份 UTF-8 JSON / CSV 不超过 8 MiB。仅在档案内保存两份文件的指纹与核对摘要。可另存明细表，不含实测值和判据原值。</p>`,
      '核对并登记',
      async (fd) => {
        const { baseline, compared } = await BaselinePair.compare(
          fd.get('policy'),
          fd.get('observed'),
          m.version
        );
        mutate((x) => {
          const day = plain(fd, 'date');
          let base = x.evidence.find((e) => e.sha256 === baseline.sha256);
          Engine.assert(
            !x.evidence.some((e) => e.sha256 === compared.sha256),
            '本轮已经登记相同的实测文件。'
          );
          if (!base) {
            base = {
              ...baseline,
              id: 'E-' + String(x.evidence.length + 1).padStart(3, '0'),
              date: day,
              title: '批准判据 · ' + plain(fd, 'policySource').slice(0, 75),
              source: plain(fd, 'policySource'),
              resolution: null,
            };
            x.evidence.push(base);
          }
          Engine.assert(base.kind === '独立基线判据', '此前已通过其他方式登记该判据，不能重复登记。');
          const id = 'E-' + String(x.evidence.length + 1).padStart(3, '0');
          x.evidence.push({
            ...compared,
            id,
            policyRef: base.id,
            summary: '对照 ' + base.id + '。' + compared.summary,
            date: day,
            title: '基线实测 · ' + plain(fd, 'obsSource').slice(0, 75),
            source: plain(fd, 'obsSource'),
            resolution: null,
          });
          Engine.addEvent(x, '基线材料核对 ' + base.id + ' / ' + id);
        });
        notify(compared.summary.slice(0, 135), !!compared.alerts.length);
      }
    );
  }
  let previewGeneration = 0;
  async function previewBaseline(download) {
    const generation = ++previewGeneration;
    const active = () => generation === previewGeneration && host.isConnected && dlg.open;
    const form = $('modal-form'),
      host = $('pair-preview');
    const fd = new FormData(form);
    host.textContent = '正在核对两份材料…';
    try {
      const result = await BaselinePair.compare(fd.get('policy'), fd.get('observed'), current().meta.version);
      if (!active()) return;
      const issues = result.rows.filter((q) => q.state !== '一致');
      const list = [...issues, ...result.rows.filter((q) => q.state === '一致')].slice(0, 10);
      host.innerHTML =
        alert(
          '总共 ' +
            result.rows.length +
            ' 个编号，有 ' +
            issues.length +
            ' 个偏差、缺失或计划外编号。以下优先展示例外，最多 10 项。预览尚未登记。',
          issues.length ? 'warn' : 'info'
        ) +
        '<table><thead><tr><th>判据编号</th><th>比较方式</th><th>核对结果</th></tr></thead><tbody>' +
        list
          .map(
            (q) =>
              `<tr><td>${esc(q.id)}</td><td>${esc({ eq: '相等', gte: '不低于', lte: '不高于' }[q.op] || '—')}</td><td>${badge(q.state, q.state === '一致' ? 'ok' : 'unknown')}</td></tr>`
          )
          .join('') +
        '</tbody></table>';
      $('form-error').hidden = true;
      if (download)
        saveFile(
          'EnvFreePT-baseline-' + dateStamp() + '.xlsx',
          Office.baselineSheet(result),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
    } catch (err) {
      if (active()) {
        host.replaceChildren();
        throw err;
      }
    }
  }
  function detail(id) {
    const r = current(),
      e = r.evidence.find((x) => x.id === id);
    const failures = Engine.linkedFail(r, id);
    const linked = r.decisions.filter((d) => d.eids.includes(id));
    const support = r.evidence.filter(
      (s) =>
        s.id !== id &&
        s.id !== e.policyRef &&
        s.kind !== '独立基线判据' &&
        !s.alerts.length &&
        (s.track === 'ALL' || s.track === e.track)
    );
    const resolve = editable() && e.alerts.length && !failures.length && support.length > 0;
    modal(
      e.id + ' · ' + e.title,
      `<dl>${kv('核对日期', e.date) + kv('材料来源', e.source) + kv('类型', tname(e.track) + ' · ' + e.kind + ' · ' + e.bytes + ' 字节') + kv('已知事实', e.summary) + kv('关联项', linked.map((d) => d.id).join('、') || '未关联')}</dl>
 <div class="digest"><small>SHA-256</small><code>${e.sha256}</code></div>
 <label class="field"><span>重新选择原件以比对指纹</span><input type="file" id="rehash" data-id="${id}"></label><div id="hash-result" role="status"></div>
 ${editable() ? `<div class="actions">${btn('correct-evidence', '更正登记信息', 'edit', '', id)}</div>` : ''}
 ${e.alerts.length ? alert(esc(e.alerts.join(' ')), 'warn') : ''}
 ${failures.length ? alert('已登记到不符合项 ' + esc(failures.join('、')) + '。') : ''}
 ${e.resolution ? `<dl>${kv('补充材料', e.resolution.support) + kv('处置依据', e.resolution.reason)}</dl>` : ''}
 ${
   resolve
     ? `<h3>用独立材料补充说明</h3><p class="muted">仅在已核实误报、补齐材料或说明不适用时填写。若确认为问题，应在逐项判定中登记为不符合。</p>
 ${choose('补充材料', 'support', [['', '请选择已核对材料'], ...support.map((x) => [x.id, x.id + ' ' + x.title])], e.resolution?.support || '')}${area('人工处置依据', 'reason', e.resolution?.reason || '')}`
     : e.alerts.length && !failures.length && !e.resolution
       ? '<p class="muted">请在逐项判定中登记不符合项，或先添加独立的补充材料再记录核实依据。</p>'
       : ''
 }`,
      resolve ? '保存处置说明' : null,
      (fd) => {
        mutate((x) => {
          x.evidence.find((q) => q.id === id).resolution = {
            support: plain(fd, 'support'),
            reason: plain(fd, 'reason'),
          };
          Engine.addEvent(x, '登记 ' + id + ' 的补充处置依据');
        });
        notify('已登记说明，仍需由复核人核实。');
      }
    );
  }

  function correctEvidence(id) {
    const e = current().evidence.find((x) => x.id === id);
    Engine.assert(editable() && e, '请选择当前未锁定的材料');
    modal(
      '更正登记信息 · ' + id,
      `${alert('仅更正登记信息。原件、指纹、工作方向、提示与已有判定不变。更正原因会记入本轮活动。')}
 <div class="fields">${field('材料名称或代号', 'title', e.title, { max: 160 })}
 ${field('本轮核对日期', 'date', e.date, { type: 'date' })}
 ${area('材料来源与原件索引', 'source', e.source, { max: 400 })}
 ${area('更正原因', 'reason', '', { max: 220, placeholder: '说明修改原因，请勿写入敏感原文' })}</div>`,
      '记录更正',
      (fd) => {
        mutate((r) =>
          Engine.correctEvidence(
            r,
            id,
            { title: plain(fd, 'title'), source: plain(fd, 'source'), date: plain(fd, 'date') },
            plain(fd, 'reason')
          )
        );
        notify(id + ' 登记信息已更正，请复查相关判定。');
      }
    );
  }
  function decision(id) {
    const r = current(),
      c = r.items.find((x) => x.id === id),
      d = Engine.row(r, id);
    const refs = r.meta.standards.filter((id) => c.refs.includes(id));
    const intro = `<div class="criterion"><div class="inline">${chip(tname(c.track))}${chip(c.optional ? '按需适用' : '必查')}</div><p>${esc(c.criterion)}</p><small>建议材料　${esc(c.hint || '按项目约定确认')}</small>${refs.length ? '<small>主题参考　' + esc(refs.map((z) => standard(z).number).join('、')) + '。非自动条款映射。</small>' : ''}</div>`;
    if (!editable()) {
      return modal(
        id + ' · ' + c.title,
        intro +
          `<dl>${kv('判定结果', LABELS[d.result]) + kv('实际依据', d.basis) + kv('人工关联', d.refs.map((k) => standard(k).number).join('、') || '未关联国标') + kv('记录说明', d.note) + kv('关联材料', d.eids.join('、'))}${d.result === 'fail' ? kv('整改建议', d.fix) + kv('责任与期限', d.owner + ' · ' + d.due) : ''}</dl>`
      );
    }
    const ev = r.evidence.filter((x) => x.track === 'ALL' || x.track === c.track);
    const res = d?.result || 'unknown';
    const prevFail = prev() && Engine.row(prev(), id)?.result === 'fail';
    const resultSet = [
      ['unknown', '证据不足'],
      ['ok', '符合'],
      ['fail', '不符合'],
      ...(c.optional && !prevFail ? [['na', '不适用']] : []),
    ];
    modal(
      id + ' · ' + c.title,
      intro +
        (prevFail ? alert('上轮为不符合。转为符合时须关联本轮新材料，复核后方可关闭。', 'warn') : '') +
        `<h3>关联证据</h3>${ev.length ? `<div class="choices">${ev.map((e) => check('eids', e.id, e.id + ' · ' + e.title, e.alerts.length ? e.alerts.join(' ') : e.kind + '　·　' + e.date, d?.eids.includes(e.id))).join('')}</div>` : alert('本方向还未登记材料。目前只能记录证据不足。关闭对话框后可前往证据工具登记材料。', 'warn')}
 <div class="fields">${choose('人工判定', 'result', resultSet, res, { wide: true })}
 ${area('观察事实及判断理由', 'note', d?.note || '', { max: 2400, rows: 3, placeholder: '说明实际观察、证据与要求的关系。证据不足时写明缺口。' })}
 ${area('实际条款或项目判据', 'basis', d?.basis || '', { max: 800, required: false, placeholder: '作出判定时必填。写明版本与条款号，或具体验收要求。' })}</div>
 ${r.meta.standards.length ? `<details class="plain-details"><summary><strong>关联所用标准</strong><small>仅勾选本项实际引用的标准</small></summary><div class="choices">${r.meta.standards.map((z) => check('refs', z, standard(z).number, standard(z).name, d?.refs.includes(z))).join('')}</div></details>` : ''}
 <fieldset id="issue-fields" class="fields" ${res === 'fail' ? '' : 'disabled hidden'}><legend>整改要求</legend>
 ${choose(
   '项目处置优先级',
   'priority',
   LEVELS.map((x) => [x, x]),
   d?.priority || '中'
 )}
 ${field('整改责任人或团队', 'owner', d?.owner || '', { max: 120 })}${field('整改期限', 'due', d?.due || '', { type: 'date', wide: true })}${area('整改建议与复测要求', 'fix', d?.fix || '', { max: 1400 })}</fieldset>`,
      '保存判定',
      (fd) => {
        const result = plain(fd, 'result');
        const rec = {
          id,
          result,
          note: plain(fd, 'note'),
          basis: plain(fd, 'basis'),
          refs: fd.getAll('refs'),
          eids: fd.getAll('eids'),
          priority: plain(fd, 'priority'),
          owner: plain(fd, 'owner'),
          due: plain(fd, 'due'),
          fix: plain(fd, 'fix'),
        };
        for (const e of r.evidence.filter((e) => e.policyRef && rec.eids.includes(e.id)))
          if (!rec.eids.includes(e.policyRef)) rec.eids.push(e.policyRef);
        if (result !== 'unknown')
          Engine.assert(rec.eids.length && rec.basis, '请至少关联一份材料并填写判定依据。');
        if (prevFail && result === 'ok') {
          const fresh = Engine.newEvidenceIds(project.rounds.slice(0, idx), r);
          Engine.assert(
            rec.eids.some((eid) => fresh.has(eid)),
            '请提供历轮未使用过的新证据。只更新判据文件不足以关闭问题。'
          );
        }
        mutate((x) => {
          x.decisions = x.decisions.filter((q) => q.id !== id);
          x.decisions.push(rec);
          Engine.addEvent(x, id + '　' + (d ? LABELS[d.result] + ' → ' : '') + LABELS[result]);
        });
        notify(id + ' 已记录为' + LABELS[result]);
      },
      'large'
    );
  }
  function review() {
    const r = current(),
      a = Engine.analysis(r);
    modal(
      '复核并锁定第 ' + (idx + 1) + ' 轮',
      `${alert('请由另一位实际复核人核查原始材料。姓名仅记录在本机，不能代替身份认证或电子签章。确认后本轮不可编辑。', 'warn')}
 <dl>${kv('测评人', r.meta.assessor) + kv('拟记录结果', a.bins.fail ? '发现 ' + a.bins.fail + ' 项不符合' : '本次范围内符合') + kv('材料情况', r.evidence.length + ' 份，未被引用 ' + a.unused.length + ' 份')}</dl>
 ${field('复核人姓名或工号', 'by') + area('复核意见与保留事项', 'note', '', { max: 1600, rows: 3 })}
 <label class="choice"><input required type="checkbox" name="ack"><span>已核对原件、样品边界、判断依据与例外。本轮记录可以锁定。</span></label>`,
      '确认锁定',
      (fd) => {
        const info = { by: plain(fd, 'by'), note: plain(fd, 'note'), at: now() };
        Engine.verifyReview(r, project.rounds.slice(0, idx), info);
        mutate((x) => {
          Engine.addEvent(x, '完成复核并锁定本轮', info.at);
          x.review = info;
        });
        notify('已锁定本轮，建议立即导出完整档案。');
      }
    );
  }
  async function action(id, arg) {
    if (Object.hasOwn(desk.commands, id)) return desk.commands[id]();
    switch (id) {
      case 'nav':
        navigate(arg);
        break;
      case 'trace-tab':
        matrix.tab(arg);
        render();
        break;
      case 'request-sheet': {
        const a = Engine.analysis(current());
        modal(
          '导出补证清单',
          `${alert('本轮有 ' + a.gaps + ' 项未判或证据不足，另有 ' + a.pending.length + ' 份材料需要处置。清单包含本轮全部待办，不受当前筛选限制。')}
       ${choose(
         '内容范围',
         'audience',
         [
           ['minimal', '精简版 · 省略项目和人工文字'],
           ['internal', '内部版 · 含项目名称、编号、材料名称与说明'],
         ],
         'minimal',
         { wide: true }
       )}
       <p class="muted">精简版保留工作方向、编号、材料类型、状态与内置建议。自定义判据仅显示代号。请检查可见范围再分发。回执须人工登记。</p>`,
          '下载 Excel',
          (fd) => {
            const internal = plain(fd, 'audience') === 'internal';
            saveFile(
              'EnvFreePT-' +
                (project.demo ? 'demo-' : '') +
                'R' +
                (idx + 1) +
                '-requests-' +
                (internal ? 'internal-' : '') +
                dateStamp() +
                '.xlsx',
              Trace.requests(project, idx, internal),
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
            notify('已请求下载补证清单。请确认内容和接收范围。');
          }
        );
        break;
      }
      case 'trace-export':
        saveFile(
          'EnvFreePT-' + (project.demo ? 'demo-' : '') + 'R' + (idx + 1) + '-trace-' + dateStamp() + '.xlsx',
          Trace.workbook(project, idx),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        notify('已请求下载内部对照底稿，包含项目及人员信息。');
        break;
      case 'track':
        navigate('checks', arg);
        break;
      case 'filter':
        filter = arg;
        render();
        break;
      case 'new':
        if (canReplace()) editMeta('new');
        break;
      case 'profiles':
        profilePicker();
        break;
      case 'use-profile': {
        const entry = PROFILES.find((p) => p.key === arg);
        if (entry && canReplace()) {
          editMeta('new', Plans.read(JSON.stringify(entry.plan)), entry.name);
          $('field-code').focus();
        }
        break;
      }
      case 'from-plan':
        $('load-plan').click();
        break;
      case 'export-plan':
        saveFile(
          'EnvFreePT-plan-' + dateStamp() + '.json',
          JSON.stringify(Plans.fromRound(current()), null, 2),
          'application/json;charset=utf-8'
        );
        break;
      case 'pair':
        pairDialog();
        break;
      case 'pair-preview':
      case 'pair-sheet':
        await previewBaseline(id === 'pair-sheet');
        break;
      case 'originals':
        originals();
        break;
      case 'edit-meta':
        editMeta('edit');
        break;
      case 'retest':
        editMeta('retest');
        break;
      case 'custom':
        custom();
        break;
      case 'open':
        $('load-case').click();
        break;
      case 'save':
        saveDialog();
        break;
      case 'demo':
        if (canReplace()) setCase(await Demo.build());
        break;
      case 'detail':
        detail(arg);
        break;
      case 'decision':
        decision(arg);
        break;
      case 'add-evidence':
        intake();
        break;
      case 'tool':
        if (editable()) intake(Number(arg));
        else sampleFiles();
        break;
      case 'sample-files':
        sampleFiles();
        break;
      case 'correct-evidence':
        correctEvidence(arg);
        break;
      case 'csv-template': {
        const sheets = Demo.sheets();
        Engine.assert(Object.hasOwn(sheets, arg), '模板不存在');
        saveFile(arg, sheets[arg], 'text/csv;charset=utf-8');
        break;
      }
      case 'template': {
        const f = Demo.examples().find((x) => x.file === toolInfo[Number(arg)][2]);
        saveFile(f.file, f.raw, 'text/plain;charset=utf-8');
        break;
      }
      case 'review':
        review();
        break;
      case 'xlsx':
      case 'docx': {
        const snap = project,
          roundIdx = idx;
        const proof = await Handoff.proof(snap, roundIdx);
        const sheet = id === 'xlsx',
          data = sheet ? Office.workbook(snap, roundIdx, proof) : Office.docx(snap, roundIdx, proof);
        const kind = sheet ? 'spreadsheetml.sheet' : 'wordprocessingml.document';
        const filename =
          'EnvFreePT-' +
          (snap.demo ? 'demo-' : '') +
          'R' +
          (roundIdx + 1) +
          '-' +
          (snap.rounds[roundIdx].review ? 'reviewed-' : 'draft-') +
          dateStamp() +
          '.' +
          id;
        saveFile(filename, data, 'application/vnd.openxmlformats-officedocument.' + kind);
        notify('已请求下载含内部信息的文件，请核对并保管。');
        break;
      }
      case 'redact':
      case 'download-report': {
        const redacted = id === 'redact';
        const snap = project,
          roundIdx = idx;
        const data = await Report.html(
          snap,
          roundIdx,
          redacted,
          now(),
          redacted ? null : await Handoff.proof(snap, roundIdx)
        );
        const name =
          [
            'EnvFreePT',
            snap.demo ? 'demo' : 'web',
            'R' + (roundIdx + 1),
            redacted ? 'summary' : 'report',
            snap.rounds[roundIdx].review ? 'reviewed' : 'draft',
            dateStamp(),
          ].join('-') + '.html';
        saveFile(name, data, 'text/html;charset=utf-8');
        notify('已请求下载。打开 HTML 报告后可通过打印保存为 PDF。');
        break;
      }
      case 'close':
        if (!submitting) dlg.close();
        break;
    }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || submitting) return;
    action(b.dataset.act, b.dataset.arg).catch(errorMessage);
  });
  document.addEventListener('input', (event) => {
    if (view === 'trace') matrix.filter(event.target);
  });
  document.addEventListener('change', async (event) => {
    const x = event.target;
    try {
      if (x.id === 'round-selector') {
        matrix.reset();
        idx = Number(x.value);
        filter = 'all';
        resultFilter = 'all';
        render(true);
      }
      if (x.id === 'mobile-nav') navigate(x.value);
      if (x.id === 'result-filter') {
        resultFilter = x.value;
        render();
      }
      if (x.id === 'field-saveType') {
        $('vault-fields').disabled = x.value === 'plain';
        $('vault-fields').hidden = x.value === 'plain';
        $('plain-warning').hidden = x.value !== 'plain';
      }
      if (['policy', 'observed'].includes(x.name) && $('pair-preview')) {
        previewGeneration++;
        $('pair-preview').replaceChildren();
        $('form-error').hidden = true;
      }
      if (x.id === 'field-result' && $('issue-fields')) {
        $('issue-fields').hidden = x.value !== 'fail';
        $('issue-fields').disabled = x.value !== 'fail';
      }
      if (x.id === 'load-plan') {
        const f = x.files[0];
        x.value = '';
        if (!f) return;
        Engine.assert(f.size > 0 && f.size <= 1048576, '请选择小于 1 MiB 的判据模板');
        const template = Plans.read(Input.text(await f.arrayBuffer()));
        if (canReplace()) editMeta('new', template);
      }
      if (x.id === 'load-case') {
        const f = x.files[0];
        x.value = '';
        if (!f) return;
        Engine.assert(
          f.size > 0 && f.size <= 24 * 1024 * 1024,
          '请选择有效的工作档案。普通档案上限 16 MiB，加密档案上限 24 MiB。'
        );
        const text = Input.text(await f.arrayBuffer());
        const candidate = Input.json(text, '不是有效的工作档案 JSON');
        if (candidate?.format === Vault.format) {
          unlockDialog(candidate);
          return;
        }
        const s = await Engine.load(text);
        if (canReplace()) {
          setCase(s);
          notify('档案结构与摘要一致。复核人身份需独立确认。');
        }
      }
      if (x.id === 'rehash') {
        const f = x.files[0];
        if (!f) {
          $('hash-result').replaceChildren();
          return;
        }
        const e = current().evidence.find((q) => q.id === x.dataset.id),
          n = $('hash-result');
        n.textContent = '核对中…';
        const ok = f.size === e.bytes && (await Intake.inspect(f, 'fingerprint', '')).sha256 === e.sha256;
        if (!x.isConnected || x.files[0] !== f) return;
        n.textContent = ok ? '指纹一致，文件内容匹配。' : '指纹或大小不同，请核对原件。';
        n.className = ok ? 'hash-good' : 'hash-bad';
      }
    } catch (err) {
      errorMessage(err);
    }
  });
  dlg.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting || !modalHandler) return;
    const submit = e.target.querySelector('button[type=submit]');
    submitting = true;
    submit.disabled = true;
    previewGeneration++;
    const modalInputs = [...e.target.querySelectorAll('input[type=file]:enabled')];
    const data = new FormData(e.target);
    modalInputs.forEach((x) => (x.disabled = true));
    try {
      const handler = modalHandler;
      await handler(data);
      if (modalHandler === handler) dlg.close();
    } catch (err) {
      errorMessage(err);
    } finally {
      submitting = false;
      submit.disabled = false;
      modalInputs.forEach((x) => (x.disabled = false));
    }
  });
  dlg.addEventListener('close', () => {
    if (!dlg.open) {
      dlg.querySelectorAll('input[type=password]').forEach((x) => {
        x.value = '';
      });
      modalHandler = null;
      dlg.replaceChildren();
    }
  });
  dlg.addEventListener('cancel', (e) => {
    if (submitting) e.preventDefault();
  });
  window.addEventListener('beforeunload', (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!dlg.open) saveDialog();
    }
  });
  // The portable file never requests a server. Only the native loopback UI signals liveness.
  if (location.hostname === '127.0.0.1' && /^\/[0-9a-f]{48}\/$/.test(location.pathname)) {
    setInterval(
      () =>
        fetch('alive', {
          method: 'HEAD',
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
        }).catch(() => {}),
      35000
    );
  }
  try {
    setCase(await Demo.build());
  } catch (e) {
    root.innerHTML =
      '<div class="starting"><strong>工作台载入失败</strong><p>' +
      esc(e.message) +
      '</p><p>可尝试使用随附的本地桌面程序打开。</p></div>';
  }
})();
