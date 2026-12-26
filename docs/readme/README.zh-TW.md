<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro 是一款以 Rust、Tauri 和 React 開發的 Windows 開放原始碼瀏覽器。它不是 Chromium 或 Firefox 的分支。它使用 [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) 顯示網頁。內建的 Rust 篩選器預設會封鎖傳送至已知廣告與追蹤網域的要求。

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## 用 Micro 規劃旅行

為每個專案建立一個**空間**。規劃旅行時，將航班和飯店的分頁編成群組，再用**分割畫面**在地圖旁開啟筆記。筆記會儲存在你的裝置上。

## 內建工具

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="工作" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="時間" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>工作</strong><br />為每項預訂設定截止日期，訂好後就打勾。</td>
    <td valign="top"><strong>時間</strong><br />查看在各個網站花費的時間，啟動專注計時器。</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="筆記" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="夥伴" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>筆記</strong><br />在網頁旁用 Markdown 筆記記錄列車時刻和行李清單，儲存在本機。</td>
    <td valign="top"><strong>夥伴</strong><br />在設定中選擇寵物。牠會在螢幕上走動並對下載做出反應。動畫可離線播放。</td>
  </tr>
</table>

## 從其他瀏覽器移轉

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

初次設定時，選擇偵測到的設定檔即可匯入書籤和可用的近期瀏覽記錄。也可以稍後在設定的備份與傳輸中匯入。密碼和登入狀態會留在原瀏覽器。

## 隱私權

- Micro 將歷程記錄、書籤和筆記儲存在電腦上，沒有內建使用情況分析功能。WebView2 會將[必要的診斷資料](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)傳送給 Microsoft。你可以在 Windows 設定中管理選用的診斷資料。網站與搜尋引擎會收到你傳送的要求。
- WebView2 預設啟用 [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen)。此服務可能將網址和下載資訊傳送給 Microsoft 以偵測威脅。
- 私密分頁不會出現在一般歷程記錄或還原的工作階段中。下載的檔案會留在磁碟上。

## 從原始碼執行

請安裝 Node.js 24、pnpm 12.29.0、穩定版 Rust 及 [Windows 上的 Tauri 必要元件](https://tauri.app/start/prerequisites/)，包括 Microsoft C++ Build Tools 和 WebView2。

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

建置發行版本 · `pnpm tauri build`

## 參與貢獻

重大變更請先開立議題討論，並閱讀[貢獻指南](../../CONTRIBUTING.md)。

[回報問題](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [建議新功能](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## 安全性

請按照[私下回報指南](../../SECURITY.md)提交漏洞，避免公開敏感細節。

## 授權條款

原始碼採用 [Mozilla Public License 2.0](../../LICENSE)。選用的 Cookie 橫幅篩選器採用 EasyList 作者提供的[修改版 EasyList Cookie 規則](../../src-tauri/src/engine/blocker/cookie.txt)，依 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 授權。

## 致謝

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
