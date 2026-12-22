import {readFileSync,createWriteStream} from 'node:fs';
import {once} from 'node:events';
import {documentText} from '../data.mjs';
import {blocks,features} from '../model.mjs';
import history from '../history.json' with {type:'json'};
import fresh from '../fresh.json' with {type:'json'};
import holdout from './holdout.json' with {type:'json'};
import {classify} from '../v3/infer.mjs';
import baseline from '../v3/classifier.json' with {type:'json'};

const part=process.argv[2];
if(!['blind','expansion'].includes(part))throw Error('Choose blind or expansion');
const out=createWriteStream('lab/'+part+'-rows.jsonl');
async function emit(split,group,id,text,x){
  const line=JSON.stringify([split,group,id,text,classify(baseline,text,x),x]);
  if(!out.write(line+'\n'))await once(out,'drain');
}
if(part==='blind'){
  for(const id of Object.keys(holdout)){
    if(history[id]||fresh.includes(id))throw Error('Overlap');
    const {tokens,rows}=blocks(await documentText(id));
    for(const {start,size,x} of rows)await emit('blind','historical',id,tokens.slice(start,start+size).join(' '),x);
    console.log(id,rows.length);
  }
}else{
  for(const line of readFileSync(process.argv.includes('--dev')?'lab/expanded-dev.jsonl':'scripts/v4/expanded.jsonl','utf8').trim().split(/\r?\n/)){
    const {id,family,passages}=JSON.parse(line);
    if(family==='llama3'?!holdout[id]:!(history[id]<=2015))throw Error('Invalid source');
    const split=holdout[id]?'blind':history[id]<=2012?'train':'dev';
    for(const text of passages)await emit(split,family,id,text,features(text.split(' ')));
  }
}
out.end();
await once(out,'finish');
