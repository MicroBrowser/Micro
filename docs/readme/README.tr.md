<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Web sitesi</a> ·
    <a href="https://microbrowser.app/docs">Belgeler</a> ·
    <a href="../../CONTRIBUTING.md">Katkıda bulun</a> ·
    <a href="../../SECURITY.md">Güvenlik</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Başka bir dilde oku</summary>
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

Micro, Rust, Tauri ve React ile geliştirilen açık kaynaklı bir Windows tarayıcısıdır. Chromium veya Firefox çatallaması değildir. Sayfaları Chromium tabanlı [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) ile gösterir. Rust ile yazılan yerleşik filtre bilinen reklam ve izleme alanlarına yapılan istekleri varsayılan olarak engeller.

Her proje için bir **alan** oluşturun. Seyahat planlarken uçuş ve otel sekmelerini gruplayın, ardından **bölünmüş görünümde** notlarınızı haritanın yanında açın. Notlarınız cihazınızda kalır.

## Gizlilik

Micro geçmişinizi, yer işaretlerinizi ve notlarınızı bilgisayarınızda saklar. Yerleşik kullanım analizi yoktur. WebView2 Microsoft'a [zorunlu tanılama verileri](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) gönderir. İsteğe bağlı verileri Windows ayarlarından yönetebilirsiniz. Siteler ve arama motorları isteklerinizi alır.

## Kaynak koddan çalıştırma

Node.js 24, pnpm 12.29.0, kararlı Rust sürümü ve Microsoft C++ Build Tools ile WebView2 dahil [Windows için Tauri gereksinimlerini](https://tauri.app/start/prerequisites/) yükleyin.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Yayın derlemesi · `pnpm tauri build`

[Hata bildir](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Özellik öner](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
