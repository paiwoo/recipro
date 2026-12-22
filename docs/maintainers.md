# 构建与维护

## 在新目录复测

需要 Python 3.10+、Node.js 22.20+ 和支持现代 JavaScript 的桌面浏览器。除重新绘制图标外，构建无需 npm 或 pip 依赖。Python 在某些系统上使用 `python3` 命令。请在仓库根目录执行。

~~~sh
python scripts/build.py
python scripts/verify.py release --rebuild
~~~

构建脚本先做语法检查和 Node 测试，随后从明确的[文件清单](../scripts/release_files.py)生成两个 ZIP、两个独立 HTML 和 `SHA256SUMS`。版本来自 [manifest.json](../extension/manifest.json)。追加 `--out release/rc1` 可以切换输出目录。请在空目录中生成待发布文件。

验证脚本核对校验值、文件名、版本、MIT 文本、ZIP 内逐个文件及本地文档链接。`--rebuild` 会在发布目录下的临时子目录中复原经当前源文件逐项核对的源码包，重新测试与构建，比对两次输出。校验基准为同一版本的可信源码。不要对来历不明的项目运行脚本。

~~~sh
node --test tests/*.test.cjs
node tests/fixtures.cjs
node scripts/preview.mjs
~~~

这三条命令分别用于单独运行测试、生成虚构归档和生成两个 HTML。打开 `release/recipro-demo.html` 试选 5 人，再打开 `release/recipro-offline.html` 依次导入 `qa/first.zip`、`qa/second.zip`，检查“取关了我”从 0 变为 1。用 `qa/broken.zip` 验证既有结果仍在。预期结果和已验证范围见 [QA.md](../QA.md)。

## 代码入口

| 代码 | 维护范围 |
| --- | --- |
| `extension/page.js` | 本人身份、页面布局、名单行、异常提示与扫描观察器。X 改版时先检查这里。 |
| `extension/archive.js` | ZIP、归档元数据、名单分卷和校验。 |
| `extension/model.js` | 快照、关系分类、保护规则、限额和 CSV。 |
| `extension/store.js`、`worker.js` | 扩展消息、账号分区、本地事务及单页打开。 |
| `extension/view.js`、`panel.js`、`panel.css` | 浮窗、虚拟列表、键盘和主题。 |
| `extension/scan.js`、`dialogs.js` | 扫描、导入、确认与逐人核对。 |

- `extension/manifest.json` 声明版本、入口、内容脚本加载顺序和权限。网页面板、本地归档页、离线页和演示共用界面与关系模型。仅扩展使用后台存储。离线页和演示不会向 X 发起请求。
- `scripts/icons.py` 独立生成已随源码提供的四种 PNG 图标。只有重绘时需要 Pillow。
- `scripts/preview.mjs` 从仓库源码生成交互演示和离线单页，并在每个文件里保留许可文本。安装 ZIP 的根目录包含 `manifest.json` 与 `LICENSE`。
- [界面规范](../DESIGN.md)记录浮窗尺寸、主题和交互。[贡献指南](../CONTRIBUTING.md)说明如何提交脱敏样例。

## 一次发布的检查顺序

1. 先用虚构数据复现，补测试再修改。检查错误提示、切换账号、暂停、备份兼容性和旧版更新。改网页选择器时只核对本人已加载的页面内容，避免执行任何真实关注操作。
2. 对照 `extension/manifest.json` 维护版本号、[更新记录](../CHANGELOG.md)、[安装说明](install.md)和权限描述。示例、截图和日志必须脱敏。确认上游许可、作者、仓库地址和素材使用依据。分叉时调整自有发行页链接，保留已有版权和许可声明。
3. 审核 Git 暂存区，使用 `python scripts/build.py --out release/rc1 --check-tracked` 核对 Git 索引和发行清单完全一致。确认构建后没有未纳入的必要源码。运行 `python scripts/verify.py release/rc1 --rebuild`。
4. 工作流只在推送和 PR 时运行测试与打包校验，读取仓库内容，不自动发布。确认检查通过后为同一提交打 `vX.Y.Z` 标签。GitHub Release 附扩展 ZIP、完整源码 ZIP、`recipro-demo.html`、`recipro-offline.html` 和 `SHA256SUMS`。不要把 GitHub 的通用源码包当成扩展安装包。
5. 从公开页面下载发行附件并核对校验值。对照标签复测安装目录和离线工具。发现与账号隐私或权限相关的问题，先按[安全说明](../SECURITY.md)处理。

## 素材与授权

本仓库独立编写。早期交互参考了[互关检测助手](https://github.com/lonly2010/x-mutual-checker)等同类工具的公开操作流程。仓库没有纳入它们的源码、图标或截图。三张界面示意图均来自本项目使用虚构记录的交互预览。图标由仓库自带脚本绘制。项目采用 [MIT](../LICENSE) 许可。X 的名称、其他项目及用户自己的数据分别受其适用条件约束。
