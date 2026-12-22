import {readFileSync,writeFileSync} from 'node:fs';
import {features} from '../model.mjs';
import {documentText} from '../data.mjs';
import history from '../history.json' with {type:'json'};
const known=new Set(),out=[];
const vocab=new Set();
for(const line of readFileSync('lab/history-rows.jsonl','utf8').split('\n')){
  if(!line.startsWith('["train"'))continue;
  for(const w of JSON.parse(line)[3].toLowerCase().match(/[a-zåäö]+/g)||[])vocab.add(w);
}
for(const family of ['gemma','liquid','llama']){
 const inputs=readFileSync('lab/'+family+'.jsonl','utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x)).sort((a,b)=>a.id.localeCompare(b.id,'en'));
 const reasons={};
 for(const {id,output} of inputs){
  if(!history[id]||family==='llama'&&history[id]<2019)throw Error('Partition mismatch');
  const source=(await documentText(id)).toLowerCase();
  const tokens=output.replace(/^\s*\*\*[^\n]*?\*\*\s*\n/,'').replace(/[*#]/g,'').trim().split(/\s+/);
  const passages=[];
  function reject(reason){reasons[reason]=(reasons[reason]||0)+1}
  if(tokens.length<60)reject('short');
  for(let i=0;i+60<=tokens.length;i+=60){
   const chunk=tokens.slice(i,i+60),text=chunk.join(' ').toLowerCase();
   const words=text.match(/[a-zåäö]+/g)||[];
   if(!features(chunk)||new Set(words).size<29){reject('structure');continue}
   if(words.filter(w=>vocab.has(w)).length<.72*words.length ||
       (text.match(/(?:^| )(?:och|som|är|för|det|den|av|till|att|en|ett|har|ska|med|på) /g)||[]).length<5 ||
       /[\p{Script=Han}\p{Script=Cyrillic}]/u.test(text)){reject('language');continue}
   let copy=false;
   for(let j=0;j<=40;j++)if(source.includes(chunk.slice(j,j+20).join(' ').toLowerCase())){copy=true;break}
   if(copy||known.has(text)){reject('copy');continue}
   known.add(text);
   passages.push(chunk.join(' '));
  }
  if(passages.length)out.push({family,id,synthetic:true,passages});
 }
 console.log(family,inputs.length,out.filter(x=>x.family===family).length,out.filter(x=>x.family===family).flatMap(x=>x.passages).length,reasons);
}
writeFileSync('scripts/v3/additional.jsonl',out.map(x=>JSON.stringify(x)).join('\n')+'\n');
