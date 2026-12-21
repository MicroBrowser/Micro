(async()=>{
 const call=window.__TAURI_INTERNALS__.invoke, profiles=action=>call('profiles',{action});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const report=async data=>(await fetch('/result',{method:'POST',body:JSON.stringify(data)})).text();
 const notes=action=>call('notes',{action});
 const state=()=>call("get_browser_state");
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 try {
 await wait(1400);
 const stage=await report('stage');

 let roster=await profiles({kind:'list'});
 const personal=roster.active==='personal';
 check(personal===(stage!=='work'),'selected profile');
 const marker=localStorage.getItem('profile-marker');
 const entries=await notes({kind:'list'});
 const url="http://localhost:17843/site.html";
 if(stage==='return'){
 check(marker==='personal' && entries.length===1 && entries[0].text==='personal','restored notes and shell');
 check((await state()).tabs.some(t=>t.url===url),'restored tabs');
 }else{
 check(!marker && !entries.length && !(await state()).tabs.some(t=>t.url===url),'empty profile');
 if(stage==='start'){
 await report('initial');
 for(let i=1;i<=20;i++) roster=await profiles({kind:'create',name:'Work '+i,color:i%8});
 await report('dormant');
 }
 localStorage.setItem('profile-marker',roster.active);
 await notes({kind:'save',id:crypto.randomUUID(),previous:null,text:roster.active});
 await call('open_url',{url,dark:false,newTab:true});
 }
 for(let i=0;i<60;i++){
 if((await state()).tabs.some(t=>t.title===(stage==='return'?'returning':'fresh')))break;
 await wait(200);
 }
 check((await state()).tabs.some(t=>t.title===(stage==='return'?'returning':'fresh')),'cookie or site storage '+JSON.stringify((await state()).tabs));
 if(stage==='return'){
 await profiles({kind:'delete',id:roster.profiles[1].id});
 await report('pass');return;
 }
 await report('switch');
 await profiles({kind:'switch',id:personal?roster.profiles[1].id:'personal',preferences:{}});
 }catch(e){await report('fail '+e)}
})()