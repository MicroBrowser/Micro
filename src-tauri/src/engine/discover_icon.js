// Run only if WebView2 did not supply a favicon. Stay on the current origin.
(async () => {
  const links = document.querySelectorAll('link[rel~="icon" i],link[rel="apple-touch-icon" i]');
  const paths = Array.from(links).slice(0, 3).map(link => link.href);
  for (const href of new Set([...paths, "/favicon.ico"])) {
    try {
      const url = new URL(href, location.href);
      if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) continue;
      const response = await fetch(url, {mode:"same-origin", credentials:"omit", redirect:"error",
        referrerPolicy:"no-referrer", cache:"force-cache", signal:AbortSignal.timeout(2500)});
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) continue;
      const blob = await response.blob();
      if (blob.size > 524288) continue;
      const image = await createImageBitmap(blob,{resizeWidth:32,resizeHeight:32});
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      canvas.getContext("2d").drawImage(image,0,0);
      image.close();
      return canvas.toDataURL();
    } catch { /* Missing or unusable icon. Try the next candidate. */ }
  }
})()
