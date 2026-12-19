# 构建与发布

## 工具版本

运行已解压的系统包只需目标平台支持的桌面环境和现代浏览器。开发时分三层准备环境。

| 工作 | 需要的工具 | 本版实际使用 |
| --- | --- | --- |
| 编译本机工作台 | Go 1.25 或更高，标准库 | 官方 Go 1.27.5 |
| 核心测试、示例与跨平台打包 | 上述 Go、Node.js 22 或更高、Python 3.10 或更高 | Node.js 24.22.3，Python 3.12.14 |
| 浏览器验收 | 另备 Python Playwright 和本地 Chromium，可通过 `BROWSER_BIN` 指定浏览器 | Linux x64 无界面 Chromium 156 |

Go 模块没有外部依赖，前端无需 npm 安装，发布脚本只使用 Python 标准库。Playwright 仅用于界面验收。首次使用开发工具前请按组织要求核实来源。优先使用发布页的工作台源码 ZIP，或在仓库根目录操作。历史第三方二进制不参与构建。

## 本地编译与命令行

```sh
go test -buildvcs=false ./...
go vet -buildvcs=false ./...
go build -buildvcs=false -trimpath -o EnvFreePT .
./EnvFreePT --version
./EnvFreePT --verify fixtures/demo-first.eft.json
./EnvFreePT --html workbench-local.html
```

Windows 可将输出改为 `EnvFreePT.exe`。桌面发布版的 Windows 启动器使用 GUI 子系统，通常看不到标准输出。需要命令行时用上述控制台方式编译。macOS 命令行入口在 `EnvFreePT.app/Contents/MacOS/EnvFreePT`。

| 选项 | 作用 |
| --- | --- |
| 无参数 | 随机回环端口启动本机服务，尝试打开系统默认浏览器 |
| `--no-open` | 在控制台打印临时会话地址，不主动打开浏览器 |
| `--version` | 打印版本后退出 |
| `--html 文件名` | 生成独立页面，只创建新文件，拒绝覆盖 |
| `--verify 文件名` | 核对明文档案外层字段、payload 基本格式与摘要。深层判定规则和加密档案请在界面中检查 |
| `--verify-handoff 文件名` | 检查原始 ZIP 的五个成员、清单结构、长度与内容摘要。不会提取或运行文件 |
| `--expect-sha256 摘要` | 只与交接核对同时使用，额外确认预先取得的完整 ZIP 摘要 |

这些动作互斥，失败以非零状态退出。核对示例可先运行 `node tests/report.cjs dist/reports`，再执行以下命令。

```sh
./EnvFreePT --verify-handoff dist/reports/retest.handoff.zip
```

如另有独立渠道传来的可信摘要，在同一命令后加 `--expect-sha256` 和 64 位十六进制摘要。单靠文件内的清单无法证明来源。图形界面还会使用原始档案复现交接包。

## 可重复检查

```sh
python3 scripts/check.py
python3 scripts/check.py --browser
```

第一条在临时目录复制清单内源码，检查文档链接、标准题录、方案、嵌入资源、Go 格式与测试、所有 JavaScript 测试、合成资料再生成、报告结构与命令行。脚本不会更新当前目录的案例。

第二条在相同检查后运行界面测试。运行时需要本机端口和浏览器进程权限。只有终端允许打开本地 HTML 时再附加 `--check-file-url`。无此参数时独立 HTML 内容在离线模拟本机来源运行。目录授权 UI 使用 Chromium 临时私有文件系统代替，另按 [验收表](acceptance.md) 测真实目录。

分步排查可执行以下命令。

```sh
node tests/engine.test.cjs
node tests/input.test.cjs
node tests/handoff.test.cjs
node tests/recovery.test.cjs
node tests/trace.test.cjs
node tests/sanity.cjs dist/regenerated
node tests/report.cjs dist/reports
python3 tests/gui_e2e.py ./EnvFreePT dist/gui
python3 tests/workflow_e2e.py ./EnvFreePT dist/workflow
python3 tests/portable_e2e.py workbench-local.html dist/portable
```

`tests/sanity.cjs` 省略输出位置会重写源码树中的合成案例。日常验证请传独立的临时目录。示例报告生成器使用固定合成时间保证字节可重现。工作台实际导出的报告使用当前终端时间。

## 本地制作候选包

```sh
python3 scripts/release.py dist/release
python3 scripts/verify_release.py dist/release
```

目标目录须为新目录或空目录，避免覆盖已有发布物。脚本在隔离目录复制允许的文件，关闭 Go 模块下载和 cgo，固定编译路径、ZIP 顺序、权限和归档时间。Windows 选用 GUI 子系统，macOS 生成应用包，Linux 核对静态 ELF。`scripts/inspect.go` 检查目标架构、模块、Go 元数据和平台文件头。

| 产物 | 内容 |
| --- | --- |
| 六个系统和架构 ZIP | 自有启动器、离线页面、手册、演示资料、构建记录、Go 版权信息、包内校验清单 |
| `-portable.zip` | 页面、手册、文档和全部合成资料，无启动器 |
| `-examples.zip` | 20 个示例输出、手册、原件和项目档案 |
| `-source.zip` | 允许清单内的工作台源码、测试、文档和合成资料 |
| `EnvFreePT.html` 与 `EnvFreePT-Manual.html` | 独立工作台和无脚本手册 |
| `builds.json` 与 `SHA256SUMS.txt` | 平台与程序摘要、外层文件校验清单 |

发布前复核六个包、代码与说明，解开自制源码包再用相同版本工具链构建到另一目录，比较两份 SHA256SUMS.txt。不同 Go、Python 或 zlib 版本可能改变输出。`scripts/verify_release.py` 针对当前源码与可信本地构建目录，要求文件列表完全匹配。它不执行包内启动器。

脚本不会上传文件、更新 Git 引用、签名或创建 Release。正式发布事项见 [维护流程](maintenance.md)。
