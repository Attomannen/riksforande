import {createWriteStream,existsSync,readFileSync} from 'node:fs';
import {once} from 'node:events';
import {documentText} from '../data.mjs';
import {blocks,features,score} from '../model.mjs';
import baseline from './baseline.json' with {type:'json'};
import history from '../history.json' with {type:'json'};

const subset=process.argv[2]||'history';
if(!['ai','history','fresh'].includes(subset))throw Error('Unknown subset');
const out=createWriteStream('lab/'+subset+'-rows.jsonl');
const partition=y=>y<=2012?'train':y<=2015?'dev':y<=2018?'cal':y<=2021?'test':'fresh';
function emit(split,group,id,chunk,x){
  return out.write(JSON.stringify([split,group,id,chunk.join(' '),score(baseline,x),x])+'\n');
}
function positive(split,group,id,t,one=false){
  const words=t.trim().split(/\s+/);
  for(let i=0;i+60<=words.length;i+=60){
    const chunk=words.slice(i,i+60),x=features(chunk);
    if(x)emit(split,group,id,chunk,x);
    if(one)break;
  }
}
const read=name=>readFileSync(name,'utf8').trim().split(/\r?\n/);
if(subset==='history'||subset==='fresh'){
  const selection=subset==='fresh'?JSON.parse(readFileSync('scripts/fresh.json')).map(id=>[id,2022]):Object.entries(history);
  for(const [id,y] of selection){
    const {tokens,rows}=blocks(await documentText(id));
    const selected=y<=2012&&rows.length>40?Array.from({length:40},(_,i)=>rows[Math.floor(rows.length*(i+.5)/40)]):rows;
    for(const {start,size,x} of selected){
      if(!emit(partition(y),'historical',id,tokens.slice(start,start+size),x))await once(out,'drain');
    }
  }
}else if(subset==='ai'){
  for(const line of read('scripts/generated.jsonl')){
    const {id,passages}=JSON.parse(line);
    if(partition(history[id])==='cal')continue;
    for(const t of passages)positive(partition(history[id]),'qwen',id,t);
  }
  for(const name of ['train','extra','test'])read('scripts/ai-'+name+'.txt').forEach((t,i)=>
    positive(name==='test'?'test':name==='extra'&&i>=8?'dev':'train','original',name+i,t,true));
  for(const {text,split,group,url} of JSON.parse(readFileSync('lab/sources.json')))positive(split,group,url,text);
  const path=(process.env.RF_CACHE||'../rf-cache')+'/HDB312.html';
  const html=existsSync(path)?readFileSync(path,'utf8'):await fetch('https://data.riksdagen.se/dokument/HDB312.html').then(r=>{
    if(!r.ok)throw Error('SOU '+r.status);
    return r.text();
  });
  if(html.split('ChatGPT sammanfattar:').length!==13)throw Error('Unexpected SOU summary count');
  for(const [i,s] of html.split('ChatGPT sammanfattar:').slice(1).entries()){
    const ps=[...s.matchAll(/<P class="p\d+ (ft\d+)">(.*?)<\/P>/g)].slice(0,2);
    if(ps.length!==2||ps.some(p=>p[1]!=='ft70'))throw Error('SOU layout changed');
    positive('test','SOU 2025:12','HDB312-'+i,ps.map(p=>p[2].replace(/<[^>]+>/g,'')).join(' '),true);
  }
  for(const line of read('scripts/v3/additional.jsonl')){
    const {id,family,passages}=JSON.parse(line);
    for(const t of passages)positive(partition(history[id]),family,id,t);
  }
}else throw Error('Unknown subset');
out.end();
await once(out,'finish');
