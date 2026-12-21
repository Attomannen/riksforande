import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { runInNewContext } from 'node:vm';
const rows = { HE0334: { hits: 1, words: 100, parts: 1, covered:60, examples:[{start:0,text:"exempel"}] } };
const id = Object.keys(rows)[0];
const docs = [id,'UNKNOWN'].map(dokId => ({dokId,kind:'prop',done:true,date:'2026',title:dokId}));
const h = (tag,...args) => ({tag,args,addEventListener(){},value:tag==='select' ? args.flat().find(x=>x.args?.[0]?.selected)?.args[0].value || '' : ''});
let selected;
const RF = {h, mount:(el,...args)=>el.args=args, api:{propositions:async()=>docs},
  fmtNum:String, fmtDate:String,norm:String,debounce:f=>f,
  ui:new Proxy({pagedList:(el,list)=>selected=list.map(x=>x.dokId)}, {get:(obj,key)=>obj[key] || (()=>null)})};
const context = {window:{RF}, location:{hostname:'antonbroman.com'}, fetch:async()=>({ok:true,json:async()=>({bills:rows,report:{}})}), AbortSignal,URLSearchParams};
runInNewContext(readFileSync('assets/js/views/props.js','utf8').replace('  function propCard','  RF.panel = scorePanel; function propCard'),context);
for (const [filter,key] of [['yes',id],['no','UNKNOWN']]) {
  const panel = RF.panel(key);
  await RF.views.props({el:{},query:new URLSearchParams('status=all&analys='+filter),alive:()=>true,setQuery(){}});
  assert.equal(selected.join(),key);
  assert.match(JSON.stringify(panel),filter==='yes'?/Visa träff/:/Ingen språkanalys/);
}
import { analyze, blocks, features, score } from './model.mjs';
const m = JSON.parse(readFileSync('scripts/model.json'));
const controls = readFileSync('scripts/ai-test.txt','utf8').trim().split(/\r?\n/);
assert.equal(controls.filter(t => score(m, features(t.split(' ').slice(0,60))) > m.threshold).length, m.report.bySource.original.hits);
assert.equal(controls.length, m.report.bySource.original.total);
const txt = controls[0].split(' ').slice(0,60).join(' ');
const mixed = txt + ' ' + '123 '.repeat(60) + txt;
const result = analyze(mixed, {...m, threshold:-Infinity});
assert.equal(result.words,180);
assert.equal(result.covered,120);
assert.equal(result.parts,2);
assert.deepEqual(result.examples.map(x=>x.start),[0,120]);
assert.equal(result.examples[1].text,txt);
assert.equal(blocks('kort text').rows.length,0);
const years = Object.values(JSON.parse(readFileSync('scripts/history.json')));
assert.equal(years.filter(y=>y<=2015).length,m.report.trainingBills);
assert.equal(years.filter(y=>y>=2019).length,m.report.testBills);
assert.equal(years.length,m.report.trainingBills+m.report.calibrationBills+m.report.testBills);
console.log('Views, coverage, historical split and AI controls passed');
const readRows=name=>readFileSync('scripts/'+name+'.jsonl','utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
const history=JSON.parse(readFileSync('scripts/history.json'));
const generated=readRows('generated');
const sources=readRows('public-features');
const sourceKeys=new Map();
for(const entry of sources){
  assert.ok(entry.url.startsWith('https://'));
  assert.ok(!sourceKeys.has(entry.sha256)||sourceKeys.get(entry.sha256)===entry.split);
  sourceKeys.set(entry.sha256,entry.split);
  for(const x of entry.rows)assert.equal(x.length,m.weights.length);
}
assert.equal(sources.filter(e=>e.group==='Kolada').length,30);
assert.equal(new Set(generated.map(g=>g.id)).size,generated.length);
const seen=new Set();
for(const {id,synthetic,passages} of generated){
  assert.ok(history[id]&&synthetic);
  for(const text of passages){
    assert.equal(text.split(' ').length,60);
    assert.ok(!seen.has(text));
    seen.add(text);
  }
}
const evaluation=JSON.parse(readFileSync('scripts/evaluation.json'));
assert.equal(evaluation.trials.length,12);
assert.equal(evaluation.best.objective,Math.max(...evaluation.trials.map(t=>t.objective)));
assert.deepEqual(evaluation.report,m.report);
assert.equal(m.report.bySource.qwen.total,generated.filter(r=>history[r.id]>=2019).flatMap(r=>r.passages).length);
assert.equal(m.report.trainingBySource[0],generated.filter(r=>history[r.id]<=2015).flatMap(r=>r.passages).length);
assert.equal(m.report.aiPassages,Object.values(m.report.bySource).reduce((n,r)=>n+r.total,0));
assert.ok(m.report.historicalHits/m.report.testPassages<=.01);
console.log('Dataset integrity, source separation and model report passed');
const previous=JSON.parse(readFileSync('scripts/v1.json'));
for(const [source,stats] of Object.entries(m.report.bySource)){
  if(source==='original')continue;
  const rows=source==='qwen'
    ? generated.filter(g=>history[g.id]>=2019).flatMap(g=>g.passages.map(t=>features(t.split(' '))))
    : sources.filter(s=>s.group===source&&s.split==='test').flatMap(s=>s.rows);
  const hits=model=>rows.filter(x=>score(model,x)>model.threshold).length;
  assert.equal(rows.length,stats.total);
  assert.equal(hits(m),stats.hits);
  assert.equal(hits(previous),evaluation.before.bySource[source].hits);
}
console.log('Reproduced held-out results for both classifiers');
