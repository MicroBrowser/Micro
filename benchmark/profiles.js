(async()=>{
 const call=window.__TAURI_INTERNALS__.invoke, profiles=action=>call('profiles',{action});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const report=async data=>(await fetch('/result',{method:'POST',body:JSON.stringify(data)})).text();
 const notes=action=>call('notes',{action});
 const state=()=>call("get_browser_state");
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 try {
 await wait(1600);
 const el=sel=>document.querySelector(sel);
 async function click(sel){for(let i=0;i<30&&!el(sel);i++)await wait(100);check(el(sel),sel+' '+document.body.innerText.slice(0,450));el(sel).click();await wait(250)}
 const type=async name=>{const input=el(".profile-editor input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,name);input.dispatchEvent(new Event("input",{bubbles:true}));await wait(150)};
 const menu=async()=>{await click(".tool-launch");await click(".profile-name")};

 async function exerciseStage() {
 const stage=await report('stage');

 let roster=await profiles({kind:'list'});
 const personal=roster.active==='personal';
 check(personal===(stage==='start'||stage==='return'),'selected profile');
 const history=await call('recent_visits');
 const entries=await notes({kind:'list'});
 const url="http://localhost:17843/site.html";
 if(stage==='migrated'){
 check(!roster.canMigrate && !roster.migrationPending,"migration acknowledged");
 check(entries.length===1&&entries[0].text===roster.active,"notes survived migration");
 const {data}=await call("shell_profile");
 const settings=JSON.parse(data.settings);
 const tasks=JSON.parse(data.tasks);
 check(settings.greetingName==="Sam" && tasks.tasks.some(task=>task.title==="Keep this task"),"shell data survived migration");
 check(history.some(v=>v.url===url),"history survived migration");
 }else if(stage==='return'){
 check(history.some(v=>v.url===url),'history restored');
 check(entries.length===1 && entries[0].text==='personal','restored notes');
 check((await state()).tabs.some(t=>t.url===url),'restored tabs');
 }else{
 check(!history.length,'history isolated');
 check(!entries.length && !(await state()).tabs.some(t=>t.url===url),'empty profile');
 if(stage==='start'){
 await click(".tool-launch");
 await click('[title="Switch spaces"]');
 check(!el(".tool-menu") && el('[aria-label="Switch space"]'),"Profile and space menus overlapped");
 await click(".tool-launch");
 check(!el('[aria-label="Switch space"]'),"Space menu remained open");
 document.body.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));
 await wait(100);
 check(!el(".tool-menu"),"Clicking outside did not dismiss profile menu");
 await report('initial');
 for(let i=2;i<=21;i++) roster=await profiles({kind:'create',name:'Work '+i,color:i%8});
 await report('dormant');
 await menu();await click(".profile-heading button");await type("Work");
 await click('.profile-avatar-choices button[aria-label="briefcase"]');
 await click(".profile-editor .confirm");
 check((await profiles({kind:'list'})).profiles.at(-1).avatar.name==="briefcase","saved icon");
 await click(".profile-row:last-child button:last-of-type.remove");await click(".profile-editor footer button:first-child");
 await click(".profile-row:last-child button:nth-of-type(2)");await type("Business");
 const canvas=document.createElement("canvas");
 canvas.width=200;canvas.height=120;
 const context=canvas.getContext("2d");
 context.fillStyle="#38a";context.fillRect(0,0,200,120);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve));
 const transfer=new DataTransfer();
 transfer.items.add(new File([blob],"portrait.png",{type:"image/png"}));
 const photo=el('.profile-avatar-choices input[type="file"]');
 photo.files=transfer.files;
 photo.dispatchEvent(new Event("change",{bubbles:true}));
 for(let i=0;i<30&&!el(".profile-avatar-picker img");i++)await wait(100);
 check(el(".profile-avatar-picker img"),"photo preview");
 await click(".profile-editor .confirm");
 const saved=(await profiles({kind:"list"})).profiles.at(-1);
 check(saved.avatar.image.startsWith("data:image/jpeg;base64,"),"saved photo");
 await report("legacy:"+saved.id);
 const startup=el(".profile-startup select");
 startup.value=saved.id;
 startup.dispatchEvent(new Event("change",{bubbles:true}));
 for(let i=0;i<30&&(await profiles({kind:"list"})).startup!==saved.id;i++)await wait(100);
 check((await profiles({kind:"list"})).startup===saved.id,"saved startup profile");
 check(el(".profile-row:last-child strong").textContent==="Business","rename");
 await click('[aria-label="Close settings"]');

 }
 await notes({kind:'save',id:crypto.randomUUID(),previous:null,text:roster.active});
 await call('open_url',{url,dark:false,newTab:true});
 }
 const expectedTitle=stage==='return'?'returning':stage==='migrated'?'migrated-fresh':'fresh';
 for(let i=0;i<60;i++){
 if((await state()).tabs.some(t=>t.title===expectedTitle))break;
 await wait(200);
 }
 check((await state()).tabs.some(t=>t.title===expectedTitle),'cookie or site storage '+JSON.stringify((await state()).tabs));
 if(stage==='return'){
 await menu();
 await click(".profile-row:last-child .remove");
 check(el(".profile-editor .danger").disabled,"confirmation required");
 await type("Business");await click(".profile-editor .danger");
 const deleted=await profiles({kind:"list"});
 check(!deleted.profiles.some(p=>p.name==="Business"),"delete: "+document.querySelector(".profile-editor [role=alert]")?.textContent);
 check(deleted.startup===null,"deleted startup profile falls back to last used");
 await report('pass');return;
 }
 if(stage==='work'){
 check(roster.canMigrate,"legacy Work can upgrade");
 const opened = await call("open_url",{url:"micro://tasks",newTab:true,dark:false});
 const taskTab = opened.activeId;
 const taskSelector = '.task-composer input[aria-label="New task"]';
 for(let i=0;i<60&&!el(taskSelector);i++)await wait(100);
 check(el(taskSelector),"Task composer opened");
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el(taskSelector),"Keep this task");
 el(taskSelector).dispatchEvent(new Event("input",{bubbles:true}));
 await click('.task-composer button[type="submit"]');
 await call("close_tab",{id:taskTab});
 await menu();
 async function selectCategory(label) {
   const find=()=>[...document.querySelectorAll(".settings-nav button")].find(button=>button.textContent.trim()===label);
   for(let i=0;i<60&&!find();i++)await wait(100);
   check(find(),"Missing settings category "+label);
   find().click();
 }
 await selectCategory("New tab");
 for(let i=0;i<60&&!el('.settings-content input[placeholder="Your name"]');i++)await wait(100);
 const input=el('.settings-content input[placeholder="Your name"]');
 check(input,"Missing greeting name");
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"Sam");
 input.dispatchEvent(new Event("input",{bubbles:true}));
 let shell;
 for(let i=0;i<40;i++){
   shell=await call("shell_profile");
   if(JSON.parse(shell.data.settings).greetingName==="Sam")break;
   await wait(100);
 }
 check(JSON.parse(shell.data.settings).greetingName==="Sam","saved greeting");
 await selectCategory("Profiles");
 await click(".profile-startup button");
 await report("migrate");
 await click(".profile-editor .confirm");
 return;
 }
 await report('switch');
 await click(".tool-launch");
 const panel=el(".tool-menu");
 check(panel && panel.offsetWidth<=232 && panel.scrollWidth<=panel.clientWidth,"Compact profile menu overflowed");
 await click(personal?'.profile-others button[title="Business"]':'.profile-others button[title="Personal"]');
 check(!el(".profile-editor"),"Switching opened a confirmation form");
 if(stage==="start")return; // The legacy view imports its storage in a new document.
 for(let i=0;i<60;i++){
   if ((await profiles({kind:"list"})).active !== roster.active) return true;
   await wait(100);
 }
 throw Error("Profile switch did not finish");
 }
 while(await exerciseStage()) await wait(300);
 }catch(e){await report('fail '+e)}
})()