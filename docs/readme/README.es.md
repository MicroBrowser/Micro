<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro es un navegador de código abierto para Windows desarrollado con Rust, Tauri y React. No es una bifurcación de Chromium ni de Firefox. Usa [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) para mostrar las páginas. Su filtro nativo en Rust bloquea por defecto las solicitudes a dominios conocidos de publicidad y rastreo.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Planifica un viaje con Micro

Dedica un **espacio** a cada proyecto. Para organizar un viaje, agrupa las pestañas de vuelos y hoteles y abre tus notas junto a un mapa en **vista dividida**. Tus notas se guardan en tu dispositivo.

## Funciones integradas

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Tareas" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Tiempo" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Tareas</strong><br />Pon una fecha límite a cada reserva y márcala como hecha al terminar.</td>
    <td valign="top"><strong>Tiempo</strong><br />Consulta cuánto tiempo dedicas a cada sitio e inicia un temporizador para concentrarte.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Notas" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Compañero" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notas</strong><br />Guarda horarios de tren y listas de equipaje en notas Markdown locales junto a la página.</td>
    <td valign="top"><strong>Compañero</strong><br />Elige una mascota en Ajustes. Pasea por la pantalla y reacciona a las descargas. Sus animaciones funcionan sin conexión.</td>
  </tr>
</table>

## Cambiar de navegador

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

Durante la configuración, elige un perfil detectado para importar marcadores y, si está disponible, el historial reciente. También puedes hacerlo en Configuración, en Copia de seguridad y transferencia. Las contraseñas y sesiones se quedan en el navegador anterior.

## Privacidad

- Micro guarda el historial, los marcadores y las notas en tu PC. No incluye análisis de uso. WebView2 envía [datos de diagnóstico obligatorios](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) a Microsoft. Windows controla los datos opcionales. Los sitios y buscadores reciben tus solicitudes.
- WebView2 activa [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) por defecto. Puede enviar direcciones y datos de descargas a Microsoft para detectar amenazas.
- Las pestañas privadas se excluyen del historial normal y de las sesiones restauradas. Las descargas permanecen en el disco.

## Ejecutar desde el código fuente

Instala Node.js 24, pnpm 12.29.0, la versión estable de Rust y los [requisitos de Tauri para Windows](https://tauri.app/start/prerequisites/), incluidos Microsoft C++ Build Tools y WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Compilación de producción · `pnpm tauri build`

## Contribuir

Para cambios importantes, abre una incidencia antes de empezar. Consulta la [guía de contribución](../../CONTRIBUTING.md).

[Informar de un error](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Sugerir una función](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Seguridad

Sigue las [instrucciones para informar en privado](../../SECURITY.md) de vulnerabilidades. Evita publicar datos sensibles.

## Licencia

El código se distribuye bajo la [Mozilla Public License 2.0](../../LICENSE). El filtro opcional de avisos de cookies usa [reglas adaptadas de EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) de los autores de EasyList bajo [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Agradecimientos

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
