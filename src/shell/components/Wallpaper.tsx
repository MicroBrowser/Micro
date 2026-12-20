import type { BrowserSettings } from "../../browser/types";

type Background = Pick<BrowserSettings,"wallpaperMode"|"wallpaperImage"|"wallpaperColor">;
type Texture = Pick<BrowserSettings,"edgeTexture"|"edgeStrength">;

export function wallpaperStyle({wallpaperMode, wallpaperImage, wallpaperColor}: Background) {
  if (wallpaperMode === "color") return {backgroundColor:wallpaperColor};
  const source = wallpaperMode === "image" && wallpaperImage || "/lake.jpg";
  return {backgroundImage:"url("+JSON.stringify(source)+")"};
}

export function WallpaperShade({edgeTexture,edgeStrength}: Texture) {
  return <div aria-hidden="true" className="wallpaper-shade pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-black/25 to-black/40">
    {edgeTexture!=="off" && <div className="edge-dither" data-texture={edgeTexture} style={{opacity:edgeStrength/100}}/>}
  </div>;
}

export function TexturePicker({settings,update}:{settings:BrowserSettings;update:(patch:Partial<Texture>)=>void}) {
  return <fieldset className="my-5 px-3">
    <legend className="text-sm font-medium">Edge dithering</legend>
    <p className="mt-1 text-xs opacity-70">Fade a pattern of dots into the edges of your background.</p>
    <div className="my-3 grid grid-cols-3 gap-3">
      {(["off","fine","bold"] as const).map((mode,index)=>
        <label key={mode} className="cursor-pointer text-center text-xs">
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
