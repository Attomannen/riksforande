import {documentText} from '../data.mjs';
import {blocks} from '../model.mjs';
import {classify} from '../v3/infer.mjs';
import v4 from '../v4/classifier.json' with {type:'json'};
import blind from './test-bills.json' with {type:'json'};
import {readFileSync,writeFileSync} from 'node:fs';
const drafts=readFileSync('scripts/v5/drafts.jsonl','utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
const report={negative:{hits:0,total:0},positive:{hits:0,total:0}};
function any({rows,tokens},from=0,to=tokens.length){
  return rows.some(({start,size,x})=>start<to&&start+size>from&&
    classify(v4,tokens.slice(start,start+size).join(' '),x)>v4.threshold);
}
for(const id of Object.keys(blind)){
  const original=blocks(await documentText(id));
  report.negative.total++;
  if(any(original))report.negative.hits++;
  const d=drafts.find(v=>v.id===id);
  if(!d)continue;
  const {tokens}=original,at=Math.floor(tokens.length/2),insert=d.text.split(/\s+/);
  const mixed=blocks([...tokens.slice(0,at),...insert,...tokens.slice(at)].join(' '));
  report.positive.total++;
  if(any(mixed,at,at+insert.length))report.positive.hits++;
}
console.log(report);
writeFileSync('scripts/v5/comparison.json',JSON.stringify(report,null,2)+'\n');
