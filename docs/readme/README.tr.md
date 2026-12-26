<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro, Rust, Tauri ve React ile geliştirilen açık kaynaklı bir Windows tarayıcısıdır. Chromium veya Firefox çatallaması değildir. Sayfaları [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) ile gösterir. Rust ile yazılan yerleşik filtre bilinen reklam ve izleme alanlarına yapılan istekleri varsayılan olarak engeller.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Micro ile gezi planlama

Her proje için bir **alan** oluşturun. Seyahat planlarken uçuş ve otel sekmelerini gruplayın, ardından **bölünmüş görünümde** notlarınızı haritanın yanında açın. Notlarınız cihazınızda kalır.

## Yerleşik araçlar

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Görevler" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Zaman" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Görevler</strong><br />Her rezervasyon için bir son tarih belirleyin ve işi bitirince görevi işaretleyin.</td>
    <td valign="top"><strong>Zaman</strong><br />Her sitede ne kadar zaman geçirdiğinizi görün ve odaklanma zamanlayıcısını başlatın.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Notlar" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Yoldaş" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notlar</strong><br />Tren saatlerini ve valiz listenizi sayfanın yanında yerel Markdown notlarında saklayın.</td>
    <td valign="top"><strong>Yoldaş</strong><br />Ayarlardan bir evcil hayvan seçin. Ekranda dolaşır ve indirmelere tepki verir. Animasyonlar çevrimdışı çalışır.</td>
  </tr>
</table>

## Tarayıcı değiştirme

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

Kurulumda algılanan bir profilden yer işaretlerini ve varsa yakın geçmişi aktarın. Bunu daha sonra yedekleme ve aktarım ayarlarında da yapabilirsiniz. Parolalar ve oturumlar eski tarayıcıda kalır.

## Gizlilik

- Micro geçmişinizi, yer işaretlerinizi ve notlarınızı bilgisayarınızda saklar. Yerleşik kullanım analizi yoktur. WebView2 Microsoft'a [zorunlu tanılama verileri](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) gönderir. İsteğe bağlı verileri Windows ayarlarından yönetebilirsiniz. Siteler ve arama motorları isteklerinizi alır.
- WebView2 varsayılan olarak [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) hizmetini etkinleştirir. Hizmet tehditleri denetlemek için adresleri ve indirme bilgilerini Microsoft'a gönderebilir.
- Özel sekmeler normal geçmişe ve geri yüklenen oturumlara eklenmez. İndirilen dosyalar diskte kalır.

## Kaynak koddan çalıştırma

Node.js 24, pnpm 12.29.0, kararlı Rust sürümü ve Microsoft C++ Build Tools ile WebView2 dahil [Windows için Tauri gereksinimlerini](https://tauri.app/start/prerequisites/) yükleyin.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Yayın derlemesi · `pnpm tauri build`

## Katkıda bulunma

Büyük değişiklikleri önceden bir kayıt açarak tartışın. [Katkı kılavuzunu](../../CONTRIBUTING.md) okuyun.

[Hata bildir](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Özellik öner](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Güvenlik

Güvenlik açıkları için [özel bildirim talimatlarını](../../SECURITY.md) izleyin. Hassas ayrıntıları yayımlamayın.

## Lisans

Kaynak kodu [Mozilla Public License 2.0](../../LICENSE) kapsamındadır. İsteğe bağlı çerez bildirimi filtresi EasyList yazarlarının [EasyList Cookie listesinden uyarlanan kurallarını](../../src-tauri/src/engine/blocker/cookie.txt) [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) kapsamında kullanır.

## Teşekkürler

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
