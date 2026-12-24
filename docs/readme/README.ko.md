<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">웹사이트</a> ·
    <a href="https://microbrowser.app/docs">문서</a> ·
    <a href="../../CONTRIBUTING.md">기여하기</a> ·
    <a href="../../SECURITY.md">보안</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>다른 언어로 읽기</summary>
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

Micro는 Rust, Tauri, React로 만든 Windows용 오픈 소스 브라우저입니다. Chromium이나 Firefox를 포크하지 않고 독립적으로 개발했습니다. 웹 페이지는 Chromium 기반 [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/)로 표시합니다. Rust로 작성한 내장 필터가 알려진 광고 및 추적 도메인으로 보내는 요청을 기본적으로 차단합니다.

프로젝트마다 **공간**을 만들어 보세요. 여행을 계획할 때는 항공편과 호텔 탭을 묶고 **분할 보기**로 지도 옆에 메모를 열어 보세요. 메모는 기기에 저장됩니다.

## 개인정보 보호

Micro는 방문 기록, 북마크, 메모를 PC에 저장하며 사용 분석 기능을 내장하지 않습니다. WebView2는 Microsoft에 [필수 진단 데이터](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)를 보냅니다. 선택적 진단 데이터는 Windows 설정에서 관리합니다. 웹사이트와 검색 엔진은 사용자가 보낸 요청을 받습니다.

## 소스 코드로 실행하기

Node.js 24, pnpm 12.29.0, Rust 안정 버전과 Microsoft C++ Build Tools 및 WebView2를 포함한 [Windows용 Tauri 필수 구성 요소](https://tauri.app/start/prerequisites/)를 설치하세요.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

릴리스 빌드 · `pnpm tauri build`

[버그 신고](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [기능 제안](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
