<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
    <a href="https://microbrowser.app">公式サイト</a> ·
    <a href="https://microbrowser.app/docs">ドキュメント</a> ·
    <a href="../../CONTRIBUTING.md">開発に参加</a> ·
    <a href="../../SECURITY.md">セキュリティ</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>ほかの言語で読む</summary>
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

Micro は Rust、Tauri、React で開発した Windows 向けのオープンソースブラウザーです。Chromium や Firefox のフォークではありません。ページの表示には [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) を使います。Rust で実装した内蔵フィルターが、既知の広告やトラッキング用ドメインへのリクエストを初期設定でブロックします。

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Micro で旅行を計画する

プロジェクトごとに**スペース**を作りましょう。旅行の計画なら、航空券とホテルのタブをグループにまとめ、**分割表示**で地図の横にメモを開けます。メモは端末に保存されます。

## 標準搭載のツール

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="タスク" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="時間" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>タスク</strong><br />予約ごとに期限を決め、手続きが済んだらチェックを入れます。</td>
    <td valign="top"><strong>時間</strong><br />サイトごとの利用時間を確認し、集中タイマーを開始できます。</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="メモ" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="ペット" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>メモ</strong><br />ページの横で列車の時刻や持ち物リストを Markdown ノートにまとめ、端末に保存できます。</td>
    <td valign="top"><strong>ペット</strong><br />設定で選んだペットが画面を歩き、ダウンロードに反応します。アニメーションはオフラインでも動きます。</td>
  </tr>
</table>

## 他のブラウザーからの移行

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

初期設定で検出されたプロファイルを選ぶと、ブックマークと、利用可能な場合は最近の履歴を取り込めます。後からバックアップと転送の設定でも取り込めます。パスワードとログイン状態は元のブラウザーに残ります。

## プライバシー

- Micro は履歴、ブックマーク、メモを PC に保存します。利用状況の分析機能は組み込んでいません。WebView2 は Microsoft に[必須の診断データ](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)を送信します。任意の診断データは Windows の設定で管理できます。ウェブサイトや検索エンジンには送信したリクエストが届きます。
- WebView2 では [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) が既定で有効です。脅威の検出のため、URL やダウンロード情報が Microsoft に送信される場合があります。
- プライベートタブは通常の履歴や復元したセッションには含まれません。ダウンロードしたファイルはディスクに残ります。

## ソースコードから実行する

Node.js 24、pnpm 12.29.0、安定版の Rust と、Microsoft C++ Build Tools および WebView2 を含む [Windows 版 Tauri の必須コンポーネント](https://tauri.app/start/prerequisites/)をインストールしてください。

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

リリースビルド · `pnpm tauri build`

## 開発への参加

大きな変更は着手前に Issue で相談してください。[貢献ガイド](../../CONTRIBUTING.md)をご覧ください。

[バグを報告](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [機能を提案](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## セキュリティ

脆弱性は[非公開の報告手順](../../SECURITY.md)に従って報告し、機密情報の公開は避けてください。

## ライセンス

ソースコードには [Mozilla Public License 2.0](../../LICENSE) が適用されます。オプションの Cookie バナーフィルターは EasyList の作者による [EasyList Cookie のルールを改変したもの](../../src-tauri/src/engine/blocker/cookie.txt)を [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) に基づき使用しています。

## 謝辞

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
