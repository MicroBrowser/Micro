(() => {
  const auto = AUTO_MODE;
  const player = [...document.querySelectorAll("video")]
    .filter(v => v.readyState >= 2 && !v.ended && !v.disablePictureInPicture &&
      (!auto || (!v.paused && (!v.muted || v.controls))) && v.videoWidth >= 120)
    .sort((a,b) => Number(a.paused)-Number(b.paused) ||
      b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  if (!player || document.pictureInPictureElement) return false;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    html,body{background:black!important;overflow:hidden!important}
    body * {visibility:hidden!important}
    body *:has(video[data-micro-playing]){transform:none!important;contain:none!important;overflow:visible!important;filter:none!important;clip-path:none!important}
    video[data-micro-playing]{position:fixed!important;inset:0!important;display:block!important;
      visibility:visible!important;object-fit:contain!important;width:100vw!important;height:100vh!important;
      margin:0!important;max-width:none!important;max-height:none!important;z-index:2147483647!important}
  `);
  window.__microFloat = action => {
    if (action === "show") {
      player.setAttribute("data-micro-playing","");
      document.adoptedStyleSheets.push(sheet);
    } else if (action === "restore") {
      player.removeAttribute("data-micro-playing");
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s=>s!==sheet);
      delete window.__microFloat;
    } else if (action === "pause") {
      if (player.paused) player.play().catch(()=>{});
      else player.pause();
    } else if (player.seekable.length) {
      player.currentTime = Math.max(player.seekable.start(0), Math.min(
        player.seekable.end(player.seekable.length-1), player.currentTime + (action === "skip"?10:-10)));
    }
  };
  return true;
})()
