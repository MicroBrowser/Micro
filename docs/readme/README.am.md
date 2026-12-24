<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">ድረ ገጽ</a> ·
    <a href="https://microbrowser.app/docs">መመሪያ</a> ·
    <a href="../../CONTRIBUTING.md">ይሳተፉ</a> ·
    <a href="../../SECURITY.md">ደህንነት</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>በሌላ ቋንቋ ያንብቡ</summary>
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

ማይክሮ በRust፣ Tauri እና React የተሠራ ለWindows የሚሆን ክፍት ምንጭ ያለው አሳሽ ነው። ከChromium ወይም ከFirefox የተቀዳ ፕሮጀክት አይደለም። ገጾችን ለማሳየት በChromium ላይ የተመሠረተውን [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) ይጠቀማል። በRust የተጻፈው አብሮ የተሠራ ማጣሪያ ወደ የታወቁ የማስታወቂያና የክትትል ጎራዎች የሚላኩ ጥያቄዎችን በነባሪ ያግዳል።

ለእያንዳንዱ ፕሮጀክት የተለየ **ቦታ** ይፍጠሩ። ጉዞ ሲያቅዱ የበረራና የሆቴል ትሮችን ይመድቡ። ከዚያ **ማያ ገጹን በሁለት ከፍለው** ማስታወሻዎችዎን ከካርታው አጠገብ ይክፈቱ። ማስታወሻዎችዎ በመሣሪያዎ ላይ ይቀመጣሉ።

## ግላዊነት

ማይክሮ የአሰሳ ታሪክዎን፣ ዕልባቶችዎንና ማስታወሻዎችዎን በኮምፒውተርዎ ላይ ያስቀምጣል። አብሮ የተሠራ የአጠቃቀም ትንታኔ የለውም። WebView2 [አስፈላጊ የምርመራ ውሂብ](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) ወደ Microsoft ይልካል። አማራጭ ውሂብን በWindows ቅንብሮች ይቆጣጠራሉ። ድረ ገጾችና የፍለጋ ሞተሮች የሚልኩላቸውን ጥያቄዎች ይቀበላሉ።

## ከምንጭ ኮዱ ማስኬድ

Node.js 24፣ pnpm 12.29.0፣ የተረጋጋውን የRust ስሪት እና Microsoft C++ Build Tools እና WebView2ን ጨምሮ [ለTauri በWindows ላይ የሚያስፈልጉትን](https://tauri.app/start/prerequisites/) ይጫኑ።

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

የስርጭት ስሪት ማዘጋጀት · `pnpm tauri build`

[ስህተት ያሳውቁ](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [አዲስ ባህሪ ይጠቁሙ](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
