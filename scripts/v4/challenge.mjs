import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {classify} from '../v3/infer.mjs';
import {features} from '../model.mjs';
import v3 from '../v3/classifier.json' with {type:'json'};
import v4 from './classifier.json' with {type:'json'};

const passages=readFileSync('scripts/v4/fluent.txt','utf8').trim().split(/\r?\n/).map(x=>x.split(/\s+/).slice(0,60));
assert.equal(passages.length,12);
const result={};
for(const [version,m] of Object.entries({v3,v4})){
  const flags=passages.map(tokens=>{
    const stats=features(tokens);
    assert.ok(tokens.length===60&&stats);
    return classify(m,tokens.join(' '),stats)>m.threshold;
  });
  result[version]={hits:flags.filter(Boolean).length,total:flags.length,flags};
}
if(process.argv.includes('--save'))writeFileSync('scripts/v4/challenge.json',JSON.stringify(result,null,2)+'\n');
else assert.deepEqual(result,JSON.parse(readFileSync('scripts/v4/challenge.json')));
console.log(result);
