# EnvFreePT · Web 安全测评工作台

面向 Web 系统验收、基线核查、授权黑盒报告复核和代码审查记录整理。把样品版本、适用判据、原件指纹、人工判断和整改复测放在一份可携带的档案里。**缺少必要证据时，报告会明确写出缺口。**

[下载 v0.3.0-rc.1](https://github.com/logicGG/EnvFreePT-Windows/releases/tag/v0.3.0-rc.1) · [快速上手](docs/quickstart.md) · [文档目录](docs/README.md) · [查看示例报告包](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-examples.zip) · [更新记录](CHANGELOG.md)

![虚构项目总览，10 项已判定，1 项不符合，尚待复核](docs/images/overview.jpg)

## 选择下载

当前为候选版。桌面启动器自带页面和全部业务逻辑，通过系统浏览器显示中文图形界面。无需安装 Go、Node.js、Python、数据库或外部安全工具。运行时需要支持 Web Crypto 的现代浏览器。

| 系统 | x64 | ARM64 | 解压后的入口 |
| --- | --- | --- | --- |
| Windows | [下载 x64](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-Windows-x64.zip) | [下载 ARM64](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-Windows-ARM64.zip) | `EnvFreePT.exe` |
| macOS | [下载 Intel](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-macOS-x64.zip) | [下载 Apple 芯片](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-macOS-ARM64.zip) | `EnvFreePT.app` |
| Linux | [下载 x64](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-Linux-x64.zip) | [下载 ARM64](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-Linux-ARM64.zip) | `./EnvFreePT` |

- 只需浏览器时，可选 [便携包](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-portable.zip) 或 [单文件 HTML](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT.html)。受管终端可能禁止本地 HTML，请使用经批准的启动方式。
- 六个系统包和便携包均附带 3 个虚构项目、样例原件、10 种方案和 `EnvFreePT-Manual.html`。另可下载 [离线手册](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Manual.html) 和 [工作台源码包](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/EnvFreePT-Web-0.3.0-rc.1-source.zip)。
- 先核对 [SHA256SUMS.txt](https://github.com/logicGG/EnvFreePT-Windows/releases/download/v0.3.0-rc.1/SHA256SUMS.txt) 和可信来源。当前未做发布者代码签名或 macOS 公证。Linux x64 已实际运行。Windows x64 在 Wine、Linux ARM64 在 QEMU 下通过流程测试，其余三个目标只做编译和结构检查。[查阅测试边界](docs/validation.md)

## 第一次打开

1. 先看“青禾协作门户”演示。BL-03 的实测记录是 90 天，虚构验收单要求至少 180 天。点击“逐项判定”查看材料和依据。
2. 打开 [复测档案](fixtures/demo-retest.eft.json)，切换第一轮和第二轮，在“依据对照 → 历次问题”查看它何时关闭。
3. 打开 [缺件档案](fixtures/demo-gaps.eft.json)。尽管已确认问题为零，仍有 3 项缺证。导出补证清单，查看为什么这轮不能锁定。
4. 开始正式工作时，点击“新建项目”或选择“范围与依据 → 内置方案”。演示档案会一直保留虚构标记。

**离开前用 Ctrl / ⌘ + S 导出加密档案，并确认能重新打开。** 默认数据仅在当前标签页内。原件由项目组另行保管。已启用的加密恢复副本也不含未提交的表单。完整报告、工作台账和交接 ZIP 均为明文。

## 一次测评怎样完成

| 阶段 | 可做的工作 | 留下的记录 |
| --- | --- | --- |
| 受理和计划 | 确认授权、版本、范围、限制，选用方案和单位判据 | 可复用的判据模板 |
| 整理证据 | 比对批准基线与实测材料，核对已有黑盒记录，汇总 SARIF 和组件清单 | 原件 SHA-256、偏差、缺项和来源 |
| 判断与补件 | 将实际条款、材料、观察事实逐项关联，核实提示 | 对照底稿、补证回执和整改要求 |
| 复核与交接 | 由另一名复核人核查后锁定，再逐一核对原件 | HTML、Word、Excel、可核验的交接包 |
| 整改复测 | 封存往轮，重新登记证据，跟踪未关闭和再发问题 | 跨轮次记录与复测结论 |

内置 **10 种方案、38 条不重复的工作判据、13 项国内推荐性国家标准题录**。主题建议与人工实际引用分开统计。[选择方案](docs/profiles.md) · [国标题录和官方链接](docs/standards.md) · [导入格式与限制](docs/formats.md)

工作台只处理人员选择的本地材料，不连接被测系统、不执行样品或主动渗透测试。代码审查功能整理已有审查记录、SARIF 结果与组件清单。判据适用性、证据真实性、抽样充分性和签发权限由项目组确认。报告适用于内部工作记录，不能代替法定测评、认证或电子签章。

## 开发与维护

```sh
go build -buildvcs=false -trimpath -o EnvFreePT .
python3 scripts/check.py
python3 scripts/release.py dist/release
```

第一条只需 Go 标准库。完整检查和打包还需 Python 与 Node.js。构建脚本只在本地生成文件。[构建说明](docs/build.md) · [架构](docs/architecture.md) · [维护流程](docs/maintenance.md) · [贡献指南](CONTRIBUTING.md) · [安全反馈](SECURITY.md)

仓库沿用 `EnvFreePT-Windows` 名称。早期存入的三个第三方可执行文件保留原状，工作台不调用它们，工作台发布包和独立源码包也不包含它们。请从 Releases 中选取上表列出的文件。
