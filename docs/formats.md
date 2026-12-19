# 输入与输出格式

导入前确认文件属于当前授权范围，保留原件和真实版本信息。所有结构化材料用 UTF-8 编码，允许 UTF-8 BOM。样例均为虚构数据。

## 读取方式与数量上限

| 对象 | 限制 | 说明 |
| --- | --- | --- |
| 仅登记指纹 | 非空，每份最多 64 MiB | 任何扩展名。读取原始字节计算 SHA-256，不解析文件类型 |
| 结构化材料 | 每份最多 8 MiB | 自动识别 `.json`、`.sarif`、`.csv`，其他扩展名自动模式只算指纹 |
| 双文件基线 | 每份最多 8 MiB，分别至多 2,000 条 | 可混用 JSON、CSV，编号按区分大小写匹配 |
| 覆盖清单 | 1 至 2,000 条 | 同一文件只能有一个样品版本 |
| 批量核对 | 1 至 250 份，总计最多 512 MiB | 按文件字节核对，不依赖名称和顺序 |
| 判据模板 | 1 MiB | 内置和扩展判据合计每轮至多 100 条 |
| 工作档案 | 普通 16 MiB，加密 24 MiB | 最多 30 轮，每轮 200 份材料、100 条判定、1,000 条活动 |
| 复核交接包 | 64 MiB | 要求本轮全部原件可在一次批量核对中完整匹配 |

大小按二进制 MiB 计算。原件即使只改变换行、BOM 或空白也会改变指纹。工作台会在保留修改前预检普通档案大小。超过容量时保留当前档案，另行安排分项目归档。结构化录入严格检查版本、类型和编号，无法确认时停止读取。

JSON 禁止重复字段，包括转义后的同名字段。嵌套最多 80 层，字段总数最多 400,000。超出安全整数、转换后十进制数值发生变化或非有限数会被拒绝。输入高精度量时，可先依据项目约定换成较小单位的安全整数。不要自行舍入判据。工作台自有 `eft.*` 材料不接受无关字段。对外部 SARIF、SBOM 只核对使用到的字段。

## 基线判据和实测值

[批准判据 JSON](../fixtures/baseline-policy.json) 与 [实测 JSON](../fixtures/baseline-observed.json) 成对使用。下面是只保留一条的完整例子。

```json
{
  "format": "eft.policy/1",
  "policyId": "QH-01-r3",
  "records": [
    {"id": "audit_retention_days", "op": "gte", "expected": 180}
  ]
}
```

```json
{
  "format": "eft.observed/1",
  "policyId": "QH-01-r3",
  "sampleVersion": "2.4.0",
  "records": [
    {"id": "audit_retention_days", "observed": 90}
  ]
}
```

- `policyId` 长度为 1 至 64，记录 `id` 长度为 1 至 48。只用 ASCII 字母、数字、下划线、短横线和点。文件内记录编号不得重复。判据至少有一条记录。
- 两份 `policyId` 必须相同。实测 `sampleVersion` 与本轮版本须完全相同，包括大小写。判据和实测文件不能相互夹带另一方的比较字段。
- `eq` 表示严格相等，也是 JSON 省略 `op` 时的默认方式。`gte` 表示实测值不小于预期，`lte` 表示实测值不大于预期。后两种仅适用数字。布尔值、数值和非空文本各自比较，不做类型转换。文本最多 200 个 UTF-16 码元。
- 未提供实测记录、缺少 `observed` 或其值为 `null` 均记为缺失。多出的编号列为计划外，单独提示。预览最多展示十行，例外优先。Excel 明细包含全部编号和状态，无批准值或实测原值。
- [单文件样例](../fixtures/round-1/baseline.json) 使用 `eft.baseline/1`，顶部是 `format`、`sampleVersion`、`records`，行中同时给出 `id`、`expected`、可选 `op` 和实测 `observed`。同一来源提供两方数据时要另核实批准状态。

## CSV 表头与类型

CSV 必须使用英文逗号，首行的拼写、大小写和顺序固定。禁止多列、缺列和混合版本。可使用 LF 或 CRLF。字段含逗号、引号或换行时用双引号包起，内部双引号重复写两次。单元格最多 500 个 UTF-16 码元。请在电子表格中将版本、编号列设为文本，防止被改写成日期或数值。

[批准件 CSV](../fixtures/baseline-policy.csv) 的开头

```csv
policyId,id,op,type,expected
QH-01-r3,change_record,eq,boolean,true
QH-01-r3,audit_retention_days,gte,number,180
```

[实测 CSV](../fixtures/baseline-observed.csv) 的开头

```csv
policyId,sampleVersion,id,type,observed
QH-01-r3,2.4.0,change_record,boolean,true
QH-01-r3,2.4.0,audit_retention_days,number,90
```

`type` 仅可为 `boolean`、`number` 或 `string`。布尔值只能是小写 `true` 和 `false`。数值为普通十进制，最多 15 位有效数字，不用指数或千分位。空实测格记为缺失，批准值不能为空。

## 已有授权黑盒材料

[汇总样例](../fixtures/round-1/blackbox.json) 使用 `eft.blackbox/1`。顶部包含 `format`、`sampleVersion`、`planned`、`executed`、`openFindings`、`disputed`。计划数大于零，完整执行数不得大于计划数。所有计数均须为 0 至 1,000,000 的整数。

[覆盖清单 JSON](../fixtures/coverage.json) 使用 `eft.coverage/1`。顶部为 `format`、`sampleVersion`、`records`，每条需要 `id`、`status`、`openFindings`、`disputed`。也可直接导入 [覆盖清单 CSV](../fixtures/coverage.csv)。

```csv
sampleVersion,id,status,openFindings,disputed
2.4.0,WEB-01,done,0,0
2.4.0,WEB-02,done,1,0
2.4.0,WEB-03,partial,0,1
2.4.0,WEB-04,blocked,0,0
2.4.0,WEB-05,skipped,0,0
```

示例计划 5 项，仅 `done` 的 2 项计入完整执行。`partial`、`blocked`、`skipped` 分别对应部分执行、受阻、跳过。各行未关闭和争议数量分别汇总，合计也不得超出计数上限。跨行重复问题应先按项目口径去重。工具保留计数与最多十个待核编号，执行细节、授权边界和问题处置以原报告为准。

## 代码审查资料和组件清单

| 格式 | 计数与提示 | 人员仍需核实 |
| --- | --- | --- |
| [SARIF 2.1.0](../fixtures/round-1/review.sarif) | 1 至 100 次运行，每次最多 20,000 条结果。按 error、warning、note、none 和未标注计数。非空提示、缺结果、未声明运行成功均要求核实 | 送审构建、范围、覆盖、工具异常、人工裁定和复核结论 |
| [CycloneDX JSON](../fixtures/round-1/sbom.json) | 1.4 至 1.7，顶层 components 最多 20,000 条。统计缺名称、版本、许可字段，嵌套项另提示 | 组件清单对应的交付版本、嵌套关系和实际使用 |
| SPDX JSON | SPDX-2.2、SPDX-2.3，顶层 packages 最多 20,000 条。检查 name、versionInfo、licenseDeclared 或 licenseConcluded | 许可是否适用、组件来源及完整清单 |

SARIF 按运行读取 `tool.driver.name`、`results`、`invocations[].executionSuccessful` 等。结果需有可识别的消息字段，不保留代码、消息和路径。空结果不能代替运行成功证明。组件中的 `NONE` 或 `NOASSERTION` 不算明确声明。外部格式没有通用的样品版本绑定机制，请在材料来源里记录提交、构建和送审文件之间的对应关系。

## 模板和项目档案

- [判据模板](../fixtures/web-plan.json) 使用 `eft.plan/1`。五个字段为 `format`、`rules`、`tracks`、`standards`、`extra`。方向是 BL、BB、CR、PI。扩展项包含 `id`、`title`、`criterion`、`hint`、`refs`、`optional`、`track`。编号从 X-001 到 X-999，不得重复。只接受声明式字段。
- 普通档案 `envfreept.web/1` 含 `format`、`sha256` 和字符串 `payload`。摘要对应 payload 解码为字符串后的 UTF-8 字节。里面是 `schema`、`rules`、`demo`、`rounds`。每轮含 `meta`、`items`、`evidence`、`decisions`、`review`、`events`。档案会检查判据、引用关系、人员记录、轮次边界与复核条件。规则集为 `web-cn-2026.12-r1`。
- 加密档案 `envfreept.sealed/1` 含 `format`、`salt`、`iv`、`ciphertext`。采用浏览器标准 Web Crypto，PBKDF2-HMAC-SHA-256 迭代 600,000 次，随机盐 16 字节。AES-256-GCM 使用 12 字节随机 IV、128 位认证标签，版本标识为附加认证数据。解密后的内容仍按普通档案规则核验。
- `eft.inventory/1` 记录本轮摘要、时间、所选数量、命中、缺失、额外、重复、不可读计数及分项匹配状态。文件名和原件内容不进入该清单。

## 交接 ZIP

`envfreept.handoff/1` 固定包含 `manifest.json`、`report.html`、`record.docx`、`ledger.xlsx`、`inventory.json`。清单记录工作台和规则版本、轮次、演示标志、结论状态、生成和核对时间、本轮及历次记录摘要、其余四个成员的名称、长度和 SHA-256。ZIP 采用固定顺序和无压缩存储便于复现。核对方式见 [数据保护](security.md)。

## 外部格式参考

- [OASIS SARIF 2.1.0 JSON Schema](https://github.com/oasis-tcs/sarif-spec/blob/d428b42f8d4770c02cad2978d55b17252462eb2b/sarif-2.1/schema/sarif-schema-2.1.0.json)
- [CycloneDX 1.6 JSON Schema](https://github.com/CycloneDX/specification/blob/e833d732337dd33aceb45ff1991f896796f1e5e7/schema/bom-1.6.schema.json)
- [SPDX 2.3 JSON Schema](https://github.com/spdx/spdx-spec/blob/aadf3b0b8dbbabdb4d880b0fc714255fea436ff7/schemas/spdx-schema.json)
