export const colors=["#64748b","#6366f1","#a855f7","#db2777","#ea580c","#0d9488","#16803d","#d53538"];
const names=["Slate","Indigo","Purple","Pink","Orange","Teal","Green","Red"];

export function ColorPicker({value,onChange}:{value:string;onChange:(color:string)=>void}) {
  return <fieldset>
    <legend className="text-xs font-medium opacity-70">Color</legend>
    <div className="mt-2 grid grid-cols-8 gap-1">
      {colors.map((color,i)=><button key={color} type="button" title={names[i]} aria-label={names[i]}
        onClick={()=>onChange(color)} aria-pressed={color===value}
        className="aspect-square w-full max-w-5 rounded-full text-xs text-white hover:brightness-110"
        style={{backgroundColor:color}}>{color===value?"✓":""}</button>)}
    </div>
  </fieldset>;
}
