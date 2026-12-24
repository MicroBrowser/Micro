<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">الموقع</a> ·
    <a href="https://microbrowser.app/docs">الوثائق</a> ·
    <a href="../../CONTRIBUTING.md">المساهمة</a> ·
    <a href="../../SECURITY.md">الأمان</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>اقرأ بلغة أخرى</summary>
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

متصفح Micro مفتوح المصدر لنظام Windows، بُني باستخدام Rust وTauri وReact. ليس تفرعًا من Chromium أو Firefox. يعرض الصفحات عبر [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) المبني على Chromium. يحظر المرشح المدمج المكتوب بلغة Rust افتراضيًا الطلبات المرسلة إلى نطاقات الإعلانات والتتبع المعروفة.

خصّص **مساحة** لكل مشروع. عند التخطيط لرحلة، اجمع علامات تبويب الرحلات الجوية والفنادق، ثم افتح ملاحظاتك بجانب الخريطة في **وضع تقسيم الشاشة**. تبقى ملاحظاتك على جهازك.

## الخصوصية

يحفظ Micro السجل والإشارات المرجعية والملاحظات على جهازك ولا يتضمن تحليلات للاستخدام. يرسل WebView2 إلى Microsoft [بيانات التشخيص المطلوبة](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy). تتحكم إعدادات Windows في البيانات الاختيارية. تتلقى المواقع ومحركات البحث طلباتك.

## التشغيل من الشفرة المصدرية

ثبّت Node.js 24 وpnpm 12.29.0 والإصدار المستقر من Rust و[متطلبات Tauri لنظام Windows](https://tauri.app/start/prerequisites/)، بما فيها Microsoft C++ Build Tools وWebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

إنشاء نسخة للإصدار · `pnpm tauri build`

[الإبلاغ عن خلل](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [اقتراح ميزة](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
