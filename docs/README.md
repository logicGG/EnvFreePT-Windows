# 文档与阅读路线

EnvFreePT 用于将已取得的 Web 测评材料整理成可复核的工作记录。建议先用虚构案例跑完初测、补证、复测和交接，再决定如何接入单位流程。

## 按工作找入口

| 我现在要做什么 | 先看 | 接着看 |
| --- | --- | --- |
| 第一次运行，选版本和开样例 | [快速上手](quickstart.md) | [启动与常见问题](troubleshooting.md) |
| 接收一个新 Web 系统 | [选择方案](profiles.md) | [标准目录](standards.md) |
| 核对基线、黑盒或代码审查材料 | [填写与导入格式](formats.md) | [完整操作](user-guide.md) |
| 确认一项判定能否复核 | [结论与验证边界](validation.md) | [试用验收表](acceptance.md) |
| 恢复项目、移交材料或选择脱敏方式 | [数据保护](security.md) | [故障排查](troubleshooting.md) |
| 从源码构建或检查变更 | [构建与发布](build.md) | [架构与扩展](architecture.md) |
| 接手维护和发布 | [维护流程](maintenance.md) | [版本记录](../CHANGELOG.md) |

## 文件从哪里找

- 下载 [系统包或便携包](https://github.com/logicGG/EnvFreePT-Windows/releases/tag/v0.3.0-rc.1) 后完整解压。`EnvFreePT-Manual.html` 内含目录、正文和截图，无需网络。浏览器可用查找和打印。目录中的题录来源、GitHub 发布页需要主动打开外链。
- `fixtures/` 只含虚构资料。`demo-*.eft.json` 是可打开的项目，`plans/` 是可复用方案，`round-1/`、`round-2/`、`gaps/` 是逐轮原件。实际原件应放在其他受控位置。
- 示例报告包在 `reports/` 目录放了 20 份样例。`first` 指已复核的初测，`retest` 指已复核的第二轮，`gaps` 指未锁定的缺件草稿。`summary` 是统计汇总，`trace` 是内部对照底稿，`requests` 是补证清单，`handoff` 是交接包。只有示例报告包含此目录。
- 单独下载的工作台 HTML 可独立运行。单独下载的手册 HTML 可独立阅读。需要示例原件或本地模板链接时，请使用完整的 ZIP 包。

请在提交问题前查看 [安全反馈说明](../SECURITY.md)。开发变更约定见 [贡献指南](../CONTRIBUTING.md)。
