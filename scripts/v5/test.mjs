import {strict as assert} from 'node:assert';
import {analyze,measure,peak} from './model.mjs';
import {readFileSync} from 'node:fs';
import evaluation from './evaluation.json' with {type:'json'};
import blind from './test-bills.json' with {type:'json'};
import {classify} from '../v3/infer.mjs';
import classifier from './classifier.json' with {type:'json'};
import {features} from '../model.mjs';

const rows=[0,60,120].map(start=>({start,size:60,score:1}));
assert.deepEqual(peak(rows),{start:0,score:1});
assert.equal(peak([...rows.slice(0,2),{...rows[2],start:180}]).score,null);
assert.equal(peak([...rows.slice(0,2),{...rows[2],size:59}]).score,null);
const text=readFileSync('scripts/v4/fluent.txt','utf8').trim().split(/\s+/).slice(0,60).join(' ');
const repeated=[text,text,text].join(' ');
assert.equal(analyze(text,{passage:-1e8,document:-1e8}).flagged,null);
assert.equal(analyze(repeated,{passage:-1e8,document:1e8}).flagged,false);
const flag=analyze(repeated,{passage:-1e8,document:-1e8});
assert.equal(flag.flagged,true);
assert.equal(flag.examples[0].text,repeated);
assert.equal(measure(text).score,null);
const test=readFileSync('scripts/v5/drafts.jsonl','utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
assert.equal(test.length,148);
assert.equal(test.filter(x=>blind[x.id]).length,36);
assert.ok(test.every(x=>x.synthetic && (x.family!=='llama8'||blind[x.id])));
for(const [family,r] of Object.entries(evaluation.synthetic)){
  const drafts=test.filter(d=>d.family===family&&blind[d.id]);
  assert.equal(drafts.length,r.positive.total);
  const scores=drafts.flatMap(d=>measure(d.text).rows);
  assert.equal(scores.length,r.sections.total);
  assert.equal(scores.filter(x=>x.score>evaluation.thresholds.passage).length,r.sections.hits);
  assert.equal(evaluation.tests.filter(t=>t.family===family&&t.localized).length,r.positive.hits);
}
assert.equal(classify(classifier,text,features(text.split(' '))),measure(text).rows[0].score);
console.log('Verified document boundaries, generation split and passage results');
