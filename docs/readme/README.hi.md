<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">वेबसाइट</a> ·
    <a href="https://microbrowser.app/docs">दस्तावेज़</a> ·
    <a href="../../CONTRIBUTING.md">योगदान दें</a> ·
    <a href="../../SECURITY.md">सुरक्षा</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>दूसरी भाषा में पढ़ें</summary>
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

Micro Windows के लिए एक ओपन सोर्स ब्राउज़र है, जिसे Rust, Tauri और React से बनाया गया है। यह Chromium या Firefox का फ़ोर्क नहीं है। यह पेज दिखाने के लिए Chromium पर आधारित [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) का इस्तेमाल करता है। Rust में लिखा इसका फ़िल्टर डिफ़ॉल्ट रूप से विज्ञापन और ट्रैकिंग के ज्ञात डोमेन के अनुरोध रोकता है।

हर प्रोजेक्ट के लिए एक अलग **स्पेस** बनाएँ। यात्रा की योजना बनाते समय फ़्लाइट और होटल के टैब एक समूह में रखें और **स्प्लिट व्यू** में नक्शे के बगल में अपने नोट्स खोलें। नोट्स आपके डिवाइस पर ही रहते हैं।

## निजता

Micro आपका इतिहास, बुकमार्क और नोट्स आपके कंप्यूटर पर रखता है। इसमें उपयोग के विश्लेषण की सुविधा नहीं है। WebView2 Microsoft को [ज़रूरी डायग्नोस्टिक डेटा](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) भेजता है। वैकल्पिक डेटा को Windows की सेटिंग से नियंत्रित किया जाता है। वेबसाइटों और सर्च इंजन को आपके भेजे हुए अनुरोध मिलते हैं।

## सोर्स कोड से चलाएँ

Node.js 24, pnpm 12.29.0, Rust का स्थिर संस्करण और Microsoft C++ Build Tools व WebView2 सहित [Windows पर Tauri के लिए ज़रूरी घटक](https://tauri.app/start/prerequisites/) इंस्टॉल करें।

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

रिलीज़ बिल्ड · `pnpm tauri build`

[बग की रिपोर्ट करें](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [सुविधा सुझाएँ](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
