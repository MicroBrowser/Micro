import test from "node:test";
import assert from "node:assert/strict";
import { mergeBookmarks, bookmarkHTML, historyCSV, parseHistory } from "../src/browser/migration.ts";

test("bookmark migration preserves existing titles and rejects unsafe schemes and credentials",()=>{
  const saved = [{url:"https://example.com/",title:"Keep"}];
  const incoming = ["https://EXAMPLE.com","javascript:alert(1)","http://user:pass@example.com","http://micro.internal","https://a.test/#one","https://a.test/#one"].map(url=>({url,title:""}));
  const merged = mergeBookmarks(saved,incoming);
  assert.deepEqual(merged,[...saved,{url:"https://a.test/#one",title:"a.test"}]);
  assert.deepEqual(mergeBookmarks(merged,incoming),merged);
});

test("browser bookmark exports escape titles and URL attributes",()=>{
  const html=bookmarkHTML([{url:'https://a.test/?x=2&y=3',title:'<script>"hi"</script>'}]);
  assert.match(html,/NETSCAPE-Bookmark-file-1/);
  assert.match(html,/x=2&amp;y=3/);
  assert.match(html,/&lt;script&gt;&quot;hi&quot;/);
  assert.doesNotMatch(html,/<script>/);
});

test("CSV exports quote spreadsheet formulas, commas and double quotes",()=>{
  const csv=historyCSV([{url:'https://a.test/',title:'=SUM(1,2)"',time:1700000000000,visits:4}]);
  assert.equal(csv.split("\r\n")[1],`2023-11-14T22:13:20.000Z,"'=SUM(1,2)""","https://a.test/",4`);
});

test("history CSV can be imported again with visit counts, dates and escaped titles",()=>{
  const items=[
    {url:"https://a.test/",title:'  =SUM(1,2)"',time:1700000000000,visits:4},
    {url:"https://b.test/",title:"first\nsecond",time:0,visits:2},
  ];
  const {rows,total}=parseHistory(historyCSV(items));
  assert.equal(total,items.length);
  assert.deepEqual(rows,items.map(item=>[item.url,item.title,item.time,item.visits]));
});

test("setup accepts Micro backup or plain exports without silently ignoring files",async()=>{
  const {microFiles}=await import("../src/browser/migration.ts");
  const archive=new File([],"profiles.micro");
  const bookmarks=new File([],"Micro bookmarks.html");
  const history=new File([],"Micro history.CSV");
  assert.equal(microFiles([archive]).backup,archive);
  assert.deepEqual(microFiles([history,bookmarks]).plain,[bookmarks,history]);
  assert.deepEqual(microFiles([history]).plain,[history]);
  assert.throws(()=>microFiles([bookmarks,archive]));
  assert.throws(()=>microFiles([history,history]));
  assert.throws(()=>microFiles([new File([],"unknown.json")]));
});
