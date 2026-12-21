import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {list,documentText} from './data.mjs';
import {analyze} from './model.mjs';

const file='assets/style-analysis.json';
const model=JSON.parse(readFileSync('scripts/model.json'));
const version=createHash('sha256');
for(const f of ['model.json','model.mjs','data.mjs']) version.update(readFileSync('scripts/'+f,'utf8').replace(/\r\n/g,'\n'));
const key=version.digest('hex').slice(0,12);
const old=existsSync(file)?JSON.parse(readFileSync(file)):{};
const bills=old.version===key?old.bills:{};
const save=()=>writeFileSync(file,JSON.stringify({version:key,report:model.report,bills})+'\n');
const now=new Date();
const limit=Number(process.env.LIMIT||80);
const first=Number(process.env.SINCE||2000);
let count=0;
for(let year=now.getFullYear();year>=first && count<limit;year--){
  for(const {id,...meta} of (await list(year)).sort((a,b)=>b.submitted.localeCompare(a.submitted))){
    if(bills[id])continue;
    let text;
    try{text=await documentText(id)}
    catch(e){console.warn(id,e.message);continue}
    const result=analyze(text,model);
    if(!result.parts){console.warn(id,'No prose');continue}
    bills[id]={...meta,...result,date:now.toISOString().slice(0,10)};
    if(++count%20===0)save();
    if(count>=limit)break;
  }
  console.log(year,Object.keys(bills).length);
}
save();
