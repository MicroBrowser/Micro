import "./CollectionEditor.css";
export const colors=["#64748b","#6366f1","#a855f7","#db2777","#ea580c","#0d9488","#16803d","#d53538"];
const names=["Slate","Indigo","Purple","Pink","Orange","Teal","Green","Red"];

export function ColorPicker({value,onChange}:{value:string;onChange:(color:string)=>void}) {
  return <div role="group" aria-label="Color">
    <div className="caption">Color<span>{names[colors.indexOf(value)]}</span></div>
    <div className="swatches">
      {colors.map((color,i)=><button key={color} type="button" title={names[i]} aria-label={names[i]}
        onClick={()=>onChange(color)} aria-pressed={color===value} style={{backgroundColor:color,color}}/>)}
    </div>
  </div>;
}
