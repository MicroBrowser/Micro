// Regenerate the local walk strips after changing Portrait or petRig.css.
// Uses the same optional Edge and playwright-core setup as benchmark/pets.mjs.
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {mkdirSync, writeFileSync, readFileSync} from "node:fs";
import {createServer} from "vite";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";

const {chromium} = createRequire(resolve("node_modules/.pet-tools/package.json"))("playwright-core");
const vite = await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},appType:"custom"});
const browser = await chromium.launch({channel:"msedge",headless:true});
try {
  const {Portrait} = await vite.ssrLoadModule("/src/shell/components/Pets.tsx");
  const {petNames} = await vite.ssrLoadModule("/src/browser/types.ts");
  const css = readFileSync("src/browser/petRig.css","utf8");
  const size = 100;
  const frames = 12;
  const page = await browser.newPage({viewport:{width:size*frames,height:size}, reducedMotion:"no-preference"});
  mkdirSync("public/pets/walk",{recursive:true});
  for (const name of petNames) {
    const svg = renderToStaticMarkup(createElement(Portrait,{name,size,full:true}));
    await page.setContent(`<style>body{margin:0;display:flex}.pet-buddy{overflow:hidden}${css}</style>`+
      `<div class="pet-buddy" data-motion="true" data-walking="true">${svg}</div>`.repeat(frames));
    const sheet = await page.evaluate(({frames,size})=>{
      const poses = Array.from(document.querySelectorAll(".pet-buddy"));
      const definitions = Array.from(poses[0].querySelectorAll("svg"),(svg,i)=>{
        const layer = svg.cloneNode(true);
        layer.id = "part"+i;
        layer.setAttribute("overflow","visible");
        return new XMLSerializer().serializeToString(layer);
      });
      const rows = poses.map((pose,frame)=>{
        const animations = pose.getAnimations({subtree:true});
        const stride = animations.find(a=>a.animationName==="arm-swing" || a.animationName==="foot-step").effect.getTiming().duration;
        for(const a of animations) {
          a.pause();
          a.currentTime = a.animationName==="eyes-blink" ? 0 : stride * frame / frames + 0.1;
        }
        const parts = Array.from(pose.querySelectorAll("svg"),(svg,i)=>{
          let matrix = new DOMMatrix();
          for(let node=svg; node!==pose; node=node.parentElement) {
            const style = getComputedStyle(node);
            if(style.transform==="none") continue;
            const [x,y] = style.transformOrigin.split(" ").map(parseFloat);
            const local = new DOMMatrix().translate(x,y).multiply(new DOMMatrix(style.transform)).translate(-x,-y);
            matrix = local.multiply(matrix);
          }
          const {a,b,c,d,e,f} = matrix;
          const values = [a,b,c,d,e,f].map(v=>+v.toFixed(4)).join(" ");
          return `<use href="#part${i}" transform="matrix(${values})"/>`;
        });
        return `<svg x="${frame*size}" width="${size}" height="${size}" overflow="hidden">${parts.join("")}</svg>`;
      });
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size*frames} ${size}">\n<defs>\n${definitions.join("\n")}\n</defs>\n${rows.join("\n")}\n</svg>\n`;
    },{frames,size});
    writeFileSync(`public/pets/walk/${name}.svg`,sheet);
  }
} finally {
  await browser.close();
  await vite.close();
}
