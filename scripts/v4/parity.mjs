import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {classify} from '../v3/infer.mjs';
import model from './classifier.json' with {type:'json'};
import report from './evaluation.json' with {type:'json'};
const lines=readFileSync('lab/v4parity.jsonl','utf8').trim().split(/\r?\n/);
let max=0;
for(const line of lines){
  const [text,value,stats]=JSON.parse(line);
  const actual=classify(model,text,stats);
  max=Math.max(max,Math.abs(value-actual));
  assert.equal(actual>model.threshold,value>report.pythonThreshold);
}
assert.ok(max<.00001);
console.log('Passages verified:',lines.length,'max deviation:',max);
