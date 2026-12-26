<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro 是一款使用 Rust、Tauri 和 React 开发的 Windows 开源浏览器。它不是 Chromium 或 Firefox 的分支。它使用 [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) 显示网页。内置的 Rust 过滤器默认拦截发往已知广告和跟踪域名的请求。

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## 用 Micro 规划旅行

为每个项目创建一个**空间**。规划旅行时，把航班和酒店的标签页分组，再用**分屏视图**在地图旁打开笔记。笔记保存在你的设备上。

## 内置工具

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="任务" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="时间" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>任务</strong><br />为每项预订设置截止日期，订好后就打勾。</td>
    <td valign="top"><strong>时间</strong><br />查看在各个网站上花费的时间，启动专注计时器。</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="笔记" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="伙伴" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>笔记</strong><br />在网页旁用 Markdown 笔记记录列车时刻和行李清单，保存在本机。</td>
    <td valign="top"><strong>伙伴</strong><br />在设置中选择宠物。它会在屏幕上走动并对下载作出反应。动画可离线播放。</td>
  </tr>
</table>

## 从其他浏览器迁移

<table>
  <tr>
    <td><img src="../../public/browsers/brave.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Brave</td>
    <td><img src="../../public/browsers/chrome.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Chrome</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/chromium.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Chromium</td>
    <td><img src="../../public/browsers/edge.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Edge</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/firefox.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Firefox</td>
    <td><img src="../../public/browsers/librewolf.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;LibreWolf</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/opera.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Opera</td>
    <td><img src="../../public/browsers/opera-gx.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Opera&nbsp;GX</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/vivaldi.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Vivaldi</td>
    <td><img src="../../public/browsers/zen.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Zen</td>
  </tr>
</table>

首次设置时，选择检测到的个人资料即可导入书签和可用的近期历史记录。也可以稍后在设置的备份与传输中导入。密码和登录状态保留在原浏览器中。

## 隐私

- Micro 在本机保存历史记录、书签和笔记，没有内置使用情况分析功能。WebView2 会向 Microsoft 发送[必需的诊断数据](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)。你可以在 Windows 设置中管理可选诊断数据。网站和搜索引擎会收到你发送的请求。
- WebView2 默认启用 [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen)。它可能向 Microsoft 发送网址和下载信息以检测威胁。
- 隐私标签页不会出现在常规历史记录或恢复的会话中。下载的文件会保留在磁盘上。

## 从源码运行

请安装 Node.js 24、pnpm 12.29.0、稳定版 Rust 和 [Windows 上的 Tauri 必备组件](https://tauri.app/start/prerequisites/)，包括 Microsoft C++ Build Tools 和 WebView2。

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

构建发布版本 · `pnpm tauri build`

## 参与贡献

如有重大改动，请先提交议题讨论，并阅读[贡献指南](../../CONTRIBUTING.md)。

[报告问题](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [建议新功能](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## 安全

请按[私下报告指南](../../SECURITY.md)提交漏洞，避免公开敏感细节。

## 许可证

源码采用 [Mozilla Public License 2.0](../../LICENSE)。可选的 Cookie 横幅过滤器使用 EasyList 作者提供的[经修改的 EasyList Cookie 规则](../../src-tauri/src/engine/blocker/cookie.txt)，遵循 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。

## 致谢

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
