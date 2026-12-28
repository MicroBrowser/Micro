import "./CollectionEditor.css";
export const colors=["#64748b","#6366f1","#a855f7","#db2777","#ea580c","#0d9488","#16803d","#d53538"];
const names=["Slate","Indigo","Purple","Pink","Orange","Teal","Green","Red"];

export function ColorPicker({value,onChange,label="Color"}:{value:string;onChange:(color:string)=>void;label?:string}) {
  return <div role="group" aria-label={label}>
    <div className="caption">{label}<span>{names[colors.indexOf(value)]}</span></div>
    <div className="swatches">
      {colors.map((color,i)=><button key={color} type="button" title={names[i]} aria-label={names[i]}
        onClick={()=>onChange(color)} aria-pressed={color===value} style={{backgroundColor:color,color}}/>)}
    </div>
  </div>;
}
