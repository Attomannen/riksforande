import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {features} from '../model.mjs';
import history from '../history.json' with {type:'json'};
import fresh from '../fresh.json' with {type:'json'};
import model from './classifier.json' with {type:'json'};
import report from './evaluation.json' with {type:'json'};
import {classify} from './infer.mjs';

assert.equal(new Set(fresh).size,64);
assert.ok(fresh.every(id=>!Object.hasOwn(history,id)));
assert.equal(report.threshold,model.threshold);
assert.ok(!report.training.llama && !report.training.liquid);
const seen=new Set(), results={};
for(const line of readFileSync('scripts/v3/additional.jsonl','utf8').trim().split(/\r?\n/)){
  const {id,family,passages,synthetic}=JSON.parse(line);
  assert.ok(synthetic && history[id]);
  if(family==='llama')assert.ok(history[id]>=2019);
  for(const text of passages){
    assert.ok(!seen.has(text.toLowerCase()));
    seen.add(text.toLowerCase());
    const words=text.split(' '), x=features(words);
    assert.ok(x && words.length===60);
    if(history[id]<2019)continue;
    const r=results[family]??={hits:0,total:0};
    r.total++;
    if(classify(model,text,x)>model.threshold)r.hits++;
  }
}
assert.deepEqual(results,{gemma:report.after.bySource.gemma,llama:report.after.bySource.llama,liquid:report.after.liquidStress});
for(const r of [report.before,report.after]){
  for(const key of ['hits','total'])assert.equal(r.ai[key],Object.values(r.bySource).reduce((s,v)=>s+v[key],0));
}
console.log('Verified additional controls',results);
