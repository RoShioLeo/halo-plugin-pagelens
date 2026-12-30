# 页影 · PageLens

[在线使用](https://www.lemonslice.cloud/tools/pagelens/) · [问题反馈](https://github.com/RoShioLeo/halo-plugin-pagelens/issues)

在浏览器里把 PDF 页面转成 JPG 或 PNG。作为独立的 Halo 插件运行，入口为 `/tools/pagelens/`。文件在本机读取和转换，无需登录。

## 使用

1. 拖入 PDF 或点「选择 PDF」，支持多份文件。
2. 勾选缩略图，或填写页码，例如 `1, 3-5`。每个文件单独选页，点页码旁的放大图标可预览和单页下载。
3. 选择格式与分辨率。JPG 可调图片质量。手机上点底部的格式和分辨率展开设置。
4. 一页直接下载图片，多页按文件名和页码打包为 ZIP。重复文件名会加序号。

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

原创代码使用 [MIT](LICENSE)。外观切换与设计变量沿用 LemonSlice 的字镜和柠光规范。渲染使用 [PDF.js](https://github.com/mozilla/pdf.js)，打包使用 [client-zip](https://github.com/Touffy/client-zip)，图标来自 [Lucide](https://lucide.dev/)。依赖版本见 `package-lock.json`，构建时汇总许可到页面的「开源许可」。
