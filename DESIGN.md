---
name: 互关清单 · Recipro
description: 贴近 X 列表阅读习惯的桌面核对浮窗
colors:
  ink: "#0f1419"
  paper: "#ffffff"
  sub: "#536471"
  rule: "#eff3f4"
  line: "#cfd9de"
  wash: "#f7f9f9"
  blue: "#1d9bf0"
  link: "#006eae"
  selection: "#edf7fe"
  warn: "#b3342f"
  dark-paper: "#10151b"
  dark-ink: "#ecf1f4"
  dark-sub: "#a2b2bf"
  dark-rule: "#29343f"
  dark-wash: "#1c252e"
  dark-blue: "#38a9f1"
  canvas: "#f2f5f7"
  hover: "#f1f5f7"
  control: "#087ccc"
  badge: "#168cd9"
  button-hover: "#087ec8"
  shadow-sheet: "#0001"
  backdrop: "rgb(2 15 25 / 27%)"
  dark-canvas: "#0a0f14"
  dark-line: "#425261"
  dark-hover: "#202d38"
  dark-link: "#60c0ff"
  dark-selection: "#122c40"
  dark-warning: "#ff9188"
  avatar-blue: "#dfebf7"
  avatar-blue-text: "#356185"
  avatar-sand: "#f3e3d1"
  avatar-sand-text: "#915732"
  avatar-mint: "#dfede6"
  avatar-mint-text: "#34694b"
  avatar-lilac: "#ece5f8"
  avatar-lilac-text: "#725595"
  avatar-rose: "#f8e3e9"
  avatar-rose-text: "#9a4263"
  avatar-cyan: "#d8eff2"
  avatar-cyan-text: "#276771"
  avatar-gray: "#e5e8ea"
typography:
  title:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontWeight: 700
    fontSize: 17px
    lineHeight: 24px
  body:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
  caption:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
  sheet-title:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 23px
  profile:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: 15px
    fontWeight: 700
    lineHeight: 18px
  button:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: 13px
    fontWeight: 650
    lineHeight: 18px
  compact:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: 11px
    fontWeight: 400
    lineHeight: 18px
  counter:
    fontFamily: "Segoe UI, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: 10px
    fontWeight: 650
    lineHeight: 16px
rounded:
  menu: 6px
  toast: 12px
  hint: 9px
  panel: 16px
  sheet: 18px
  pill: 999px
spacing:
  gap: 8px
  pad: 16px
  narrow-pad: 11px
components:
  floating-panel:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    width: 420px
    height: 640px
    rounded: "{rounded.panel}"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: 5px 14px
  search:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: 32px
  list-row:
    height: 64px
    textColor: "{colors.ink}"
  hint:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.sub}"
    rounded: "{rounded.hint}"
    padding: 7px 10px
---

## Overview

在 X 页面右侧快速查看关系。打开后先看到本人、记录时间、数量和开始扫描。常用筛选与勾选固定在名单上下方。确认资料时仍看得见原名单，核对完可以回到原位置。

## Colors

浅色用白底和近黑文字。深色用蓝黑底和浅灰文字。蓝色下划线表示当前分类，浅蓝底搭配复选框表示已选。保护状态同时显示盾牌和可读文字。限制、账号冲突和文件错误需要具体说明。

## Typography

系统字体，计数使用等宽数字。标题 17px，姓名和一级标签 14px，按钮 13px，辅助信息 12px。过长名字在行内截断，详情页应提供完整核对信息。

## Layout

X 浮窗在右上角，离边缘 12px，最大 420 × 640px。独立归档工具居中。宽度小于 460px 时边缘收至 8px。面板宽度不超过 370px 时左右留白收至 11px。短视口压缩间距，极短视口允许滚动，保持底栏可达。

名单每行 64px，头像 36px。上方固定两栏和搜索，下方固定勾选、导出和核对。相邻 5 行预渲染，滚动时保持可视节点稳定。

## Elevation & Depth

外层面板使用柔和投影与网页区分。内部靠细分隔线和留白分组。核对窗口自底部展开，背景覆盖半透明深色。提示消息避免遮挡操作区。

## Shapes

面板圆角 16px。搜索框、分类和主按钮两端圆弧。头像与拖动按钮使用圆形，复选框保留浏览器原生外观。

## Components

- 点蓝色按钮展开，拖动调整垂直位置。扫描中收起仍显示已读行数。
- “取关了我”和“未回关”并列。前者包含记录或待核对、账号异常两类。更多选项提供其他名单和来源。
- 姓名、用户名、认证与保护状态排在头像旁边。详情提供样本日期，只有归档 ID 时原样显示。
- 批量选中必须展示真实数量。核对窗口需要逐人确认。等待结束仅恢复按钮可用状态。
- 普通颜色变化 140ms，核对窗口上移 9px，170ms 内完成。减少动态效果时关闭过渡和动画。焦点用 2px 蓝色描边。

## Do's and Don'ts

- 区分完整、部分、未知和归档时间。显示明确可执行的下一步。
- 保持搜索和底栏稳定。切换分类和筛选时清空原勾选。
- 不展示“可安全取关人数”，不将打开主页算成已取关。遇到账号不符或异常时停下。
- 保持独立命名及自绘图标。使用自有代码、虚构样本和有权使用的素材。
