(async () => {
  const invoke = window.__TAURI_INTERNALS__.invoke;
  const profiles = action => invoke("profiles", {action});
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const exchange = async (kind, data={}) => {
    const response = await fetch("/event", {method:"POST", body:JSON.stringify({kind,...data})});
    return response.json();
  };
  const view = async expected => {
    for (let attempt=0; attempt<200; attempt++) {
      const state = await invoke("get_browser_state");
      const active = state.tabs.find(tab=>tab.id===state.activeId);
      if (active?.title === expected) return active;
      await wait(35);
    }
    throw new Error("The active website did not load");
  };
  function require(ok, message) { if (!ok) throw new Error(message); }

  try {
    const shellProfile = await invoke("shell_profile").catch(() => null);
    const retainedShell = !!shellProfile;
    for (;;) {
      const {step, target, stop} = await exchange("shell");
      if (stop) return;
      let roster = await profiles({kind:"list"});
      const personal = roster.active === "personal";
      const label = personal ? "personal" : "Work";
      require(label === target, "Incorrect active profile");

      if (step === 0 && personal) {
        roster = await profiles({kind:"create", name:"Work", color:1});
      }
      const peer = roster.profiles.find(item=>item.id!==roster.active);
      if (step <= 1) {
        if (!retainedShell) {
          require(!localStorage.getItem("switch-benchmark"), "Shell storage crossed profiles");
          localStorage.setItem("switch-benchmark", label);
        } else if (step === 0) {
          for (let attempt=0; !(await invoke("shell_profile")).data; attempt++) {
            require(attempt < 100, "Shell did not import legacy data");
            await wait(30);
          }
        }
        const notes = await invoke("notes", {action:{kind:"list"}});
        require(!notes.length, "Notes crossed profiles");
        await invoke("notes", {action:{kind:"save",id:crypto.randomUUID(),previous:null,text:label}});
        await invoke("open_url", {url:"http://localhost:17843/site.html",dark:false,newTab:true});
      }
      const active = await view(`Fixture ${step} ${label}`);
      require(active.title === `Fixture ${step} ${label}`, "Old page was shown after the switch");
      await exchange("ready");
      const notes = await invoke("notes", {action:{kind:"list"}});
      require(notes.length===1 && notes[0].text===label, "Notes did not stay with the profile");
      if (!retainedShell) require(localStorage.getItem("switch-benchmark")===label, "Profile local storage did not round-trip");
      const {done} = await exchange("settle");
      if (done) return;
      await exchange("switch", {target:peer.name==="Personal"?"personal":peer.name});
      await profiles({kind:"switch",id:peer.id,preferences:{}});
      if (!retainedShell) return; // The replacement document continues the run.
    }
  } catch (error) {
    await exchange("failure", {message:String(error)});
  }
})();
