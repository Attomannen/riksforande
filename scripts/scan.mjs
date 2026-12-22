import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {list,documentText} from './data.mjs';
import {analyze} from './v5/model.mjs';
import {ministers,reconcile} from './v5/ministers.mjs';
import evaluation from './v5/evaluation.json' with {type:'json'};

const file='assets/style-analysis.json';
const positive={hits:0,total:0};
for(const g of Object.values(evaluation.synthetic)){
  positive.hits+=g.positive.hits;
  positive.total+=g.positive.total;
}
const report={version:5,negative:evaluation.negative,positive};
const version=createHash('sha256');
for(const f of ['v5/classifier.json','v5/model.mjs','v5/evaluation.json','v5/ministers.mjs','v3/infer.mjs','model.mjs','data.mjs']) version.update(readFileSync('scripts/'+f,'utf8').replace(/\r\n/g,'\n'));
const key=version.digest('hex').slice(0,12);
const old=existsSync(file)?JSON.parse(readFileSync(file)):{};
const bills=old.version===key?old.bills:{};
const save=()=>writeFileSync(file,JSON.stringify({version:key,report,bills})+'\n');
const now=new Date();
const limit=Number(process.env.LIMIT||80);
const first=Number(process.env.SINCE||2000);
let count=0;
for(let year=now.getFullYear();year>=first && count<limit;year--){
  for(const {id,...meta} of (await list(year)).sort((a,b)=>b.submitted.localeCompare(a.submitted))){
    if(bills[id]){
      if(!bills[id].signers && year>=2023){
        try{bills[id].signers=reconcile(await documentText(id),await ministers(id))}catch(e){console.warn(id,e.message)}
      }
      continue;
    }
    let text;
    try{text=await documentText(id)}
    catch(e){console.warn(id,e.message);continue}
    const result=analyze(text,evaluation.thresholds);
    if(!result.parts){console.warn(id,'No prose');continue}
    let signers;
    if(year>=2023){
      try{signers=reconcile(text,await ministers(id))}catch(e){console.warn(id,e.message)}
    }
    bills[id]={...meta,...result,signers,date:now.toISOString().slice(0,10)};
    if(++count%20===0)save();
    if(count>=limit)break;
  }
  console.log(year,Object.keys(bills).length);
}
save();
