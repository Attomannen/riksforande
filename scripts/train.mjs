import {readFileSync,writeFileSync} from 'node:fs';
import {historical,documentText} from './data.mjs';
import {features,blocks,score} from './model.mjs';
const ai=split=>readFileSync('scripts/ai-'+split+'.txt','utf8').trim().split(/\r?\n/).map(line=>{
  const x=features(line.split(/\s+/).slice(0,60));
  if(!x)throw Error('Unusable control: '+line.slice(0,24));
  return x;
});
const train=[],cal=[],test=[],manifest={},seen=new Set();
for(let y=2000;y<=2021;y++){
  const group=y<=2015?train:y<=2018?cal:test;
  for(const {id} of await historical(y)){
    if(seen.has(id))continue;
    seen.add(id);
    let text;
    try{text=await documentText(id)}catch(e){console.warn(e.message);continue}
    const {rows}=blocks(text);
    if(rows.length<10)continue;
    manifest[id]=y;
    // Give each bill equal weight in training, regardless of length.
    const all=rows.map(r=>r.x);
    group.push(group===train?Array.from({length:10},(_,i)=>all[Math.floor((i+.5)*all.length/10)]):all);
  }
  console.log(y,group.length);
}
if(train.length<200 || cal.length<35 || test.length<40)throw Error('Insufficient historical data');
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const quant=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor(p*(a.length-1))];
const human=train.flat(),synthetic=ai('train');
const mean=human[0].map((_,j)=>avg(human.map(x=>x[j])));
const sd=mean.map((v,j)=>Math.sqrt(avg(human.map(x=>(x[j]-v)**2)))||1);
const weights=mean.map(()=>0);
const model={mean,sd,weights};
// Balanced ridge logistic regression. A separate historical quantile sets the decision threshold.
const samples=[human,synthetic].flatMap((set,y)=>set.map(x=>({x,y,w:0.5/set.length})));
let bias=0;
for(let step=0;step<250;step++){
  let db=0;
  const dw=weights.map(v=>0.25*v);
  for(const {x,y,w} of samples){
    const error=w*(1/(1+Math.exp(-bias-score(model,x)))-y);
    db+=error;
    for(let j=0;j<x.length;j++)dw[j]+=error*(x[j]-mean[j])/sd[j];
  }
  bias-=0.5*db;
  dw.forEach((v,j)=>weights[j]-=0.5*v);
}
const predict=x=>score(model,x);
model.threshold=quant(cal.flat().map(predict),0.99);
const count=a=>a.filter(x=>x>model.threshold).length;
const negatives=test.flat().map(predict),positives=ai('test').map(predict);
const report={trainingBills:train.length,trainingAI:synthetic.length,calibrationBills:cal.length,
  testBills:test.length,testPassages:negatives.length,historicalHits:count(negatives),
  billsWithHits:test.filter(a=>count(a.map(predict))>0).length,
  aiPassages:positives.length,aiHits:count(positives),
  auc:avg(positives.map(p=>avg(negatives.map(n=>p>n?1:p===n?0.5:0))))};
console.log(report);
writeFileSync('scripts/model.json',JSON.stringify({...model,report},null,2)+'\n');
writeFileSync('scripts/history.json',JSON.stringify(manifest,null,2)+'\n');
