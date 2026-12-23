// Run after pnpm build. Requires Edge and a local playwright-core installation.
// To keep it separate, install with npm install --prefix node_modules/.pet-tools playwright-core
// and run node benchmark/pets.mjs from the repository root.
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {readdirSync, statSync} from "node:fs";
import {preview} from "vite";

const {chromium} = createRequire(resolve("node_modules/.pet-tools/package.json"))("playwright-core");
const server = await preview({preview:{port:5470, host:"127.0.0.1", strictPort:true}});
let browser;

function bytes(dir) {
  return readdirSync(dir,{recursive:true}).reduce((total,file)=>{
    const stat = statSync(resolve(dir,file));
    return total + (stat.isFile() ? stat.size : 0);
  },0);
}

async function sample(page, cpu) {
  await page.addInitScript(()=>localStorage.setItem("micro-settings",JSON.stringify({
    tabLayout:"horizontal", pet:{character:"Rusty",motion:true,enabled:true,size:36}
  })));
  const client = await page.context().newCDPSession(page);
  await client.send("Performance.enable");
  const metrics = async()=>Object.fromEntries(
    (await client.send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value])
  );
  await page.goto("http://127.0.0.1:5470");
  await page.waitForSelector(".pet-route .pet-buddy");
  await page.waitForTimeout(650);
  const before = await metrics();
  const start = await cpu();
  const result = await page.evaluate(async()=>{
    const frames = [];
    const pet = document.querySelector(".pet-buddy");
    const t0 = performance.now();
    let prev = t0;
    const x = pet.getBoundingClientRect().x;
    await new Promise(done=>requestAnimationFrame(function frame(t) {
      if(t>prev) frames.push(t-prev);
      prev=t;
      if(t-t0>8000) done();
      else requestAnimationFrame(frame);
    }));
    return {
      rafPerSecond:frames.length/8,
      p95Ms:frames.sort((a,b)=>a-b)[Math.floor(.95*frames.length)],
      travelPx:Math.round(pet.getBoundingClientRect().x-x),
      resourceBytes:performance.getEntriesByType("resource").reduce((s,e)=>s+e.decodedBodySize,0),
      videos:document.querySelectorAll("video").length
    };
  });
  const end = await cpu();
  const after = await metrics();
  if(Math.abs(result.travelPx)<10) throw Error("Pet did not move. Check reduced motion settings.");
  return {...result, cpuMs:Math.round((end-start)*1000),
    mainMs:Math.round((after.TaskDuration-before.TaskDuration)*1000),
    heapKiB:Math.round(after.JSHeapUsedSize/1024)};
}

try {
  browser = await chromium.launch({channel:"msedge",headless:true});
  const session = await browser.newBrowserCDPSession();
  const cpu = async()=>(await session.send("SystemInfo.getProcessInfo"))
    .processInfo.reduce((sum,p)=>sum+p.cpuTime,0);
  console.log({distBytes:bytes("dist"), petBytes:bytes("dist/pets")});
  const runs = [];
  for(let i=-1;i<3;i++) {
    const page = await browser.newPage({viewport:{width:1200,height:780}});
    const result = await sample(page,cpu);
    if(i>=0) runs.push(result);
    await page.close();
  }
  console.table(runs);
  console.log("Medians",Object.fromEntries(Object.keys(runs[0]).map(key=>
    [key,runs.map(r=>r[key]).sort((a,b)=>a-b)[1]]
  )));
} finally {
  await browser?.close();
  await server.close();
}
