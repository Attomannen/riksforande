import {createReadStream,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {classify} from '../v3/infer.mjs';
import model from './classifier.json' with {type:'json'};
import report from './evaluation.json' with {type:'json'};

// Recompute the same order statistic in JS to avoid float32 tie-breaking differences.
const calibration=[],tests=[];
for(const name of ['history','fresh','blind','ai','expansion']){
  const input=createReadStream('lab/'+name+'-rows.jsonl');
  for await(const line of createInterface({input,crlfDelay:Infinity})){
    const [split,group,id,text,,stats]=JSON.parse(line);
    if(!['cal','test','fresh','blind'].includes(split))continue;
    const value=classify(model,text,stats);
    if(split==='cal')calibration.push(value);
    else tests.push({split,group,id,value});
  }
}
calibration.sort((a,b)=>a-b);
const threshold=calibration[Math.ceil((calibration.length-1)*report.quantile)];
assert.ok(Math.abs(threshold-(report.pythonThreshold??report.threshold))<1e-6);
const r=report.previousTest;
function verify(split,group,expected){
  const rows=tests.filter(x=>x.split===split&&x.group===group);
  const hits=rows.filter(x=>x.value>threshold);
  assert.equal(rows.length,expected.total);
  assert.equal(hits.length,expected.hits);
  if(expected.bills||expected.documents){
    assert.equal(new Set(rows.map(x=>x.id)).size,expected.bills??expected.documents);
    assert.equal(new Set(hits.map(x=>x.id)).size,expected.flaggedBills??expected.flagged);
  }
}
verify('test','historical',r.historical);
verify('fresh','historical',r.fresh);
verify('test','liquid',r.liquidStress);
for(const [group,expected] of Object.entries(r.bySource))verify('test',group,expected);
for(const [group,expected] of Object.entries(report.independent))verify('blind',group,expected);
report.pythonThreshold??=report.threshold;
model.threshold=report.threshold=threshold;
writeFileSync('scripts/v4/classifier.json',JSON.stringify(model)+'\n');
writeFileSync('scripts/v4/evaluation.json',JSON.stringify(report,null,2)+'\n');
console.log('Verified',tests.length,'test passages and',calibration.length,'calibration passages');
