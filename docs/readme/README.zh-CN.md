<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">官网</a> ·
    <a href="https://microbrowser.app/docs">文档</a> ·
    <a href="../../CONTRIBUTING.md">参与贡献</a> ·
    <a href="../../SECURITY.md">安全</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>切换语言</summary>
  <sub>
    <a href="README.de.md">Deutsch</a> ·
    <a href="../../README.md">English</a> ·
    <a href="README.es.md">Español</a> ·
    <a href="README.fr.md">Français</a> ·
    <a href="README.it.md">Italiano</a> ·
    <a href="README.nl.md">Nederlands</a> ·
    <a href="README.pl.md">Polski</a> ·
    <a href="README.pt-BR.md">Português (Brasil)</a> ·
    <a href="README.tr.md">Türkçe</a> ·
    <a href="README.ru.md">Русский</a> ·
    <a href="README.uk.md">Українська</a> ·
    <a href="README.ar.md">العربية</a> ·
    <a href="README.am.md">አማርኛ</a> ·
    <a href="README.hi.md">हिन्दी</a> ·
    <a href="README.ko.md">한국어</a> ·
    <a href="README.zh-CN.md">简体中文</a> ·
    <a href="README.zh-TW.md">繁體中文</a> ·
    <a href="README.ja.md">日本語</a>
  </sub>
</details>

Micro 是一款使用 Rust、Tauri 和 React 开发的 Windows 开源浏览器。它不是 Chromium 或 Firefox 的分支，使用基于 Chromium 的 [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) 显示网页。内置的 Rust 过滤器默认拦截发往已知广告和跟踪域名的请求。

为每个项目创建一个**空间**。规划旅行时，把航班和酒店的标签页分组，再用**分屏视图**在地图旁打开笔记。笔记保存在你的设备上。

## 隐私

Micro 在本机保存历史记录、书签和笔记，没有内置使用情况分析功能。WebView2 会向 Microsoft 发送[必需的诊断数据](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)。你可以在 Windows 设置中管理可选诊断数据。网站和搜索引擎会收到你发送的请求。

## 从源码运行

请安装 Node.js 24、pnpm 12.29.0、稳定版 Rust 和 [Windows 上的 Tauri 必备组件](https://tauri.app/start/prerequisites/)，包括 Microsoft C++ Build Tools 和 WebView2。

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

构建发布版本 · `pnpm tauri build`

[报告问题](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [建议新功能](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
