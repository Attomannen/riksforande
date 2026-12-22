import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {features} from '../model.mjs';
import {classify} from '../v3/infer.mjs';
import baseline from '../v3/classifier.json' with {type:'json'};
import history from '../history.json' with {type:'json'};
import fresh from '../fresh.json' with {type:'json'};
import extra from './extra-history.json' with {type:'json'};
import holdout from './holdout.json' with {type:'json'};
import model from './classifier.json' with {type:'json'};
import report from './evaluation.json' with {type:'json'};

const ids=[...Object.keys(history),...fresh,...Object.keys(extra),...Object.keys(holdout)];
assert.equal(new Set(ids).size,ids.length);
assert.equal(Object.keys(holdout).length,48);
assert.ok(Object.values(extra).every(year=>year<=2015));
assert.equal(model.threshold,report.threshold);
assert.equal(report.quantile,.995);
assert.ok(!report.training.llama3);
const lines=path=>readFileSync(path,'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
const passes=(m,t)=>classify(m,t,features(t.split(' ')))>m.threshold;
const count=(texts,m)=>({hits:texts.filter(t=>passes(m,t)).length,total:texts.length});
const expanded=lines('scripts/v4/expanded.jsonl');
const seen=new Set(),tasks=new Set();
for(const {family,id,passages,task,synthetic} of expanded){
  assert.ok(synthetic);
  assert.ok(family==='llama3'?holdout[id]:history[id]<=2015);
  tasks.add(task);
  for(const text of passages){
    assert.ok(!seen.has(text.toLowerCase()));
    seen.add(text.toLowerCase());
    assert.equal(text.split(' ').length,60);
    assert.ok(features(text.split(' ')));
  }
}
assert.equal(tasks.size,13);
const select=(rows,family)=>rows.filter(r=>r.family===family).flatMap(r=>r.passages);
assert.equal(select(expanded,'llama').length,report.training.llama);
assert.equal(select(expanded,'gemma').length+174,report.training.gemma);
const old=lines('scripts/v3/additional.jsonl').filter(r=>history[r.id]>=2019);
for(const k of ['llama','gemma']){
  assert.deepEqual(count(select(old,k),model),report.previousTest.bySource[k]);
}
for(const [m,result] of [[model,report.independent],[baseline,report.independentV3]]){
  const {hits,total}=result.llama3;
  assert.deepEqual(count(select(expanded,'llama3'),m),{hits,total});
  assert.equal(result.historical.documents,48);
}
console.log('Verified',seen.size,'new passages, source separation and Llama/Gemma results');
