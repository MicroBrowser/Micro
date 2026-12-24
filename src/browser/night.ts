export type Night = {mode:"off"|"on"|"schedule";start:string;end:string;strength:number};
const time=(v:unknown,fallback:string)=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)?v:fallback;
export function readNight(value?:Partial<Night>):Night {
  return {mode:value?.mode==="on"||value?.mode==="schedule"?value.mode:"off",
    start:time(value?.start,"21:00"),end:time(value?.end,"07:00"),
    strength:Number.isInteger(value?.strength)?Math.max(1,Math.min(35,value!.strength!)):16};
}
export function warmth(n:Night,date:Date){
  if(n.mode!=="schedule")return n.mode==="on"?n.strength:0;
  const clock=date.getHours()*60+date.getMinutes();
  const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
  const a=minutes(n.start), b=minutes(n.end);
  return (a<b?clock>=a&&clock<b:a>b&&(clock>=a||clock<b))?n.strength:0;
}
