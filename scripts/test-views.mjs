import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { runInNewContext } from 'node:vm';
const rows = { HE0334: { score: 2, words: 100, parts: 1 } };
const id = Object.keys(rows)[0];
const docs = [id,'UNKNOWN'].map(dokId => ({dokId,kind:'prop',done:true,date:'2026',title:dokId}));
const h = (tag,...args) => ({tag,args,addEventListener(){},value:tag==='select' ? args.flat().find(x=>x.args?.[0]?.selected)?.args[0].value || '' : ''});
let selected;
const RF = {h, mount:(el,...args)=>el.args=args, api:{propositions:async()=>docs},
  fmtNum:String, fmtDate:String,norm:String,debounce:f=>f,
  ui:new Proxy({pagedList:(el,list)=>selected=list.map(x=>x.dokId)}, {get:(obj,key)=>obj[key] || (()=>null)})};
const context = {window:{RF}, location:{hostname:'antonbroman.com'}, fetch:async()=>({ok:true,json:async()=>rows}), AbortSignal,URLSearchParams};
runInNewContext(readFileSync('assets/js/views/props.js','utf8').replace('  function propCard','  RF.panel = scorePanel; function propCard'),context);
for (const [filter,key] of [['yes',id],['no','UNKNOWN']]) {
  const panel = RF.panel(key);
  await RF.views.props({el:{},query:new URLSearchParams('status=all&analys='+filter),alive:()=>true,setQuery(){}});
  assert.equal(selected.join(),key);
  assert.match(JSON.stringify(panel),filter==='yes'?/flaggades/:/Ingen fulltextanalys/);
}
import { split, summarize } from './scan.mjs';
for (const length of [255,98000,98001,100000,400001,5767149]) {
  const text = 'Hej världen. '.repeat(Math.ceil(length/13)).slice(0,length);
  const chunks = split(text);
  assert.equal(chunks.join(''),text);
  assert.ok(chunks.every(x=>x.length>=255 && x.length<=100000));
}
assert.equal(summarize([{words:100,ai:1},{words:900,ai:0}]).score,10);
