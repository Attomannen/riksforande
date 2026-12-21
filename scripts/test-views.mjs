import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { runInNewContext } from 'node:vm';
const rows = JSON.parse(readFileSync('assets/sloptotal.json'));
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
  assert.match(JSON.stringify(panel),filter==='yes'?/Råpoäng/:/Inget utdrag/);
}
