'use strict';
// Only human-selected files enter this adapter. Never echo whole lines or
// unexpected field values in errors: these may contain confidential data.
const Input = (() => {
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  function text(bytes) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('文件不是有效的 UTF-8，请从原系统重新导出。');
    }
  }

  // Compare the decimal significand and scale before and after native
  // conversion. This rejects silently rounded thresholds while accepting
  // equivalent notation such as 1.00, 1e0 and 0.10e1.
  function decimal(raw) {
    const [coefficient, exponent = '0'] = raw.split(/[eE]/);
    const sign = coefficient.startsWith('-') ? '-' : '';
    const [whole, fraction = ''] = coefficient.slice(sign.length).split('.');
    const digits = (whole + fraction).replace(/^0+/, '');
    if (!digits) return '0';
    const significant = digits.replace(/0+$/, '');
    return (
      sign + significant + 'e' + (Number(exponent) - fraction.length + digits.length - significant.length)
    );
  }
  function reliable(raw, n) {
    if (raw.length > 512 || !Number.isFinite(n) || (Number.isInteger(n) && !Number.isSafeInteger(n)))
      return false;
    return String(n) === raw || decimal(raw) === decimal(String(n));
  }
  // Native JSON.parse provides the syntax check. Then walk string tokens
  // explicitly, so duplicate keys (including escaped aliases) are not
  // silently overwritten. Skip value strings without unescaping them.
  function json(source, message = 'JSON 格式有误') {
    check(typeof source === 'string', message);
    let value;
    try {
      value = JSON.parse(source);
    } catch {
      throw new Error(message);
    }
    const stack = [];
    let keys = 0;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (ch === '"') {
        const start = i++;
        while (i < source.length && source[i] !== '"') {
          if (source[i] === '\\') i++;
          i++;
        }
        let end = i + 1;
        while (end < source.length && /[\t\n\r ]/.test(source[end])) end++;
        if (source[end] === ':') {
          check(i - start <= 2049 && ++keys <= 400000, 'JSON 字段过多或字段名过长');
          const key = JSON.parse(source.slice(start, i + 1));
          const seen = stack.at(-1);
          check(seen && !seen.has(key), '同一对象存在重复 JSON 字段，已停止读取');
          seen.add(key);
        }
      } else if (ch === '{' || ch === '[') {
        check(stack.length < 80, 'JSON 嵌套层级超过 80 层');
        stack.push(ch === '{' ? new Set() : null);
      } else if (ch === '}' || ch === ']') {
        stack.pop();
      } else if (ch === '-' || (ch >= '0' && ch <= '9')) {
        const start = i;
        while (i + 1 < source.length && /[-+eE.0-9]/.test(source[i + 1])) i++;
        const raw = source.slice(start, i + 1),
          n = Number(raw);
        check(reliable(raw, n), 'JSON 数值超出可可靠处理的范围，请改用规范文本或缩小单位');
      }
    }
    return value;
  }

  const headers = {
    policy: ['policyId', 'id', 'op', 'type', 'expected'],
    observed: ['policyId', 'sampleVersion', 'id', 'type', 'observed'],
    coverage: ['sampleVersion', 'id', 'status', 'openFindings', 'disputed'],
  };
  function table(raw, schema) {
    const fields = headers[schema];
    check(Array.isArray(fields), 'CSV 类型不受支持');
    const s = raw.replace(/^\uFEFF/, '');
    check(s && !/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(s), 'CSV 为空或带有控制字符');
    const rows = [];
    let i = 0;
    while (i < s.length) {
      check(rows.length <= 2000, 'CSV 记录超过 2,000 条');
      const cells = [];
      for (;;) {
        let str = '';
        if (s[i] === '"') {
          i++;
          for (;;) {
            check(i < s.length, 'CSV 引号未闭合');
            if (s[i] !== '"') str += s[i++];
            else if (s[i + 1] === '"') {
              str += '"';
              i += 2;
            } else {
              i++;
              break;
            }
            check(str.length <= 500, 'CSV 单元格过长');
          }
          check(i === s.length || /[\r\n,]/.test(s[i]), 'CSV 引号后有无效内容');
        } else {
          const start = i;
          while (i < s.length && !/[\r\n,]/.test(s[i])) {
            check(s[i] !== '"' && i - start < 500, 'CSV 引号位置错误或单元格过长');
            i++;
          }
          str = s.slice(start, i);
        }
        cells.push(str);
        check(cells.length <= fields.length, 'CSV 第 ' + (rows.length + 1) + ' 条记录多出列');
        if (s[i] !== ',') break;
        i++;
      }
      check(cells.length === fields.length, 'CSV 第 ' + (rows.length + 1) + ' 条记录缺少列');
      rows.push(cells);
      if (s[i] === '\r') i++;
      if (s[i] === '\n') i++;
    }
    check(
      rows.length > 1 && fields.every((v, i) => v === rows[0][i]),
      'CSV 表头不符或没有数据，请按随附样例填写'
    );
    return rows.slice(1).map((a) => Object.fromEntries(a.map((v, i) => [fields[i], v])));
  }
  function typed(type, value, missing) {
    check(['boolean', 'number', 'string'].includes(type), 'CSV 类型只接受 boolean、number 或 string');
    if (missing && value === '') return null;
    if (type === 'boolean') {
      check(['true', 'false'].includes(value), '布尔值须为 true 或 false');
      return value === 'true';
    }
    if (type === 'number') {
      check(
        /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(value) &&
          value.replace(/[-.]/g, '').replace(/^0+/, '').length <= 15,
        '数值应为十进制，最多 15 位有效数字'
      );
      const n = Number(value);
      check(reliable(value, n), '数值超出可可靠处理的范围');
      return n;
    }
    check(value.trim() && value.length <= 200, '文本判据或实测值为空或过长');
    return value;
  }
  function csv(raw, role) {
    const rows = table(raw, role);
    const { policyId, sampleVersion } = rows[0];
    check(
      rows.every((r) => r.policyId === policyId && r.sampleVersion === sampleVersion),
      'CSV 内有不同判据或样品版本'
    );
    if (role === 'coverage') {
      return {
        format: 'eft.coverage/1',
        sampleVersion,
        records: rows.map((r) => {
          const count = (v) => {
            check(/^(0|[1-9][0-9]{0,6})$/.test(v), '计数须为非负整数');
            return Number(v);
          };
          return {
            id: r.id,
            status: r.status,
            openFindings: count(r.openFindings),
            disputed: count(r.disputed),
          };
        }),
      };
    }
    if (role === 'policy')
      return {
        format: 'eft.policy/1',
        policyId,
        records: rows.map((r) => ({ id: r.id, op: r.op, expected: typed(r.type, r.expected, false) })),
      };
    return {
      format: 'eft.observed/1',
      policyId,
      sampleVersion,
      records: rows.map((r) => ({ id: r.id, observed: typed(r.type, r.observed, true) })),
    };
  }
  function document(bytes, filename, role) {
    const raw = text(bytes);
    return /\.csv$/i.test(filename) ? csv(raw, role) : json(raw, '请选择有效的 UTF-8 JSON 或对应格式的 CSV');
  }
  return { text, json, csv, document };
})();
