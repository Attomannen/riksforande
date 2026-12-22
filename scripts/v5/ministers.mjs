import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const dir=process.env.RF_CACHE||'../rf-cache';
mkdirSync(dir,{recursive:true});
export async function ministers(id){
  if(!/^[A-Z0-9]+$/.test(id))throw Error('Invalid ID');
  const path=dir+'/signers-'+id+'.json';
  if(existsSync(path))return JSON.parse(readFileSync(path));
  for(let i=0;i<3;i++){
    await wait(240+i*2500);
    try{
      const r=await fetch('https://data.riksdagen.se/dokumentstatus/'+id+'.json',{signal:AbortSignal.timeout(id.endsWith('031')?120000:30000)});
      if(!r.ok)throw Error(String(r.status));
      const data=(await r.json()).dokumentstatus;
      if(data.dokument.dok_id.toUpperCase()!==id)throw Error('Wrong source');
      const signers=[data.dokintressent?.intressent||[]].flat().filter(p=>/^statsråd/i.test(p.roll))
        .map(p=>({name:p.namn,role:p.roll,party:p.partibet,iid:p.intressent_id}));
      writeFileSync(path,JSON.stringify(signers));
      return signers;
    }catch(e){if(i===2)throw e}
  }
}
if(import.meta.main){
  let n=0;
  for(const id of Object.keys(JSON.parse(readFileSync('assets/style-analysis.json')).bills)){
    try{const a=await ministers(id);if(++n%25===0||!a.length)console.log(n,id,a.length)}
    catch(e){console.warn(id,e.message)}
  }
}
export function reconcile(text, people) {
  const title=text.slice(0,1400);
  const names=title.match(/den \d{1,2} [a-zåäö]+ \d{4} ([^()]{4,110}) \([^()]{3,65}\)/i)?.[1];
  const first=people.filter(p=>p.role==='Statsråd1');
  const second=people.filter(p=>p.role==='Statsråd2');
  if(!names||second.length!==1||!second[0].name||!names.endsWith(' '+second[0].name)){
    return people.map(p=>({...p,unverified:true}));
  }
  const chair=names.slice(0,-second[0].name.length).trim();
  if(first.length===1 && first[0].name===chair)return people;
  return [{role:'Statsråd1',name:chair,registered:first.map(p=>p.name).join(', ')},second[0]];
}
