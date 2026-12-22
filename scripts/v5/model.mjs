import {blocks} from '../model.mjs';
import {classify} from '../v3/infer.mjs';
import model from './classifier.json' with {type:'json'};

// Require three adjacent, complete, eligible blocks. Give the weakest one extra weight.
export function peak(rows){
  let score=null,start=null;
  for(let i=2;i<rows.length;i++){
    const a=rows[i-2], b=rows[i-1], c=rows[i];
    if(c.start-a.start!==120 || b.start-a.start!==60 || c.size!==60)continue;
    const value=(a.score+b.score+c.score+Math.min(a.score,b.score,c.score))/4;
    if(score===null||value>score){score=value;start=a.start}
  }
  return {score,start};
}
export function measure(text){
  const {tokens,rows}=blocks(text);
  const scored=rows.map(({x,start,size})=>({start,size,score:classify(model,tokens.slice(start,start+size).join(' '),x)}));
  return {tokens,rows:scored,...peak(scored)};
}
export function analyze(text,{passage,document}){
  const {tokens,rows,score,start}=measure(text);
  const hits=rows.filter(x=>x.score>passage);
  const flagged=score===null?null:score>document;
  const examples=flagged?[{start,text:tokens.slice(start,start+180).join(' ')}]:
    hits.slice(0,2).map(x=>({start:x.start,text:tokens.slice(x.start,x.start+x.size).join(' ')}));
  return {words:tokens.length,parts:rows.length,covered:rows.reduce((n,x)=>n+x.size,0),hits:hits.length,flagged,examples};
}
