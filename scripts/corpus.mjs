import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {documentText} from './data.mjs';
import {blocks} from './model.mjs';
import history from './history.json' with {type:'json'};

export async function corpus(){
  const root=process.env.RF_CACHE||'../rf-cache';
  const schema=createHash('sha256').update(readFileSync('scripts/model.mjs')).digest('hex').slice(0,10);
  mkdirSync(root+'/features',{recursive:true});
  const docs=[];
  for(const [id,year] of Object.entries(history)){
    const text=await documentText(id);
    const key=createHash('sha256').update(text).digest('hex').slice(0,12);
    const path=root+'/features/'+schema+'-'+key+'.gz';
    let rows;
    if(existsSync(path))rows=JSON.parse(gunzipSync(readFileSync(path)));
    else{
      rows=blocks(text).rows.map(r=>r.x);
      writeFileSync(path,gzipSync(JSON.stringify(rows),{level:1}));
    }
    if(!rows.length)throw Error('Missing data for '+id);
    docs.push({id,year,rows});
  }
  return docs;
}
if(import.meta.main)console.log('Reference documents:',(await corpus()).length);
