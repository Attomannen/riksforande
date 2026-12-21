import {readFileSync,writeFileSync} from 'node:fs';
import {features,score} from './model.mjs';
import {corpus} from './corpus.mjs';
import history from './history.json' with {type:'json'};
import previous from './v1.json' with {type:'json'};

const lines=name=>readFileSync('scripts/'+name,'utf8').trim().split(/\r?\n/);
const jsonl=name=>lines(name+'.jsonl').map(line=>JSON.parse(line));
const vector=text=>{
  const x=features(text.split(/\s+/).slice(0,60));
  if(!x || x.some(v=>!Number.isFinite(v)))throw Error('Invalid example');
  return x;
};
const controls=group=>lines('ai-'+group+'.txt').map(vector);
const extra=controls('extra');
const originals=controls('train');
const generated=jsonl('generated');
const sources=jsonl('public-features');
const qwen=(min,max)=>generated.filter(g=>history[g.id]>=min&&history[g.id]<=max)
  .flatMap(g=>g.passages.map(vector));
const publicRows=(split,group='Kolada')=>sources.filter(s=>s.split===split&&s.group===group).flatMap(s=>s.rows);
const docs=await corpus();
const period=(min,max)=>docs.filter(d=>d.year>=min&&d.year<=max).map(d=>d.rows);
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const quant=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor(p*(a.length-1))];
const count=(a,m)=>a.filter(x=>score(m,x)>m.threshold).length;
const pct=(a,m)=>count(a,m)/a.length;
const dot=(a,b)=>{let v=0;for(let i=0;i<a.length;i++)v+=a[i]*b[i];return v};
const scale=(x,mean,sd)=>Float64Array.from(x,(v,j)=>(v-mean[j])/sd[j]);

// Balanced ridge regression. All passages from a source have the same partition.
function fit(negative,positive,lambda){
  const pool=negative.concat(...positive);
  const mean=pool[0].map((_,j)=>avg(pool.map(x=>x[j])));
  const sd=mean.map((v,j)=>Math.max(.009,Math.sqrt(avg(pool.map(x=>(x[j]-v)**2)))));
  const groups=[negative,...positive];
  const samples=groups.flatMap((rows,i)=>rows.map(x=>({
    x:scale(x,mean,sd),y:Number(i>0),w:[.5,.25,.175,.075][i]/rows.length
  })));
  const weights=mean.map(()=>0);
  let bias=0;
  for(let step=0;step<110;step++){
    const grad=weights.map(w=>lambda*w);
    let db=0;
    for(const {x,y,w} of samples){
      const e=w*(1/(1+Math.exp(-bias-dot(weights,x)))-y);
      db+=e;
      for(let j=0;j<x.length;j++)grad[j]+=e*x[j];
    }
    bias-=.22*db;
    for(let j=0;j<weights.length;j++)weights[j]-=.22*grad[j];
  }
  // An intercept cancels when comparing ranks to a historical percentile.
  return {mean,sd,weights};
}
function* rounds(negativeDocs,positive,lambda,n){
  const selected=new Set();
  for(const rows of negativeDocs)
    for(let i=0;i<20;i++)selected.add(rows[Math.floor((i+.5)*rows.length/20)]);
  for(let k=1;k<=n;k++){
    const m=fit([...selected],positive,lambda);
    yield m;
    if(k===n)break;
    // Mine one previously unseen hard negative per training document.
    for(const rows of negativeDocs){
      let best=-Infinity,chosen;
      for(const row of rows){
        if(selected.has(row))continue;
        const s=score(m,row);
        if(s>best){best=s;chosen=row}
      }
      if(chosen)selected.add(chosen);
    }
  }
}

const development=[qwen(2013,2015),extra.slice(8),publicRows('dev')];
const initial=[qwen(2000,2012),originals.concat(extra.slice(0,8)),publicRows('train')];
if(initial[0].length<150||development[0].length<30)throw Error('Incomplete generation');
const validation=period(2013,2015).flat();
const trials=[];
for(const lambda of [.05,.25,1]){
  let round=0;
  for(const m of rounds(period(2000,2012),initial,lambda,4)){
    const ranks=validation.map(x=>score(m,x));
    const at=p=>{
      m.threshold=quant(ranks,p);
      return development.map(a=>pct(a,m));
    };
    const recalls=at(.99);
    const objective=.8*avg(recalls)+.2*avg(at(.975));
    trials.push({lambda,round:++round,recalls,objective});
  }
}
const best=trials.reduce((a,b)=>a.objective>=b.objective?a:b);
console.log('Selected on development only:',best);
if(process.argv.includes('--dev'))process.exit(0);

// Freeze configuration, include development topics, then calibrate on untouched years.
const training=[qwen(2000,2015),originals.concat(extra),publicRows('train').concat(publicRows('dev'))];
const model=[...rounds(period(2000,2015),training,best.lambda,best.round)].at(-1);
const calibration=period(2016,2018);
model.threshold=quant(calibration.flat().map(x=>score(model,x)),.99);
const test=period(2019,2021),negative=test.flat();
const categories={original:controls('test'),qwen:qwen(2019,2021)};
for(const name of new Set(sources.map(s=>s.group)))categories[name]=publicRows('test',name);
if(categories.qwen.length<35)throw Error('Missing test generation');
const positives=Object.values(categories).flat();
function evaluate(m){
  const scores=negative.map(x=>score(m,x));
  const auc=avg(positives.map(x=>{
    const v=score(m,x);
    return avg(scores.map(n=>v>n?1:v===n ? 0.5 : 0));
  }));
  return {
    testBills:test.length,testPassages:negative.length,historicalHits:count(negative,m),
    billsWithHits:test.filter(a=>count(a,m)>0).length,
    aiPassages:positives.length,aiHits:count(positives,m),auc,
    bySource:Object.fromEntries(Object.entries(categories).map(([k,a])=>[k,{hits:count(a,m),total:a.length}]))
  };
}
const before=evaluate(previous),after=evaluate(model);
// Diagnostic only. Compare ranking at the old model's false-alarm budget.
// This threshold is never used for deployment or selection.
const ordered=negative.map(x=>score(model,x)).sort((a,b)=>b-a);
const matched={...model,threshold:ordered[before.historicalHits]};
const matchedBudget={historicalHits:count(negative,matched),aiHits:count(positives,matched)};
const report={trainingBills:period(2000,2015).length,trainingAI:training.flat().length,
  trainingBySource:training.map(a=>a.length),calibrationBills:calibration.length,...after};
console.log(JSON.stringify({before,report},null,2));
writeFileSync('scripts/evaluation.json',JSON.stringify({trials,best,before,report,matchedBudget},null,2)+'\n');
if(after.aiHits<=before.aiHits || after.historicalHits/after.testPassages>.01)
  throw Error('New model did not meet deployment criteria');
writeFileSync('scripts/model.json',JSON.stringify({...model,report},null,2)+'\n');
