<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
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

Micro は Rust、Tauri、React で開発した Windows 向けのオープンソースブラウザーです。Chromium や Firefox のフォークではありません。ページの表示には Chromium ベースの [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) を使います。Rust で実装した内蔵フィルターが、既知の広告やトラッキング用ドメインへのリクエストを初期設定でブロックします。

プロジェクトごとに**スペース**を作りましょう。旅行の計画なら、航空券とホテルのタブをグループにまとめ、**分割表示**で地図の横にメモを開けます。メモは端末に保存されます。

## プライバシー

Micro は履歴、ブックマーク、メモを PC に保存します。利用状況の分析機能は組み込んでいません。WebView2 は Microsoft に[必須の診断データ](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)を送信します。任意の診断データは Windows の設定で管理できます。ウェブサイトや検索エンジンには送信したリクエストが届きます。

## ソースコードから実行する

Node.js 24、pnpm 12.29.0、安定版の Rust と、Microsoft C++ Build Tools および WebView2 を含む [Windows 版 Tauri の必須コンポーネント](https://tauri.app/start/prerequisites/)をインストールしてください。

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

リリースビルド · `pnpm tauri build`

[バグを報告](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [機能を提案](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
