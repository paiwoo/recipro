# 安全与隐私 · Security

请到 [GitHub 私密报告入口](https://github.com/paiwoo/recipro/security/advisories/new) 说明受影响的版本、环境和使用虚构数据的最小复现。优先处理最新公开版本。若入口不可用，可在普通 Issue 中仅要求建立私下沟通渠道，暂不披露细节。

Please use [private vulnerability reporting](https://github.com/paiwoo/recipro/security/advisories/new). Include the affected version, environment and a minimal example made with fictional records. If private reporting is unavailable, request a private channel without disclosing details in a public issue.

**请勿上传真实 X 归档、CSV、JSON 备份、登录信息、浏览器配置或私人账号截图。** 即使只展示一小部分关注关系，也可能暴露他人的身份。

- 只从[正式发行页](https://github.com/paiwoo/recipro/releases)下载。对照同一版本的 `SHA256SUMS` 检查完整性。校验值不能证明第三方分发者的身份。
- 离线 HTML 在当前页面内存中处理文件。刷新和关闭前自行备份。扩展使用当前浏览器配置中的本地存储，其他能访问该配置的人也可能接触这些记录。备份和导出均未加密。
- 扩展只在 X 主站读取页面内容。浏览 X 过程中加载已有头像、打开个人主页或访问官方帮助会联网。本地归档工具不向外部服务查询账号。
- 只导入自己可信的归档和备份。文件解析不会执行归档中的脚本。如出现损坏、分卷缺失或账号不一致，请保留原件并停止导入。
- 识别到部分验证或限流提示时，工具会暂停。工具无法保证检测到所有平台通知，也无法保证账号不会受限。

Never attach account archives, exports, backups, credentials or identifiable screenshots. Backups are unencrypted. Keep them private.
