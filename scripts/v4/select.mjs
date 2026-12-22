import {list,documentText} from '../data.mjs';
import history from '../history.json' with {type:'json'};
import fresh from '../fresh.json' with {type:'json'};
import {writeFileSync} from 'node:fs';
const out={};
for(let y=2019;y<=2021;y++){
  const bills=(await list(y)).filter(d=>!history[d.id]&&!fresh.includes(d.id));
  for(let i=0;i<16;i++){
    const {id,title}=bills[Math.floor((i+.5)*bills.length/16)];
    await documentText(id);
    out[id]=title;
    console.log(id);
  }
}
writeFileSync('scripts/v4/holdout.json',JSON.stringify(out,null,2)+'\n');
