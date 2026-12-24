<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Сайт</a> ·
    <a href="https://microbrowser.app/docs">Документація</a> ·
    <a href="../../CONTRIBUTING.md">Долучитися</a> ·
    <a href="../../SECURITY.md">Безпека</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Читати іншою мовою</summary>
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

Micro є браузером із відкритим кодом для Windows, створеним за допомогою Rust, Tauri та React. Це не форк Chromium чи Firefox. Сторінки відображає [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) на основі Chromium. Вбудований фільтр на Rust за замовчуванням блокує запити до відомих доменів реклами та відстеження.

Створіть окремий **простір** для кожного проєкту. Плануючи подорож, згрупуйте вкладки з рейсами й готелями та відкрийте нотатки поруч із мапою в **режимі розділеного екрана**. Нотатки залишаються на вашому пристрої.

## Приватність

Micro зберігає історію, закладки й нотатки на вашому комп’ютері. Вбудованої аналітики використання немає. WebView2 надсилає Microsoft [обов’язкові діагностичні дані](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy). Необов’язкові дані контролює Windows. Сайти й пошукові системи отримують ваші запити.

## Запуск із вихідного коду

Установіть Node.js 24, pnpm 12.29.0, стабільну версію Rust і [компоненти Tauri для Windows](https://tauri.app/start/prerequisites/), зокрема Microsoft C++ Build Tools та WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Збірка для випуску · `pnpm tauri build`

[Повідомити про помилку](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Запропонувати функцію](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
