<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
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

Micro é um navegador de código aberto para Windows desenvolvido com Rust, Tauri e React. Ele não é um fork do Chromium nem do Firefox. Usa o [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/), baseado no Chromium. O filtro nativo em Rust bloqueia por padrão solicitações a domínios conhecidos de anúncios e rastreamento.

Crie um **espaço** para cada projeto. Ao planejar uma viagem, agrupe as abas de voos e hotéis e abra suas notas ao lado de um mapa na **visualização dividida**. Suas notas ficam no seu dispositivo.

## Privacidade

O Micro guarda o histórico, os favoritos e as notas no seu PC. Não há análise de uso integrada. O WebView2 envia [dados de diagnóstico obrigatórios](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) à Microsoft. O Windows controla os dados opcionais. Sites e mecanismos de busca recebem suas solicitações.

## Executar a partir do código-fonte

Instale o Node.js 24, o pnpm 12.29.0, a versão estável do Rust e os [pré-requisitos do Tauri para Windows](https://tauri.app/start/prerequisites/), incluindo Microsoft C++ Build Tools e WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Compilação de produção · `pnpm tauri build`

[Relatar um erro](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Sugerir um recurso](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
