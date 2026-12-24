(() => {
  const auto = AUTO_MODE;
  const player = [...document.querySelectorAll("video")]
    .filter(v => v.readyState >= 2 && !v.ended && !v.disablePictureInPicture &&
      !v.paused && (!v.muted || v.controls) && v.videoWidth >= 120 && v.videoHeight > 0)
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
  const originalControls = player.controls;
  const events = new AbortController();
  let previous = "";
  function report(force = false) {
    const duration = Number.isFinite(player.duration) ? Math.floor(player.duration) : 0;
    const state = JSON.stringify([player.paused,player.muted,Math.floor(player.currentTime)||0,duration,player.seekable.length>0]);
    if (force === true || state !== previous) {
      previous = state;
      window.dispatchEvent(new CustomEvent("micro-playback", {detail:state}));
    }
  }
  function action(name, position) {
    if (name === "pause") {
      if (player.paused) player.play().catch(()=>report(true));
      else player.pause();
    } else if (name === "mute") {
      player.muted = !player.muted;
    } else if (name === "status") {
      report(true);
    } else if (player.seekable.length) {
      const next = name==="seek" ? position : player.currentTime + (name==="skip" ? 10 : -10);
      player.currentTime = Math.max(player.seekable.start(0),Math.min(player.seekable.end(player.seekable.length-1),next));
    }
  }
  window.__microFloat = (name, position) => {
    if (name === "show") {
      player.setAttribute("data-micro-playing","");
      player.controls=false;
      document.adoptedStyleSheets.push(sheet);
      for(const type of ["timeupdate","pause","play","volumechange","durationchange","seeked","ended"]){
        player.addEventListener(type,report,{signal:events.signal});
      }
      window.addEventListener("keydown",event=>{
        if(!event.isTrusted || event.ctrlKey || event.metaKey || event.altKey)return;
        const operation = {Space:"pause",KeyM:"mute",ArrowLeft:"back",ArrowRight:"skip"}[event.code];
        if(!operation)return;
        event.preventDefault();
        event.stopImmediatePropagation();
        action(operation);
      },{capture:true,signal:events.signal});
      report(true);
    } else if (name === "restore") {
      events.abort();
      player.controls=originalControls;
      player.removeAttribute("data-micro-playing");
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s=>s!==sheet);
      delete window.__microFloat;
    } else action(name,position);
  };
  return true;
})()
