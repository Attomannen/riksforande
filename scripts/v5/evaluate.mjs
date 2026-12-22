import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {documentText} from '../data.mjs';
import {measure} from './model.mjs';
import history from '../history.json' with {type:'json'};
import fresh from '../fresh.json' with {type:'json'};
import previous from '../v4/holdout.json' with {type:'json'};
import extra from '../v4/extra-history.json' with {type:'json'};
import blind from './test-bills.json' with {type:'json'};
import {classify} from '../v3/infer.mjs';
import model from './classifier.json' with {type:'json'};

const lines=f=>readFileSync(f,'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
const calibration=[...Object.keys(history).filter(id=>history[id]>=2016),...fresh,...Object.keys(previous)];
const ids=[...Object.keys(history),...fresh,...Object.keys(previous),...Object.keys(extra),...Object.keys(blind)];
assert.equal(ids.length,new Set(ids).size);
const passages=[],peaks=[];
for(const id of calibration){
  const {rows,score}=measure(await documentText(id));
  if(score!==null)peaks.push(score);
  if(history[id]<=2018)for(const r of rows)passages.push(r.score);
}
const limit=a=>a.sort((x,y)=>x-y)[Math.ceil(.995*(a.length-1))];
const thresholds={passage:limit(passages),document:limit(peaks)};
const {passage,document}=thresholds;
console.log('Calibration',thresholds,peaks.length);
const counts=()=>({hits:0,total:0});
function add(counter,hit){counter.total++;if(hit)counter.hits++}
const historical=counts(),negative=counts(),legacy=counts(),bySource={},synthetic={};
for(const [split,group,,text,,x] of lines('lab/ai-rows.jsonl')){
  if(split!=='test'||group==='liquid')continue;
  const hit=classify(model,text,x)>passage;
  add(legacy,hit);
  add(bySource[group]??=counts(),hit);
}
assert.equal(legacy.total,260);
const drafts=lines('scripts/v5/drafts.jsonl').filter(x=>blind[x.id]);
assert.equal(drafts.length,36);
assert.equal(new Set(drafts.map(x=>x.id)).size,36);
const tests=[];
for(const id of Object.keys(blind)){
  const {tokens,rows,score}=measure(await documentText(id));
  if(score!==null)add(negative,score>document);
  for(const r of rows)add(historical,r.score>passage);
  const d=drafts.find(x=>x.id===id);
  if(!d)continue;
  const group=synthetic[d.family]??={positive:counts(),long:counts(),sections:counts()};
  const sample=measure(d.text);
  for(const row of sample.rows)add(group.sections,row.score>passage);
  // Insert the complete draft in the middle, keeping the offset independent of text boundaries.
  const at=Math.floor(tokens.length/2), n=sample.tokens.length;
  const mixed=measure([...tokens.slice(0,at),...sample.tokens,...tokens.slice(at)].join(' '));
  const flag=mixed.score!==null&&mixed.score>document;
  const localized=flag&&mixed.start<at+n&&mixed.start+180>at;
  add(group.positive,localized);
  if(n>=180)add(group.long,localized);
  tests.push({id,family:d.family,words:n,flag,localized});
}
const fluent=counts();
for(const line of readFileSync('scripts/v4/fluent.txt','utf8').trim().split(/\r?\n/)){
  const sample=measure(line);
  add(fluent,sample.rows[0].score>passage);
}
const report={fluent,thresholds,calibration:peaks.length,negative,historical,legacy,bySource,synthetic,tests};
writeFileSync('scripts/v5/evaluation.json',JSON.stringify(report,null,2)+'\n');
console.log({negative,historical,legacy,synthetic:JSON.stringify(synthetic)});
