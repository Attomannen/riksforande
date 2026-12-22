import {documentText,list} from '../data.mjs';
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
import {blocks} from '../model.mjs';
import history from '../history.json' with {type:'json'};
import fresh from '../fresh.json' with {type:'json'};
import previous from '../v4/holdout.json' with {type:'json'};
const file='scripts/v5/test-bills.json';
const frozen=existsSync(file), out=frozen?JSON.parse(readFileSync(file)):{};
if(!frozen){
  for(let i=0;i<24;i++)for(let y=2017;y<=2021;y++){
    const pool=(await list(y)).filter(d=>!history[d.id]&&!fresh.includes(d.id)&&!previous[d.id]);
    const d=pool[Math.floor(pool.length*(i+.5)/24)];
    out[d.id]=d.title;
  }
}
for(const id of Object.keys(out)){
  try{
    const rows=blocks(await documentText(id)).rows.length;
    if(rows<3)throw Error('short');
    console.log(id,rows);
  }catch(e){if(frozen)throw e;delete out[id];console.warn(id,e.message)}
}
if(!frozen)writeFileSync(file,JSON.stringify(out,null,2)+'\n');
