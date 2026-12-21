import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {features} from './model.mjs';
import {documentText} from './data.mjs';
import history from './history.json' with {type:'json'};

function vectors(text){
  const words=text.trim().split(/\s+/);
  const out=[];
  for(let i=0;i+60<=words.length;i+=60){
    const row=features(words.slice(i,i+60));
    if(row)out.push(row);
  }
  return out;
}
// Keep only feature counts and source references for third-party material.
const sources=JSON.parse(readFileSync('lab/sources.json')).map(({text,...info})=>({...info,rows:vectors(text)}));
const url='https://data.riksdagen.se/dokument/HDB312.html';
const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
if(!response.ok)throw Error('Missing SOU 2025:12');
const html=await response.text();
const summaries=html.split('ChatGPT sammanfattar:').slice(1);
if(summaries.length!==12)throw Error('SOU labels changed');
for(const [i,section] of summaries.entries()){
  const paragraphs=[...section.matchAll(/<P class="p\d+ (ft\d+)">(.*?)<\/P>/g)].slice(0,3);
  if(paragraphs[0][1]!=='ft70'||paragraphs[1][1]!=='ft70'||paragraphs[2][1]==='ft70')
    throw Error('SOU markup changed');
  const text=paragraphs.slice(0,2).map(p=>p[2].replace(/<[^>]+>/g,'')).join(' ');
  sources.push({group:'SOU 2025:12',split:'test',url,section:i+1,
    sha256:createHash('sha256').update(html).digest('hex'),
    rows:vectors(text.trim().split(/\s+/).slice(0,60).join(' '))});
}
writeFileSync('scripts/public-features.jsonl',sources.map(s=>JSON.stringify(s)).join('\n')+'\n');
for(const g of new Set(sources.map(s=>s.group))){
  const a=sources.filter(x=>x.group===g);
  console.log(g,a.length,a.flatMap(s=>s.rows).length);
}

const lines=readFileSync('lab/generated.jsonl','utf8').trim().split(/\r?\n/).map(s=>JSON.parse(s));
const known=new Set(),records=[],rejections=[];
for(const {id,output} of lines.sort((a,b)=>a.id.localeCompare(b.id,'en'))){
  if(!history[id]||known.has(id))throw Error('Invalid topic '+id);
  known.add(id);
  const source=(await documentText(id)).toLowerCase();
  const tokens=output.replace(/[*#]/g,'').trim().split(/\s+/);
  const clean=[];
  for(let i=0;i+60<=tokens.length;i+=60){
    const chunk=tokens.slice(i,i+60);
    const text=chunk.join(' ').toLowerCase();
    if(!features(chunk)||/[\p{Script=Han}\p{Script=Cyrillic}]/u.test(text))continue;
    if(new Set(text.split(' ')).size<29 || (text.match(/\b(och|som|är|för|det|den|av|till|att|en|ett|har|ska|med|på)\b/g)||[]).length<5)continue;
    let copied=false;
    for(let k=0;k<=40;k++){
      if(source.includes(chunk.slice(k,k+20).join(' ').toLowerCase())){copied=true;break}
    }
    if(!copied)clean.push(chunk.join(' '));
  }
  if(clean.length)records.push({id,synthetic:true,passages:clean});
  else rejections.push(id);
}
console.log('Generated',lines.length,'usable topics',records.length,'passages',records.flatMap(r=>r.passages).length,'excluded',rejections.length);
writeFileSync('scripts/generated.jsonl',records.map(r=>JSON.stringify(r)).join('\n')+'\n');
