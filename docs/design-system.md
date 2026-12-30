# 页影主题适配

页眉和页脚遵循[柠光工具页规范](https://github.com/RoShioLeo/halo-theme-lemonglow/blob/main/docs/design-system.md#工具页页眉与页脚)。`web/index.html` 和 `web/styles.css` 使用仓库内的 `web/design-tokens.css`。

- 「主站」链接指向同源 `/`，悬停时箭头与文字一起变为强调色。两侧控件保持透明，键盘聚焦显示轮廓。
- 页眉两侧图标均为 18px，外观按钮热区为 44 × 44px。高度及横向留白随 760px 断点使用共享变量。
- 外观切换由 `web/appearance.js` 管理，浅色、深色、跟随系统循环，使用 `lemonslice-color-mode` 同步同源页面。文件区、预览和导出栏按钮保留各自的交互样式。
