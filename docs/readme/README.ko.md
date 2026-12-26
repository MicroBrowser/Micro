<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro는 Rust, Tauri, React로 만든 Windows용 오픈 소스 브라우저입니다. Chromium이나 Firefox를 포크하지 않고 독립적으로 개발했습니다. 웹 페이지는 [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/)로 표시합니다. Rust로 작성한 내장 필터가 알려진 광고 및 추적 도메인으로 보내는 요청을 기본적으로 차단합니다.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Micro로 여행 계획하기

프로젝트마다 **공간**을 만들어 보세요. 여행을 계획할 때는 항공편과 호텔 탭을 묶고 **분할 보기**로 지도 옆에 메모를 열어 보세요. 메모는 기기에 저장됩니다.

## 내장 도구

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="할 일" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="시간" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>할 일</strong><br />예약마다 기한을 정하고 예약을 마치면 완료로 표시하세요.</td>
    <td valign="top"><strong>시간</strong><br />사이트별로 보낸 시간을 확인하고 집중 타이머를 시작하세요.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="메모" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="반려동물" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>메모</strong><br />기차 시간표와 짐 목록을 페이지 옆에 있는 로컬 Markdown 노트에 저장하세요.</td>
    <td valign="top"><strong>반려동물</strong><br />설정에서 친구를 고르세요. 화면을 돌아다니며 다운로드에 반응합니다. 애니메이션은 오프라인에서도 작동합니다.</td>
  </tr>
</table>

## 브라우저 전환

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

처음 설정할 때 검색된 프로필을 선택해 북마크와 사용 가능한 최근 방문 기록을 가져오세요. 나중에 백업 및 전송 설정에서도 가져올 수 있습니다. 비밀번호와 로그인 세션은 기존 브라우저에 남습니다.

## 개인정보 보호

- Micro는 방문 기록, 북마크, 메모를 PC에 저장하며 사용 분석 기능을 내장하지 않습니다. WebView2는 Microsoft에 [필수 진단 데이터](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)를 보냅니다. 선택적 진단 데이터는 Windows 설정에서 관리합니다. 웹사이트와 검색 엔진은 사용자가 보낸 요청을 받습니다.
- WebView2는 기본적으로 [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen)을 사용합니다. 위협을 확인하기 위해 주소와 다운로드 정보를 Microsoft에 보낼 수 있습니다.
- 비공개 탭은 일반 방문 기록과 복원된 세션에 포함되지 않습니다. 다운로드한 파일은 디스크에 남습니다.

## 소스 코드로 실행하기

Node.js 24, pnpm 12.29.0, Rust 안정 버전과 Microsoft C++ Build Tools 및 WebView2를 포함한 [Windows용 Tauri 필수 구성 요소](https://tauri.app/start/prerequisites/)를 설치하세요.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

릴리스 빌드 · `pnpm tauri build`

## 기여하기

큰 변경 사항은 시작하기 전에 이슈에서 논의하고 [기여 안내서](../../CONTRIBUTING.md)를 읽어 주세요.

[버그 신고](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [기능 제안](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## 보안

취약점은 [비공개 신고 안내](../../SECURITY.md)에 따라 신고하세요. 민감한 정보는 공개하지 마세요.

## 라이선스

소스 코드에는 [Mozilla Public License 2.0](../../LICENSE)이 적용됩니다. 선택 사항인 쿠키 배너 필터는 EasyList 작성자의 [EasyList Cookie를 수정한 규칙](../../src-tauri/src/engine/blocker/cookie.txt)을 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)에 따라 사용합니다.

## 감사의 말

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
