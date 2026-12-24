<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Сайт</a> ·
    <a href="https://microbrowser.app/docs">Документация</a> ·
    <a href="../../CONTRIBUTING.md">Участие в проекте</a> ·
    <a href="../../SECURITY.md">Безопасность</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Читать на другом языке</summary>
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

Micro представляет собой браузер с открытым исходным кодом для Windows на Rust, Tauri и React. Это не форк Chromium или Firefox. Страницы отображает [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) на базе Chromium. Встроенный фильтр на Rust по умолчанию блокирует запросы к известным доменам рекламы и отслеживания.

Создайте отдельное **пространство** для каждого проекта. Планируя поездку, сгруппируйте вкладки с рейсами и отелями, а затем откройте заметки рядом с картой в **режиме разделённого экрана**. Заметки остаются на вашем устройстве.

## Конфиденциальность

Micro хранит историю, закладки и заметки на вашем компьютере. Встроенной аналитики использования нет. WebView2 отправляет Microsoft [обязательные диагностические данные](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy). Дополнительные данные регулируются настройками Windows. Сайты и поисковые системы получают ваши запросы.

## Запуск из исходного кода

Установите Node.js 24, pnpm 12.29.0, стабильную версию Rust и [компоненты Tauri для Windows](https://tauri.app/start/prerequisites/), включая Microsoft C++ Build Tools и WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Сборка для выпуска · `pnpm tauri build`

[Сообщить об ошибке](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Предложить функцию](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
