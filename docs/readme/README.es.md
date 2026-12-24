<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Sitio web</a> ·
    <a href="https://microbrowser.app/docs">Documentación</a> ·
    <a href="../../CONTRIBUTING.md">Contribuir</a> ·
    <a href="../../SECURITY.md">Seguridad</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Leer en otro idioma</summary>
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

Micro es un navegador de código abierto para Windows desarrollado con Rust, Tauri y React. No es una bifurcación de Chromium ni de Firefox. Usa [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/), basado en Chromium. Su filtro nativo en Rust bloquea por defecto las solicitudes a dominios conocidos de publicidad y rastreo.

Dedica un **espacio** a cada proyecto. Para organizar un viaje, agrupa las pestañas de vuelos y hoteles y abre tus notas junto a un mapa en **vista dividida**. Tus notas se guardan en tu dispositivo.

## Privacidad

Micro guarda el historial, los marcadores y las notas en tu PC. No incluye análisis de uso. WebView2 envía [datos de diagnóstico obligatorios](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) a Microsoft. Windows controla los datos opcionales. Los sitios y buscadores reciben tus solicitudes.

## Ejecutar desde el código fuente

Instala Node.js 24, pnpm 12.29.0, la versión estable de Rust y los [requisitos de Tauri para Windows](https://tauri.app/start/prerequisites/), incluidos Microsoft C++ Build Tools y WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Compilación de producción · `pnpm tauri build`

[Informar de un error](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Sugerir una función](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
