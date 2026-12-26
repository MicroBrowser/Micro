<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
    <a href="https://microbrowser.app">Site</a> ·
    <a href="https://microbrowser.app/docs">Documentação</a> ·
    <a href="../../CONTRIBUTING.md">Contribuir</a> ·
    <a href="../../SECURITY.md">Segurança</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Ler em outro idioma</summary>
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

Micro é um navegador de código aberto para Windows desenvolvido com Rust, Tauri e React. Ele não é um fork do Chromium nem do Firefox. Usa o [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) para exibir as páginas. O filtro nativo em Rust bloqueia por padrão solicitações a domínios conhecidos de anúncios e rastreamento.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Planeje uma viagem com o Micro

Crie um **espaço** para cada projeto. Ao planejar uma viagem, agrupe as abas de voos e hotéis e abra suas notas ao lado de um mapa na **visualização dividida**. Suas notas ficam no seu dispositivo.

## Recursos integrados

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Tarefas" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Tempo" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Tarefas</strong><br />Defina um prazo para cada reserva e marque a tarefa como concluída ao terminar.</td>
    <td valign="top"><strong>Tempo</strong><br />Veja quanto tempo passou em cada site e inicie um temporizador de foco.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Notas" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Companheiro" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notas</strong><br />Guarde horários de trem e listas de bagagem em notas Markdown locais ao lado da página.</td>
    <td valign="top"><strong>Companheiro</strong><br />Escolha um bichinho nas configurações. Ele passeia pela tela e reage aos downloads. As animações funcionam offline.</td>
  </tr>
</table>

## Trocar de navegador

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

Durante a configuração, escolha um perfil detectado para importar favoritos e, se disponível, o histórico recente. Depois, use as configurações de backup e transferência. Senhas e sessões ficam no navegador anterior.

## Privacidade

- O Micro guarda o histórico, os favoritos e as notas no seu PC. Não há análise de uso integrada. O WebView2 envia [dados de diagnóstico obrigatórios](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) à Microsoft. O Windows controla os dados opcionais. Sites e mecanismos de busca recebem suas solicitações.
- O WebView2 ativa o [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) por padrão. Ele pode enviar endereços e dados de downloads à Microsoft para identificar ameaças.
- As abas privadas ficam fora do histórico normal e das sessões restauradas. Os arquivos baixados continuam no disco.

## Executar a partir do código-fonte

Instale o Node.js 24, o pnpm 12.29.0, a versão estável do Rust e os [pré-requisitos do Tauri para Windows](https://tauri.app/start/prerequisites/), incluindo Microsoft C++ Build Tools e WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Compilação de produção · `pnpm tauri build`

## Contribuir

Abra uma issue para discutir mudanças maiores antes de começar. Leia o [guia de contribuição](../../CONTRIBUTING.md).

[Relatar um erro](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Sugerir um recurso](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Segurança

Siga as [instruções para relatar vulnerabilidades em particular](../../SECURITY.md). Evite publicar dados confidenciais.

## Licença

O código usa a [Mozilla Public License 2.0](../../LICENSE). O filtro opcional de avisos de cookies usa [regras adaptadas da EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) dos autores da EasyList sob a licença [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Agradecimentos

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
