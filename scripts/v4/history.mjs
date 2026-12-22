import {createWriteStream,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {once} from 'node:events';
import {documentText,list} from '../data.mjs';
import {blocks} from '../model.mjs';
import history from '../history.json' with {type:'json'};
const file='scripts/v4/extra-history.json';
const frozen=existsSync(file);
const ids=frozen?JSON.parse(readFileSync(file)):{};
const out=createWriteStream('lab/extra-rows.jsonl');
for(let y=2000;y<=2015;y++){
  if(!frozen){
    const pool=(await list(y)).filter(d=>!history[d.id]);
    for(let i=0;i<16;i++)ids[pool[Math.floor(pool.length*(i+.5)/16)].id]=y;
  }
  for(const [id,year] of Object.entries(ids)){
    if(year!==y)continue;
    if(history[id])throw Error('Overlap');
    let text;
    try{text=await documentText(id)}
    catch(e){
      if(frozen)throw e;
      delete ids[id];
      console.warn(id,e.message);
      continue;
    }
    const {tokens,rows}=blocks(text);
    const n=Math.min(rows.length,40);
    for(let i=0;i<n;i++){
      const {x,start,size}=rows[Math.floor(rows.length*(i+.5)/n)];
      const line=[y<=2012?'train':'refit','historical',id,tokens.slice(start,start+size).join(' '),0,x];
      if(!out.write(JSON.stringify(line)+'\n'))await once(out,'drain');
    }
  }
  console.log(y,Object.keys(ids).length);
}
out.end();
await once(out,'finish');
if(!frozen)writeFileSync(file,JSON.stringify(ids,null,2)+'\n');
