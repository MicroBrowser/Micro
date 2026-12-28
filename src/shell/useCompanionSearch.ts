import {useCallback,useEffect,useRef,useState} from "react";
import {petSpeech} from "../browser/api";
import {shellStorageKey} from "../browser/profiles";
import {companionQuery,readLog,recordSearch,type SearchLog} from "../browser/companion";
import type {BrowserSettings} from "../browser/types";

type View="search"|"history"|"listening";
export function useCompanionSearch(settings:BrowserSettings,privateMode:boolean,notify:(text:string)=>void,desktopLogKey?:string) {
  const prefs=settings.companion;
  const enabled=settings.pet.enabled && prefs.enabled;
  const [anchor,setAnchor]=useState<{x:number;y:number}>();
  const [sent,setSent]=useState<{query:string;provider:string}>();
  const [view,setView]=useState<View>();
  const [query,setQuery]=useState("");
  const [provider,setProvider]=useState("");
  const [waitingVoice,setWaitingVoice]=useState(false);
  useEffect(()=>{
    if(waitingVoice&&provider&&view==="search"&&prefs.voice){
      setWaitingVoice(false);setDictating(true);
    }
  },[provider,waitingVoice,view,prefs.voice]);
  const [error,setError]=useState("");
  const [dictating,setDictating]=useState(false);
  const [always,setAlways]=useState(false);
  const [pending,setPending]=useState(false);
  const key=desktopLogKey??shellStorageKey("micro-companion-log");
  const [log,setLog]=useState<SearchLog>({recent:[],frequent:[]});
  const awake=enabled && prefs.voice && !privateMode && always && (!settings.pet.desktop || !!desktopLogKey);
  const listening=awake && !view;
  const mounted=useRef(true);

  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false};
  },[]);

  // Read history only when the dialog or a settings action needs it.
  const loadLog=useCallback(()=>{
    if (privateMode) return;
    try {return readLog(localStorage.getItem(key))}
    catch {notify("Could not read companion history from this profile.")}
  },[key,privateMode,notify]);
  const show=useCallback((page:View)=>{
    setLog(loadLog() ?? {recent:[],frequent:[]});
    setView(page);
  },[loadLog]);

  function save(next:SearchLog) {
    if (privateMode || !mounted.current) return;
    try {
      if (next.recent.length || next.frequent.length) localStorage.setItem(key,JSON.stringify(next));
      else localStorage.removeItem(key);
      setLog(next);
      return true;
    } catch {notify("Could not update companion history. Check storage space and profile access.")}
  }
  const close=useCallback(()=>{
    setWaitingVoice(false);setView(undefined);setSent(undefined);setAnchor(undefined);setDictating(false);setQuery("");setProvider("");setError("");
  },[]);
  useEffect(()=>{close();setAlways(false)},[privateMode,enabled,close,key,settings.pet.desktop]);
  useEffect(()=>{if(!prefs.voice){setAlways(false);setDictating(false)}},[prefs.voice]);

  useEffect(()=>{
    if(!sent) return;
    const timer=window.setTimeout(close,1400);
    return ()=>window.clearTimeout(timer);
  },[sent,close]);

  function open(page:View="search", voice=false, at?:{x:number;y:number}) {
    if(at) setAnchor(at);
    setSent(undefined);
    if (!enabled) {notify("Enable your pet and companion search in Settings > Pets.");return}
    setError("");
    show(page);
    if (voice && !prefs.voice) setError("Voice input is turned off in Settings > Pets.");
    setWaitingVoice(voice&&prefs.voice&&!provider);
    if(voice&&prefs.voice&&!provider)setError("Choose a provider to start voice input.");
    setDictating(!!provider && voice && prefs.voice && !dictating);
  }

  useEffect(()=>{
    if (!enabled || !prefs.voice || (!listening && !dictating)) return;
    let cancelled=false;
    let id="";
    let timer:number;
    async function recognize() {
      id=crypto.randomUUID();
      try {
        const text=await petSpeech(listening?"wake":"dictate",id);
        if (cancelled) return;
        if (listening) {
          if (!text) {timer=window.setTimeout(recognize,150);return}
          show("search");
          setWaitingVoice(true);
          setError("Choose a provider to start voice input.");
        } else {
          setQuery(text.trim().replace(/[.?!]$/,""));
          setDictating(false);
        }
      } catch (cause) {
        if (cancelled) return;
        const message=String(cause);
        setAlways(false);
        setDictating(false);
        setError(message);
        if (listening) notify(message);
      }
    }
    // Avoid starting a device during React's discarded mount.
    timer=window.setTimeout(recognize,80);
    return ()=>{
      cancelled=true;
      window.clearTimeout(timer);
      if (id) void petSpeech("stop",id).catch(e=>notify("Could not stop voice recognition. "+String(e)));
    };
  },[dictating,listening,enabled,prefs.voice,notify,show]);

  async function submit(navigate:(url:string)=>Promise<void>) {
    if (pending || dictating) return;
    setError("");
    try {
      if(!provider)throw Error("Choose a provider first.");
      const target=companionQuery(query,settings,provider);
      if (!navigator.onLine) throw Error("You appear to be offline. Reconnect and retry your search.");
      setPending(true);
      await navigate(target.url);
      if (!privateMode && (prefs.history || prefs.recommend)) save(recordSearch(log,prefs,target.query,target.provider));
      setSent({query:target.query,provider:target.provider});setQuery("");setProvider("");
    } catch(cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the search. "+String(cause));
    } finally {setPending(false)}
  }
  return {desktop:!!desktopLogKey,view,sent,anchor,open,close,enabled,query,setQuery,provider,setProvider,error,setError,pending,submit,
    dictating,always:awake,setAlways,listening,privateMode,log,clear:(part:keyof SearchLog)=>{
      const current=loadLog();
      return current && save({...current,[part]:[]});
    }};
}
export type CompanionSearch = ReturnType<typeof useCompanionSearch>;
