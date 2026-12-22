import {readFileSync,writeFileSync} from 'node:fs';
import {features} from '../model.mjs';
import {documentText} from '../data.mjs';
import history from '../history.json' with {type:'json'};
import blind from './test-bills.json' with {type:'json'};

const file='scripts/v5/drafts.jsonl';
const lines=f=>readFileSync(f,'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
if(process.argv.includes('--generate')){
  const docs=[];
  for(const [family,count] of [['llama3',80],['qwen7',48],['llama8',20]]){
    const inputs=lines('lab/v5-'+family+'.jsonl').sort((a,b)=>a.id.localeCompare(b.id,'en'));
    if(inputs.length!==count||new Set(inputs.map(d=>d.id)).size!==count)throw Error('Incomplete '+family);
    for(const {id,task,output} of inputs){
      const text=output.replace(/^[*#]+[^\n]*\n/,'').replace(/[*#]/g,'').trim().replace(/\s+/g,' ');
      docs.push({family,id,task,synthetic:true,text});
    }
  }
  writeFileSync(file,docs.map(x=>JSON.stringify(x)).join('\n')+'\n');
}
const rows=[],seen=new Set();
for(const {family,id,text} of lines(file)){
  if(blind[id])continue;
  if(!(history[id]<=2015)||family==='llama8')throw Error('Split mismatch');
  const source=(await documentText(id)).toLowerCase();
  const tokens=text.split(' ');
  for(let i=0;i+60<=tokens.length;i+=60){
    const chunk=tokens.slice(i,i+60),x=features(chunk),part=chunk.join(' ').toLowerCase();
    if(!x||new Set(part.split(' ')).size<29||seen.has(part))continue;
    if(!/\b(och|som|till|det|att|en|med)\b/.test(part))continue;
    let copied=false;
    for(let j=0;j<=40;j++)if(source.includes(chunk.slice(j,j+20).join(' ').toLowerCase()))copied=true;
    if(copied)continue;
    seen.add(part);
    rows.push(['train',family,id,part,0,x]);
  }
}
writeFileSync('lab/v5-rows.jsonl',rows.map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log(rows.length);
