'use strict';
// Compact, store-only Open XML writer. Every cell containing user data is
// explicitly typed as inline text. No macros, formulas or external relations.
const Office = (() => {
  const token = (s) => esc(String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, ''));
  const encode = (s) => new TextEncoder().encode(s);
  const join = (chunks) => {
    const out = new Uint8Array(chunks.reduce((a, b) => a + b.length, 0));
    let offset = 0;
    for (const b of chunks) {
      out.set(b, offset);
      offset += b.length;
    }
    return out;
  };
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    crcTable[i] = c >>> 0;
  }
  function crc32(b) {
    let v = 0xffffffff;
    for (const a of b) v = (v >>> 8) ^ crcTable[(v ^ a) & 255];
    return (v ^ 0xffffffff) >>> 0;
  }
  function header(n, pairs) {
    const b = new Uint8Array(n),
      dv = new DataView(b.buffer);
    for (const [pos, v, size] of pairs) {
      if (size === 4) dv.setUint32(pos, v, true);
      else dv.setUint16(pos, v, true);
    }
    return b;
  }
  function zip(files) {
    const blocks = [],
      central = [];
    let off = 0;
    for (const [name, source] of Object.entries(files)) {
      const data = source instanceof Uint8Array ? source : encode(source),
        path = encode(name),
        crc = crc32(data);
      const local = header(30, [
        [0, 0x04034b50, 4],
        [4, 20],
        [6, 2048],
        [12, 0x21],
        [14, crc, 4],
        [18, data.length, 4],
        [22, data.length, 4],
        [26, path.length],
      ]);
      const entry = header(46, [
        [0, 0x02014b50, 4],
        [4, 20],
        [6, 20],
        [8, 2048],
        [14, 0x21],
        [16, crc, 4],
        [20, data.length, 4],
        [24, data.length, 4],
        [28, path.length],
        [42, off, 4],
      ]);
      blocks.push(local, path, data);
      central.push(entry, path);
      off += local.length + path.length + data.length;
    }
    const cd = join(central),
      count = Object.keys(files).length;
    return join([
      ...blocks,
      cd,
      header(22, [
        [0, 0x06054b50, 4],
        [8, count],
        [10, count],
        [12, cd.length, 4],
        [16, off, 4],
      ]),
    ]);
  }
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const types = 'application/vnd.openxmlformats-officedocument.';
  const relations = (entries) =>
    xml +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    entries
      .map(([type, path], i) => `<Relationship Id="rId${i + 1}" Type="${rel}/${type}" Target="${path}"/>`)
      .join('') +
    '</Relationships>';
  const contentTypes = (items) =>
    xml +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    items
      .map(([path, type]) => `<Override PartName="/${path}" ContentType="${types}${type}+xml"/>`)
      .join('') +
    '</Types>';
  function dataset(s, idx, proof = null) {
    Engine.validate(s);
    const r = s.rounds[idx],
      m = r.meta,
      a = Engine.analysis(r),
      history = Engine.delta(s.rounds.slice(0, idx), r);
    const state =
      (s.demo ? '虚构样例 · 不可用于真实交付　' : '') + (a.checked ? '已记录复核' : '内部草稿 · 尚未复核');
    const meta = [
      ['状态', state],
      ['测评记录', m.code + ' · 第 ' + (idx + 1) + ' 轮'],
      ['本轮结论', a.conclusion],
      ['对象与版本', m.name + '　' + m.version],
      ['环境', m.env],
      ['测评期间', m.start + ' 至 ' + m.end],
      ['授权依据', m.authority],
      ['测评范围', m.scope],
      ['排除与限制', m.exclusions],
      ['项目判据', m.basis],
      [
        '判定分布',
        a.bins.ok +
          ' 项符合，' +
          a.bins.fail +
          ' 项不符合，' +
          a.gaps +
          ' 项待核对，' +
          a.bins.na +
          ' 项不适用',
      ],
      ['材料情况', r.evidence.length + ' 份证据，' + a.pending.length + ' 份有未决提示'],
      ['测评人', m.assessor],
      ['复核人', r.review?.by || '未复核'],
      ['复核意见', r.review?.note || '未登记'],
      ['复核时间', r.review?.at || '未登记'],
      [
        '结论边界',
        '仅反映登记的项目范围、证据与人工判据。不构成等保认证、法定测评或系统安全保证。姓名为录入记录，未经身份认证。',
      ],
      ['版本', VERSION + ' / ' + RULESET],
    ];
    if (proof) meta.push(['本轮 SHA-256', proof.roundDigest], ['历次记录 SHA-256', proof.historyDigest]);
    const controls = a.entries.map((c) => {
      const d = c.decision;
      return [
        c.id,
        TRACKS[c.track].name,
        c.title,
        c.criterion,
        LABELS[c.result],
        d?.note || '待登记',
        d?.basis || '待核对',
        d?.refs.map((id) => standard(id).number).join('、') || '未关联',
        d?.eids.join('、') || '未关联',
        d?.priority || '',
        d?.fix || '',
        d?.owner || '',
        d?.due || '',
      ];
    });
    const evidence = r.evidence.map((e) => [
      e.id,
      e.title,
      e.kind,
      e.source,
      e.date,
      e.bytes,
      e.sha256,
      e.summary,
      e.alerts.join(' '),
      Engine.evidenceStatus(r, e),
      r.decisions
        .filter((d) => d.eids.includes(e.id))
        .map((d) => d.id)
        .join('、'),
    ]);
    const follow = controls
      .filter((c) => c[4] === '不符合')
      .map((c) => [c[0], c[2], c[5], c[9], c[10], c[11], c[12], c[8], '本轮不符合']);
    for (const h of history.filter((x) => x.state !== '仍不符合')) {
      const d = Engine.row(r, h.id),
        old = Engine.row(s.rounds[idx - 1], h.id);
      follow.push([
        h.id,
        h.title,
        old.note,
        old.priority,
        old.fix,
        old.owner,
        old.due,
        d?.eids.join('、') || '无',
        h.state,
      ]);
    }
    const standards = m.standards.map((id) => {
      const st = standard(id);
      return [
        st.number,
        st.name,
        st.effective,
        st.use,
        r.decisions
          .filter((d) => d.refs.includes(id))
          .map((d) => d.id)
          .join('、') || '未关联',
        st.url,
      ];
    });
    const rounds = s.rounds
      .slice(0, idx + 1)
      .map((q, i) => [
        i + 1,
        q.meta.version,
        q.meta.env,
        q.meta.start,
        q.meta.end,
        Engine.analysis(q).conclusion,
        q.review?.by || '无',
      ]);
    return { m, r, a, state, meta, controls, evidence, follow, standards, rounds, history };
  }
  function workbook(s, idx, proof = null) {
    const d = dataset(s, idx, proof);
    const sheets = [
      ['项目摘要', ['字段', '登记内容'], d.meta, [22, 95]],
      [
        '逐项判定',
        [
          '编号',
          '方向',
          '检查项',
          '项目判据',
          '结果',
          '事实与理由',
          '条款或约定',
          '关联标准',
          '证据编号',
          '优先级',
          '整改要求',
          '责任人',
          '期限',
        ],
        d.controls,
        [14, 17, 33, 54, 16, 57, 34, 32, 24, 13, 46, 20, 17],
      ],
      [
        '证据索引',
        [
          '编号',
          '名称',
          '类型',
          '来源与原件索引',
          '核对日',
          '字节数',
          'SHA-256',
          '材料摘要',
          '提示',
          '处置',
          '关联项',
        ],
        d.evidence,
        [13, 30, 23, 39, 18, 16, 70, 56, 41, 46, 30],
      ],
      [
        '整改复测',
        ['编号', '问题', '事实', '优先级', '整改要求', '责任人', '期限', '本轮证据', '状态'],
        d.follow,
        [14, 33, 60, 15, 48, 22, 18, 26, 20],
      ],
      [
        '参考标准',
        ['标准编号', '名称', '实施日', '适用提示', '人工关联项', '官方题录地址'],
        d.standards,
        [24, 56, 18, 56, 32, 80],
      ],
      [
        '轮次',
        ['轮次', '版本', '环境', '开始', '结束', '结论', '复核人'],
        d.rounds,
        [12, 22, 30, 17, 17, 31, 24],
      ],
      ['本轮记录', ['UTC 时间', '活动'], d.r.events.map((e) => [e.at, e.text]), [32, 84]],
    ];
    return workbookSheets(sheets);
  }
  function baselineSheet({ baseline, compared, rows }) {
    return workbookSheets([
      [
        '对照明细',
        ['判据编号', '比较方式', '核对结果'],
        rows.map((row) => [
          row.id,
          { eq: '相等', gte: '不低于', lte: '不高于' }[row.op] || '计划外',
          row.state,
        ]),
        [48, 18, 20],
      ],
      [
        '材料摘要',
        ['字段', '内容'],
        [
          ['判据指纹', baseline.sha256],
          ['实测指纹', compared.sha256],
          ['核对摘要', compared.summary],
          ['说明', '仅列出代号与核对情况，未写入原始配置值。项目结论需人工判定及复核。'],
        ],
        [18, 82],
      ],
    ]);
  }
  function workbookSheets(sheets) {
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const files = { '_rels/.rels': relations([['officeDocument', 'xl/workbook.xml']]) };
    files['[Content_Types].xml'] = contentTypes([
      ['xl/workbook.xml', 'spreadsheetml.sheet.main'],
      ['xl/styles.xml', 'spreadsheetml.styles'],
      ...sheets.map((_, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', 'spreadsheetml.worksheet']),
    ]);
    files['xl/workbook.xml'] =
      xml +
      `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map(([name], i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
    files['xl/_rels/workbook.xml.rels'] = relations([
      ...sheets.map((_, i) => ['worksheet', 'worksheets/sheet' + (i + 1) + '.xml']),
      ['styles', 'styles.xml'],
    ]);
    files['xl/styles.xml'] =
      xml +
      `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/><color rgb="FF1A3347"/></font><font><b/><sz val="11"/><name val="Microsoft YaHei"/><color rgb="FFFFFFFF"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF175E5D"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDF4F5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3">${[0, 2, 3].map((n) => `<xf numFmtId="0" fontId="${n === 2 ? 1 : 0}" fillId="${n}" borderId="0" xfId="0" applyFill="1" applyAlignment="1" applyFont="1"><alignment vertical="center" wrapText="1"/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    sheets.forEach(([, heads, values, widths], i) => {
      const letter = (j) => String.fromCharCode(65 + j);
      const rows = [heads, ...values];
      const range = 'A1:' + letter(heads.length - 1) + rows.length;
      let content = `<worksheet xmlns="${ns}"><dimension ref="${range}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>`;
      rows.forEach((row, ri) => {
        const height = Math.min(
          409,
          Math.max(
            28,
            ...row.map(
              (v, j) =>
                String(v)
                  .split('\n')
                  .reduce(
                    (n, t) =>
                      n +
                      Math.max(
                        1,
                        Math.ceil(
                          [...t].reduce((m, k) => m + (k.charCodeAt(0) > 127 ? 2 : 1), 0) / (widths[j] - 3)
                        )
                      ),
                    0
                  ) *
                  19 +
                9
            )
          )
        );
        content += `<row r="${ri + 1}" ht="${height}" customHeight="1">`;
        row.forEach((val, ci) => {
          const ref = letter(ci) + (ri + 1),
            style = ri === 0 ? 1 : ri % 2 === 0 ? 2 : 0;
          const value = token(val).replace(/_([xX][A-Fa-f0-9]{4}_)/g, '_x005F_$1');
          content +=
            typeof val === 'number'
              ? `<c r="${ref}" s="${style}"><v>${val}</v></c>`
              : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${value}</t></is></c>`;
        });
        content += '</row>';
      });
      files['xl/worksheets/sheet' + (i + 1) + '.xml'] =
        xml +
        content +
        `</sheetData><autoFilter ref="${range}"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
    });
    return zip(files);
  }

  function docx(s, idx, proof = null) {
    const d = dataset(s, idx, proof),
      ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const files = { '_rels/.rels': relations([['officeDocument', 'word/document.xml']]) };
    files['[Content_Types].xml'] = contentTypes([
      ['word/document.xml', 'wordprocessingml.document.main'],
      ['word/styles.xml', 'wordprocessingml.styles'],
      ['word/footer1.xml', 'wordprocessingml.footer'],
    ]);
    files['word/_rels/document.xml.rels'] = relations([
      ['styles', 'styles.xml'],
      ['footer', 'footer1.xml'],
    ]);
    function run(v, opt = {}) {
      let style = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei"/>';
      if (opt.bold) style += '<w:b/>';
      style += `<w:color w:val="${opt.ink || '213B4A'}"/><w:sz w:val="${opt.size || 21}"/><w:szCs w:val="${opt.size || 21}"/>`;
      return (
        '<w:r><w:rPr>' +
        style +
        '</w:rPr>' +
        String(v)
          .split('\n')
          .map((x) => '<w:t xml:space="preserve">' + token(x) + '</w:t>')
          .join('<w:br/>') +
        '</w:r>'
      );
    }
    function p(v, opt = {}) {
      const pr =
        (opt.heading ? '<w:pStyle w:val="Heading1"/>' : '') +
        (opt.keep ? '<w:keepNext/>' : '') +
        (opt.newPage ? '<w:pageBreakBefore/>' : '') +
        `<w:spacing w:before="${opt.before ?? 0}" w:after="${opt.after ?? 80}" w:line="${opt.line || 305}" w:lineRule="auto"/>`;
      return '<w:p><w:pPr>' + pr + '</w:pPr>' + run(v, opt) + '</w:p>';
    }
    const title = (v, newPage = false) =>
      p(v, {
        heading: true,
        bold: true,
        size: 29,
        ink: '0D625A',
        before: 200,
        after: 130,
        keep: true,
        newPage,
      });
    const label = (v) => p(v, { bold: true, size: 23, ink: '123A4A', before: 180, keep: true });
    const fine = (v) => p(v, { ink: '496378', size: 18, line: 290, after: 65 });
    function grid(rows, widths, hasHeader = true) {
      const cell = (v, j, head, even) => {
        const fill = head ? '155E5B' : !hasHeader && !j ? 'E8F0F3' : even ? 'F5F8F9' : 'FFFFFF';
        return `<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="${widths[j]}"/><w:shd w:val="clear" w:fill="${fill}"/></w:tcPr>${p(v, { size: 19, line: 280, after: 20, bold: head || (!hasHeader && !j), ink: head ? 'FFFFFF' : '203D4D' })}</w:tc>`;
      };
      const lines = rows
        .map(
          (row, i) =>
            '<w:tr><w:trPr><w:cantSplit/>' +
            (i === 0 && hasHeader ? '<w:tblHeader/>' : '') +
            '</w:trPr>' +
            row.map((v, j) => cell(v, j, hasHeader && i === 0, i % 2 === 0)).join('') +
            '</w:tr>'
        )
        .join('');
      return (
        '<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="52" w:type="dxa"/><w:left w:w="95" w:type="dxa"/><w:bottom w:w="52" w:type="dxa"/><w:right w:w="95" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
        widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('') +
        '</w:tblGrid>' +
        lines +
        '</w:tbl>'
      );
    }
    let body = p('EnvFreePT   /   ' + d.state, { size: 21, ink: '0C6B60', bold: true });
    body += p('Web 安全测评记录', { size: 40, bold: true, line: 310, after: 90 });
    body += p(d.m.name + '  ·  ' + d.m.version + '   /   第 ' + (idx + 1) + ' 轮', {
      size: 23,
      ink: '466375',
    });
    body += p(d.a.conclusion, {
      size: 29,
      bold: true,
      ink: d.a.state === 'fail' ? 'A94227' : '175F5E',
      before: 130,
      after: 140,
    });
    body += grid(
      d.meta.filter(
        (x) =>
          !x[0].includes('SHA-256') && !['状态', '对象与版本', '本轮结论', '版本', '结论边界'].includes(x[0])
      ),
      [1820, 7780],
      false
    );
    body += p(' ', { size: 6, after: 60 });
    body += fine(
      '本记录依据项目组留存的材料及人工判据编制。未连接被测系统，不替代独立现场核实、合规认证或正式等级测评。复核人姓名为录入记录，未经身份认证。'
    );
    body += fine('此文档可编辑。发生争议时，需对照锁定轮次、受控原件及正式签署记录。');
    const n = d.controls.length,
      per = Math.ceil(n / Math.ceil(n / 6));
    for (const [i, c] of d.controls.entries()) {
      if (i % per === 0)
        body += title('01　逐项判定与责任　' + (i + 1) + '–' + Math.min(i + per, n) + ' / ' + n, true);
      body += label(c[0] + '　' + c[2] + '　 /　' + c[4]);
      body += p('判据　' + c[3], { ink: '496378', size: 19, keep: true, after: 50 });
      body += p('观察　' + c[5], { keep: true });
      body += fine('依据　' + c[6] + '　｜　标准　' + c[7] + '　｜　材料　' + c[8]);
      if (c[4] === '不符合')
        body += p('整改　' + c[9] + '优先级　 ·　 ' + c[11] + '　 ·　 ' + c[12] + '\n' + c[10], {
          ink: '993E24',
          size: 20,
        });
    }
    body += title('02　证据与材料摘要', true);
    body += fine('SHA-256 仅供核对内容。原件另行保存，摘要不能证明材料来源及真实性。');
    if (!d.evidence.length) body += p('本轮未登记材料。');
    const len = d.evidence.length,
      group = len ? Math.ceil(len / Math.ceil(len / 5)) : 1;
    for (const [j, e] of d.evidence.entries()) {
      if (j && j % group === 0) body += title('02　证据与材料摘要（续）', true);
      body += label(e[0] + '　' + e[1] + '　 /　' + e[2]);
      body += p(e[3] + '　 ·　 ' + e[4] + '　 ·　 ' + e[5] + ' 字节', {
        size: 19,
        ink: '496378',
        keep: true,
      });
      body += p(e[7], { keep: true });
      if (e[8] || Engine.linkedFail(d.r, e[0]).length)
        body += p([e[8], e[9]].filter(Boolean).join(' '), { size: 20, ink: 'A94227', keep: true });
      body += p('关联项　' + (e[10] || '无'), { size: 19, ink: '496378', keep: true });
      body += p('SHA-256   ' + e[6], { size: 17, ink: '0F5D59', after: 100 });
    }
    body += title('03　复测与参考依据', true);
    body += grid(
      [
        ['轮次', '版本', '测评期间', '结论', '复核人'],
        ...d.rounds.map((c) => [c[0], c[1], c[3] + ' 至 ' + c[4], c[5], c[6]]),
      ],
      [780, 1500, 2990, 2390, 1940]
    );
    body += label('上轮问题跟踪');
    body += d.history.length
      ? grid(
          [
            ['编号', '问题', '本轮处理', '本轮证据'],
            ...d.history.map((t) => [t.id, t.title, t.state, Engine.row(d.r, t.id)?.eids.join('、') || '无']),
          ],
          [1150, 3400, 2450, 2600]
        )
      : p('没有从上轮转入的问题。');
    body += label('参考国标题录');
    body += d.standards.length
      ? grid(
          [['编号', '标准名称', '人工关联项'], ...d.standards.map((z) => [z[0], z[1], z[4]])],
          [2370, 5140, 2090]
        )
      : p('未选用国标题录。');
    body += label('结论规则与限制');
    body += p(
      '参考题录不等于正式条款覆盖。不符合项优先列出，未核实材料及证据缺口单独记录。仅在本轮所有适用项均有证据、提示均有处置且已录入独立复核后，才能给出限定范围的肯定结论。'
    );
    if (proof) {
      body += fine('本轮 SHA-256　' + proof.roundDigest);
      body += fine('历次记录 SHA-256　' + proof.historyDigest);
    }
    body += fine('判定规则　' + RULESET + '　 /　 生成工具　EnvFreePT ' + VERSION);
    const section =
      '<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="970" w:right="1153" w:bottom="1020" w:left="1153" w:header="470" w:footer="510" w:gutter="0"/></w:sectPr>';
    files['word/document.xml'] =
      xml + `<w:document xmlns:w="${ns}" xmlns:r="${rel}"><w:body>${body}${section}</w:body></w:document>`;
    files['word/styles.xml'] =
      xml +
      `<w:styles xmlns:w="${ns}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>`;
    files['word/footer1.xml'] =
      xml +
      `<w:ftr xmlns:w="${ns}"><w:p>${run('EnvFreePT   /   ' + d.state + '     ·     ' + d.m.code + '     /     ' + (idx + 1) + '    ·    ', { size: 16, ink: '476379' })}<w:fldSimple w:instr="PAGE"/><w:r><w:t xml:space="preserve"> / </w:t></w:r><w:fldSimple w:instr="NUMPAGES"/></w:p></w:ftr>`;
    return zip(files);
  }
  return { docx, workbook, baselineSheet, workbookSheets, zip };
})();
