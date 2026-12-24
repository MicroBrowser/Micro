import {test} from "node:test";
import assert from "node:assert/strict";
import {protectBackup} from "../src/browser/backup.ts";
import {readArchive,reviewSites,approvedArchive} from "../src/browser/migration.ts";

const secret = "quiet green forest";
const data = JSON.stringify({version:1,profiles:[{name:"Personal",text:"ሰላም".repeat(18000)},{name:"Work"}]});
const file = text => new File([text], "profiles.micro");

test("backup protects the full archive and reveals names only after unlock", async () => {
  const sealed = await protectBackup(data,secret);
  assert.ok(!sealed.includes("Personal"));
  assert.notEqual(await protectBackup(data,secret),sealed);
  assert.deepEqual(await readArchive(file(sealed), secret),{names:["Personal","Work"],text:data});
  await assert.rejects(readArchive(file(sealed),"wrong password"),/Could not unlock/);
  const altered = sealed.slice(0,80)+(sealed[80]==="A"?"B":"A")+sealed.slice(81);
  await assert.rejects(readArchive(file(altered),secret),/Could not unlock/);
  await assert.rejects(readArchive(file(sealed.slice(0,-4)),secret),/Could not unlock/);
});

test("no plaintext fallback or empty export password",async()=>{
  await assert.rejects(readArchive(file(data),secret),/password-protected/);
  await assert.rejects(protectBackup(data,"short"),/12 characters/);
  await assert.rejects(protectBackup(data," ".repeat(12)),/12 characters/);
});

test("site approvals are opt-in and isolated by profile",()=>{
  const profile={sites:{"https://one.test":{css:"nav{}",pages:{}}}};
  const text=JSON.stringify({profiles:[profile,profile]});
  const [one,two]=reviewSites(text,"");
  assert.equal(reviewSites(approvedArchive(text,[]),"").length,0);
  assert.deepEqual(reviewSites(approvedArchive(text,[two.key]),""),[two]);
  assert.deepEqual(reviewSites(text,"0"),[one]);
});
