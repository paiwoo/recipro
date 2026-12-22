# Recipro · 互关清单

**想知道在 X 上关注的哪些人也关注了你？** 在电脑上打开 X 下载的数据归档，就能看到互关、未回关和上次对比以来的变化。文件在本机处理，无需把名单交给第三方。

[English](README.en.md) · [下载最新版本](https://github.com/paiwoo/recipro/releases/latest) · [安装与更新](docs/install.md) · [更新记录](CHANGELOG.md) · [反馈问题](https://github.com/paiwoo/recipro/issues/new/choose)

<p align="center">
  <img src="assets/recipro-list.png" width="392" alt="互关清单的中文浮窗，使用 4,665 条虚构记录演示名单筛选、保护和导出">
</p>

## 先试一次

[下载交互预览](https://github.com/paiwoo/recipro/releases/latest/download/recipro-demo.html)，用桌面浏览器打开。试着搜索“林间”，再清空搜索，点左下角的“选 5 人”，进入“核对选中”。演示只用虚构数据，无需登录，也不会打开任何真实账号。

## 选一个适合你的入口

| 想做什么 | 下载哪个文件 | 怎样开始 |
| --- | --- | --- |
| 一次核对几千个关注 | [离线归档工具](https://github.com/paiwoo/recipro/releases/latest/download/recipro-offline.html) | 在浏览器打开 HTML，点“导入归档”，选择 X 的原始 ZIP。 |
| 浏览 X 时随手查看 | [浏览器扩展 ZIP](https://github.com/paiwoo/recipro/releases/latest) | 解压 `recipro-版本号.zip`，在扩展管理页加载含 `manifest.json` 的文件夹。 |
| 修改或参与维护 | [完整源码与测试](https://github.com/paiwoo/recipro/releases/latest) | 选择 `recipro-版本号-source.zip`，按[维护文档](docs/maintainers.md)复测。 |

界面使用简体中文。离线工具只在当前页面保留结果，**刷新或关闭前请用“⋯ → 备份完整记录”**。扩展把已保存的名单留在当前浏览器配置中。

## 怎样判断关系变化

- **第一次**，导入从 [X 官方下载的归档](https://help.x.com/en/managing-your-account/how-to-download-your-x-archive)。关注和粉丝名单里都有的人归入“互关”。只有关注名单里有的人归入“未回关”。X 有时只提供数字 ID。
- **下次**，在离线工具里先导入上次的 JSON 备份，再导入较新的 ZIP。仍在你关注列表里、曾经互关而这次不在粉丝名单中的人，会单独列在“取关了我”。名单无法说明变化的原因和确切时间。
- **在 X 网页上**，点蓝色悬浮按钮，再点“开始扫描”。手动滚动本人的关注列表，结束后核对总数并保存。只读取已加载的行。未显示“关注了你”可能是页面加载问题，建议再核实。部分扫描不会覆盖之前的完整记录。

## 核对前先看清是谁

<p align="center">
  <img src="assets/recipro-review.png" width="272" alt="确认已选的五个虚构账号，可全部保护、取消或逐人核对">
  <img src="assets/recipro-wait.png" width="272" alt="核对第二个虚构账号时显示冷却倒计时">
</p>

给重要账号点“保护”，勾选时就会跳过。插件只在你点“打开主页”后打开一个人，**不会自动关注或取关**。每批最多 5 人，通过插件打开核对主页至少间隔 30 秒，滚动 15 分钟最多 5 次、24 小时最多 20 次。等待结束后仍需手动继续。

这些是产品限制，不能保证账号不受限。请遵守 [X 自动化规则](https://help.x.com/en/rules-and-policies/x-automation) 和 [关注规则](https://help.x.com/en/using-x/x-follow-limit)。不需要在 X 页面操作时，优先用离线工具。

## 隐私与维护

扩展按账号在本机保存记录，只在 `https://x.com/*` 加载页面脚本。没有分析服务，不接收登录凭据。查看头像、打开 X 和官方帮助可能联网。请不要把个人 ZIP、CSV 或备份发到公开 Issue。

欢迎提交 [Issue](https://github.com/paiwoo/recipro/issues) 和 [Pull Request](CONTRIBUTING.md)。首版的真实页面验证限于当前布局下可见的名单行。完整扩展安装、全量实际扫描和个人归档兼容性仍需更多环境验证，详见[测试记录](QA.md)。

[使用与排错](docs/install.md) · [安全与隐私](SECURITY.md) · [构建与复测](docs/maintainers.md) · [MIT 许可证](LICENSE)

Recipro 独立开发，与 X 无隶属关系。
