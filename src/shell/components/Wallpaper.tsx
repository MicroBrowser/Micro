import type { BrowserSettings } from "../../browser/types";

type Background = Pick<BrowserSettings,"wallpaperMode"|"wallpaperPreset"|"wallpaperImage"|"wallpaperColor">;
type Texture = Pick<BrowserSettings,"edgeTexture"|"edgeStrength">;

export function wallpaperStyle({wallpaperMode, wallpaperPreset, wallpaperImage, wallpaperColor}: Background) {
  if (!wallpaperMode || wallpaperMode === "theme") return { backgroundColor: "var(--home-paper)" };
  if (wallpaperMode === "color") return {backgroundColor:wallpaperColor};
  if (wallpaperMode === "gallery") return {backgroundImage:`url("/wallpapers/${wallpaperPreset}.jpg")`};
  return wallpaperImage ? {backgroundImage:"url("+JSON.stringify(wallpaperImage)+")"}
    : {backgroundColor:"var(--home-paper)"};
}

// One reusable ordered threshold tile. CSS blends the original wallpaper
// with the current theme without decoding or sampling it on each render.
function orderedMask() {
  const cells:string[]=[];
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    let rank=0;
    for(let bit=0;bit<3;bit++){
      const row=(y>>bit)&1;
      rank=rank*4+2*(((x>>bit)&1)^row)+row;
    }
    cells.push('<rect x="'+x+'" y="'+y+'" width="1" height="1" opacity="'+(rank/63).toFixed(3)+'"/>');
  }
  const tile='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges">'+cells.join("")+'</svg>';
  return 'url("data:image/svg+xml,'+encodeURIComponent(tile)+'")';
}
const threshold=orderedMask();

export function WallpaperShade({edgeTexture,edgeStrength}: Texture) {
  return <div aria-hidden="true" className="wallpaper-shade pointer-events-none absolute inset-0">
    {edgeTexture!=="off" && <div className="edge-dither" data-texture={edgeTexture} style={{opacity:edgeStrength/100}}><span style={{maskImage:threshold}}/></div>}
  </div>;
}

export function TexturePicker({settings,update}:{settings:BrowserSettings;update:(patch:Partial<Texture>)=>void}) {
  return <fieldset className="my-5 px-3">
    <legend className="text-sm font-medium">Edge dithering</legend>
    <p className="mt-1 text-xs opacity-70">Soften the edges with a light texture that follows your theme.</p>
    <div className="my-3 grid grid-cols-3 gap-3">
      {(["off","fine","bold"] as const).map((mode,index)=>
        <label key={mode} className="relative cursor-pointer text-center text-xs">
          <input type="radio" name="texture" className="peer sr-only" value={mode}
            checked={settings.edgeTexture===mode} onChange={()=>update({edgeTexture:mode})}/>
          <span className="relative mb-2 block h-24 overflow-hidden rounded-xl bg-cover bg-center ring-1 ring-zinc-500/25 peer-checked:ring-2 peer-checked:ring-indigo-500 peer-checked:ring-offset-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 dark:ring-offset-zinc-800"
            style={wallpaperStyle(settings)}>
            <WallpaperShade edgeTexture={mode} edgeStrength={settings.edgeStrength}/>
            {mode===settings.edgeTexture&&<span aria-hidden className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-indigo-600 text-white">✓</span>}
          </span>
          <span className="peer-checked:font-semibold">{["Off","Fine","Bold"][index]}</span>
        </label>)}
    </div>
    {settings.edgeTexture!=="off"&&<label className="flex items-center gap-3 text-sm">Intensity
      <input className="min-w-0 flex-1 accent-indigo-500" type="range" min={10} max={100} step={5}
        value={settings.edgeStrength} onChange={event=>update({edgeStrength:event.target.valueAsNumber})}/>
      <output className="w-10 text-right text-xs tabular-nums">{settings.edgeStrength}%</output>
    </label>}
  </fieldset>;
}
