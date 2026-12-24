<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">官網</a> ·
    <a href="https://microbrowser.app/docs">文件</a> ·
    <a href="../../CONTRIBUTING.md">參與貢獻</a> ·
    <a href="../../SECURITY.md">安全性</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>切換語言</summary>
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

Micro 是一款以 Rust、Tauri 和 React 開發的 Windows 開放原始碼瀏覽器。它不是 Chromium 或 Firefox 的分支，使用以 Chromium 為基礎的 [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) 顯示網頁。內建的 Rust 篩選器預設會封鎖傳送至已知廣告與追蹤網域的要求。

為每個專案建立一個**空間**。規劃旅行時，將航班和飯店的分頁編成群組，再用**分割畫面**在地圖旁開啟筆記。筆記會儲存在你的裝置上。

## 隱私權

Micro 將歷程記錄、書籤和筆記儲存在電腦上，沒有內建使用情況分析功能。WebView2 會將[必要的診斷資料](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)傳送給 Microsoft。你可以在 Windows 設定中管理選用的診斷資料。網站與搜尋引擎會收到你傳送的要求。

## 從原始碼執行

請安裝 Node.js 24、pnpm 12.29.0、穩定版 Rust 及 [Windows 上的 Tauri 必要元件](https://tauri.app/start/prerequisites/)，包括 Microsoft C++ Build Tools 和 WebView2。

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

建置發行版本 · `pnpm tauri build`

[回報問題](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [建議新功能](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
