# 页影 · PageLens

[在线使用](https://www.lemonslice.cloud/tools/pagelens/) · [问题反馈](https://github.com/RoShioLeo/halo-plugin-pagelens/issues)

在浏览器里转换图片、分割合并 PDF，支持图片与 PDF 互转。Halo 插件入口为 `/tools/pagelens/`。所有文件都在本机处理，无需登录。

## 使用

拖入文件或点击选择。PDF 工具共用文档，图片工具共用图片列表。手机上点底部左侧按钮展开设置。

| 工具 | 操作 |
| --- | --- |
| PDF 转图片 | 选择页码、分辨率及 JPG 或 PNG 格式，点放大图标预览和单页下载 |
| PDF 分割 | 默认按位置切开，保留全部页面。需要节选时可切换到按范围或逐页 |
| PDF 合并 | 展开文件选页，拖动或使用上下箭头调整文件顺序，合成一份 PDF |
| 图片转 PDF | 每图一页，可选适合图片或 A4，按图片方向自动排版 |
| 图片格式转换 | JPG、PNG 和 WebP 批量互转，JPG 使用白底，WebP 输出取决于浏览器支持 |

### PDF 分割

- **按位置**　点击页面右侧的剪刀，或输入页码。10 页文档输入 `3, 7` 会得到 1–3、4–7、8–10 页三份 PDF。重复页码只切一次。批量处理时，未设置分割位置的文档整份保留。
- **逐页**　每个勾选的页面单独导出。
- **按范围**　输入 `1-3, 6-8` 会得到两份各三页的 PDF，其余页面不导出。

分割位置单独保存，不受转图、合并和节选的选页记录影响。

一次导出多份文件时自动打包成 ZIP，同名文件加序号。分割、合并直接复制页面，可保留文字和矢量内容。表单交互、书签和原文件的数字签名无法保证保留，请保存原件。

大文件建议分批导出。每次只渲染一张导出图，浏览器仍需为 PDF 和最终下载包分配空间。单页上限为 4800 万像素，任一边不超过 16384 像素，超出时请降低 DPI。密码保护的文件请先自行解锁。暂不支持动态 XFA 表单。

## 本地开发

使用 Node.js 24 和 JDK 21。

```sh
npm ci --omit=optional --ignore-scripts
npm run dev
```

打开 [本地预览](http://127.0.0.1:18108/tools/pagelens/)。开发服务只监听本机回环地址。修改网页后重新执行 `npm run build`，刷新页面查看。

```sh
npm test
npm run build
npm run test:browser
./gradlew check jar
```

Windows 用 `gradlew.bat`。浏览器验收默认使用本机 Edge，可通过 `BROWSER_CHANNEL=chrome` 切换。脚本生成中文测试文档，验证选页、预览、导出、取消、异常输入及窄屏布局，产物位于 `build/checks`。

## 安装

在 Halo 2.26 或更高版本的插件管理页上传 `build/libs` 下的 JAR 并启用。在菜单中添加链接 `/tools/pagelens/`，可使用[单色菜单图标](docs/menu-icon.svg)。

## 开源许可

原创代码使用 [MIT](LICENSE)。外观切换与设计变量沿用 LemonSlice 的字镜和柠光规范。PDF 渲染使用 [PDF.js](https://github.com/mozilla/pdf.js)，生成与编排使用 [pdf-lib](https://github.com/Hopding/pdf-lib)，打包使用 [client-zip](https://github.com/Touffy/client-zip)，图标来自 [Lucide](https://lucide.dev/)。依赖版本见 `package-lock.json`，构建时汇总许可到页面的「开源许可」。
