import {currentMonitor,getCurrentWindow} from "@tauri-apps/api/window";
import {PhysicalPosition,PhysicalSize} from "@tauri-apps/api/dpi";

// Serialize setup and restore when the dialog is closed or remounted mid-resize.
let pending=Promise.resolve();
export function fitWelcomeWindow(){
  const win=getCurrentWindow();
  let disposed=false;
  let restore:(()=>Promise<void>)|undefined;
  const framed=async()=>!(await win.isMaximized()||await win.isFullscreen());
  pending=pending.then(async()=>{
    if(disposed||await win.isFullscreen())return;
    const maximized=await win.isMaximized();
    if(disposed)return;
    if(maximized){
      await win.toggleMaximize();
      restore=async()=>{if(await framed())await win.toggleMaximize()};
    }
    const [monitor,origin,size]=await Promise.all([currentMonitor(),win.outerPosition(),win.innerSize()]);
    if(disposed||!monitor)return;
    const {workArea,scaleFactor}=monitor;
    const width=Math.round(Math.min(960*scaleFactor,workArea.size.width*.94));
    const height=Math.round(Math.min(640*scaleFactor,workArea.size.height*.94));
    const x=workArea.position.x+Math.round((workArea.size.width-width)/2);
    const y=workArea.position.y+Math.round((workArea.size.height-height)/2);
    await win.setSize(new PhysicalSize(width,height));
    restore=async()=>{
      if(!await framed())return;
      const actual=await win.innerSize();
      // Leave deliberate manual resizing alone.
      if(Math.abs(actual.width-width)>2||Math.abs(actual.height-height)>2)return;
      await win.setSize(size);
      await win.setPosition(origin);
      if(maximized)await win.toggleMaximize();
    };
    if(!disposed)await win.setPosition(new PhysicalPosition(x,y));
  }).catch(console.warn);
  return ()=>{
    disposed=true;
    pending=pending.then(()=>restore?.()).catch(console.warn);
  };
}
