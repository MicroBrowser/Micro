import "./Welcome.css";
import {fitWelcomeWindow} from "../../browser/welcomeWindow";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {applicationBytes,type MigrationProfile,type BlockingPolicy} from "../../browser/api";
import {SEARCH_LABELS,type BrowserSettings,type SearchEngine} from "../../browser/types";
import type {Browser} from "./ChromePanel";
import Palette from "./Palette";
import {Glyph} from "./Glyph";


const sites=[
  ["Obsidian","https://obsidian.md/","obsidian.png","#9970ff"],
  ["Discord","https://discord.com/app","discord.png","#7289ff"],
  ["Trello","https://trello.com/","trello.svg","#149bff"],
  ["Slack","https://app.slack.com/","slack.png","#42c9a8"],
  ["GitHub","https://github.com/","github-light.png","#b9c5d4"],
  ["YouTube","https://www.youtube.com/","youtube.png","#ff4747"],
  ["Notion","https://www.notion.so/","notion.png","#dedede"],
  ["Calendar","https://calendar.google.com/","google-calendar.png","#4285f4"],
  ["Figma","https://www.figma.com/","figma.png","#e46bad"],
  ["Gmail","https://mail.google.com/","gmail.png","#ed6256"],
  ["Reddit","https://www.reddit.com/","reddit.png","#ff6733"],
  ["Wikipedia","https://www.wikipedia.org/","wikipedia.png","#dedede"],
] as const;

const pages=[
  ["Micro",""],
  ["Bring your bookmarks","Choose a profile, then select Import now. Or start fresh and import later in Backup & transfer."],
  ["Where do you want your tabs?","Choose a sidebar or a top bar. You can change this anytime in Appearance."],
  ["Choose your search engine","This is where searches from the address bar and new tabs go."],
  ["Choose what loads","Micro can block requests to known ad networks and trackers. Some sites may work differently."],
  ["Keep a few sites close","Pick the sites you want to open and pin. You can unpin them later by right-clicking a tab."],
  ["Make Micro your default?","Windows lets you choose which browser opens links from other apps."],
  ["Ready to browse","Take a quick tour or head straight to your tabs."],
];
export default function Welcome({browser:b}:{browser:Browser}){
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const [step,go]=useState(0);
  const [size,setSize]=useState<number>();
  const [sources,setSources]=useState<MigrationProfile[]>([]);
  const [source,choose]=useState("");
  const [history,setHistory]=useState(false);
  const [imported,setImported]=useState("");
  const [policy,setPolicy]=useState<BlockingPolicy>();
  const [policyChanged,setPolicyChanged]=useState(false);
  const [moreSites,setMoreSites]=useState(false);
  const [pins,pick]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,report]=useState("");
  const [pending,setPending]=useState<Partial<BrowserSettings>>({});
  const s={...b.settings,...pending};
  const change=(patch:Partial<BrowserSettings>)=>setPending(old=>({...old,...patch}));
  const selected=sources.find(p=>p.id===source);
  const layout=s.tabLayout==="horizontal"?"top":s.sidebarRight?"right":"left";
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    const restore=fitWelcomeWindow();
    return ()=>{el.close();restore()};
  },[]);
  useLayoutEffect(()=>{heading.current?.focus({preventScroll:true});dialog.current?.scrollTo(0,0)},[step]);
  useEffect(()=>{
    let live=true;
    const error=(reason:unknown)=>{if(live)report(String(reason))};
    if(step===0)applicationBytes().then(n=>{if(live)setSize(n)}).catch(()=>{});

    if(step===4&&!policy)b.blockerSettings().then(value=>{if(live)setPolicy(value)}).catch(error);
    return ()=>{live=false};
  },[step]);
  async function move(next:number){
    report("");
    if(step===0 && next===1){
      setBusy(true);
      try{setSources(await b.migrationProfiles())}
      catch{report("Could not find browser profiles. You can still start fresh.")}
      finally{setBusy(false)}
    }
    go(next);
  }
  function dismiss(){
    if(busy)return;
    b.setSetup(false);
  }
  async function finish(tour=false){
    setBusy(true);report("");
    try{
      if(policy&&policyChanged)await b.blockerSettings(policy);
      b.setSettings(old=>({...old,...pending}));
      b.setSetup(false);
      if(pins.length)await b.pinSites(pins).catch(error=>b.notify(String(error)));
      if(tour)await b.startTour();
    }catch(error){report(String(error));setBusy(false)}
  }
  async function run(action:()=>Promise<string>){
    setBusy(true);report("");
    try{report(await action())}catch(error){report(String(error))}
    finally{setBusy(false)}
  }
  const last=step===7;
  const importing=step===1&&selected&&!imported;
  async function advance(){
    if(last)return finish();
    if(step===1&&selected&&!imported){
      await run(async()=>{
        const result=await b.bringData(selected,selected.bookmarks,selected.history&&(!selected.bookmarks||history));
        setImported(result);
        return "";
      });
      return;
    }
    await move(step+1);
  }
  return <dialog ref={dialog} aria-labelledby="welcome-title" className="welcome"
    style={{"--accent":s.palette||"#5575ce"} as React.CSSProperties}
    onCancel={e=>{e.preventDefault();dismiss()}} onKeyDown={e=>e.stopPropagation()}>
    <div className="welcome-drag" data-tauri-drag-region/>
    <div className="welcome-stage" data-intro={!step||undefined}>
      <section key={"step-"+step}>
        {step!==0&&<div className="welcome-nav"><button disabled={busy} onClick={()=>move(step-1)}><Glyph name="left"/>Back</button>
          <span>Setup {step} / 7</span></div>}
        <h1 id="welcome-title" tabIndex={-1} ref={heading}>
          {!step&&<img className="welcome-logo" src="/micro-icon.png" alt=""/>}
          {pages[step][0]}
        </h1>
        {step===7&&<label className="welcome-name">What should Micro call you?
          <input type="text" autoComplete="off" maxLength={60} placeholder="Your name (optional)"
            value={s.greetingName} onChange={e=>change({greetingName:e.target.value,greeting:true})}/>
          <small>Used on new tabs in this profile. Private tabs leave it out.</small>
        </label>}
        {step===0?<><p>A lightweight browser for Windows with spaces, split view and built-in ad blocking.</p>
          <small>{size?(size/1e6).toFixed(1)+" MB app · ":""}Uses the shared WebView2 runtime.</small></>:<p>{pages[step][1]}</p>}
        {message&&<p role="status">{message}</p>}
        <footer>
          {!last&&<button className="welcome-skip" disabled={busy} onClick={dismiss}>{step===1?"Exit setup":step?"Discard changes":"Skip setup"}</button>}
          {step===7&&<button disabled={busy} onClick={()=>void finish(true)}>Take a tour</button>}
          <button className="welcome-next" disabled={busy} onClick={()=>void advance()}>
            {last?"Start browsing":step===0?"Continue":importing?(busy?"Importing…":"Import now"):"Next"} <Glyph name="arrow"/></button>
        </footer>
      </section>
      <div key="divider" className="welcome-progress" role="progressbar" aria-label="Setup"
        aria-valuemin={0} aria-valuemax={7} aria-valuenow={step}
        style={{"--fraction":step/7} as React.CSSProperties}>
        <span/>
      </div>
      {step>0&&<fieldset key={"choices-"+step} disabled={busy} className="welcome-choices" data-step={step} data-pins={step===5||undefined}>
        {step===1&&(imported?<div className="import-result" role="status"><h3>Import complete</h3><p>{imported}</p><small>Select Next to continue setup.</small></div>:<>
          <label><input type="radio" name="browser" checked={!source} onChange={()=>choose("")}/>Start fresh</label>
          {sources.map(item=><label key={item.id}><input type="radio" name="browser" checked={source===item.id}
            onChange={()=>{choose(item.id);setHistory(!item.bookmarks)}}/>
            <span className="import-name">{item.browser}<small>{item.name}</small></span>
            <img width="32" height="32" alt="" src={"/browsers/"+item.browser.toLowerCase().replace(" ","-")+".png"}/>
          </label>)}
          {selected&&<>
            {selected.history&&<label><input type="checkbox" checked={history} disabled={!selected.bookmarks} onChange={e=>setHistory(e.target.checked)}/>Include recent history</label>}
            <small>Your original browser keeps its data. Imported items stay in Micro if you exit setup.</small>
          </>}
        </>)}
        {step===2&&<>
          <div className="layout-picks">{(["left","top","right"] as const).map(side=>
            <button aria-pressed={layout===side} key={side} onClick={()=>change(side==="top"?{tabLayout:"horizontal"}:{tabLayout:"expanded",sidebarRight:side==="right"})}>
              <span data-side={side}/>{side}</button>)}</div>
          <Palette value={s.palette} onChange={palette=>change({palette})}/>
        </>}
        {step===3&&Object.entries(SEARCH_LABELS).map(([code,title])=>
          <label key={code}><input type="radio" name="engine" value={code} checked={!s.provider?.enabled&&s.searchEngine===code}
            onChange={()=>change({searchEngine:code as SearchEngine,provider:s.provider&&{...s.provider,enabled:false}})}/>
            <span>{title}</span><img width="24" height="24" alt="" src={"/"+code+".png"}/></label>)}
        {step===4&&policy&&(["ads","trackers","banners"] as const).map((key,i)=>
          <label key={key}><input type="checkbox" checked={policy[key]} onChange={e=>{setPolicyChanged(true);setPolicy({...policy,[key]:e.target.checked})}}/>
          {["Block ads","Block trackers","Hide cookie banners"][i]}</label>)}
        {step===5&&<div className="pin-window">
          <div className="pin-titlebar">
            <span aria-hidden className="pin-dots"><i/><i/><i/></span>
            <button type="button" aria-expanded={moreSites} aria-controls="pin-options" onClick={()=>setMoreSites(!moreSites)}>
              {moreSites?"Fewer sites":"More sites"}
            </button>
          </div>
          <div className="site-picks" id="pin-options" role="group" aria-label="Sites to pin">
            {sites.slice(0,moreSites?sites.length:9).map(([name,url,file,color])=>{
              const chosen=pins.includes(url);
              return <button type="button" key={url} data-href={url} title={name} aria-label={name}
                style={{"--brand":color} as React.CSSProperties} aria-pressed={chosen}
                onClick={()=>pick(old=>old.includes(url)?old.filter(p=>p!==url):[...old,url])}>
                <img src={"/pins/"+file} alt="" width="42" height="42"/>
                {chosen&&<Glyph name="check" className="pin-check"/>}
              </button>;
            })}
          </div>
          <div className="pin-preview" aria-hidden><span/><span/><span/></div>
          <span className="sr-only" role="status">{pins.length} sites selected</span>
        </div>}
        {step===6&&<>
          <button className="welcome-next" onClick={()=>run(async()=>{await b.defaultBrowser();return "Choose Micro in Windows Settings, then return here."})}>Open Windows Settings ↗</button>
          <button onClick={()=>move(7)}>Keep my current browser</button>
        </>}
        {step===7&&<div className="welcome-demo" data-side={layout} data-dark={s.theme==="dark"}>
          <div><b>Micro</b><span>Research</span><span>Reading list</span><span>＋ New tab</span></div>
          <article><strong>{s.greetingName.trim()?<>Hello, <bdi>{s.greetingName.trim()}</bdi></>:"New tab"}</strong><hr/><hr/><hr/></article>
        </div>}
      </fieldset>}
    </div>
  </dialog>
}
