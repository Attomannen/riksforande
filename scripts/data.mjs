import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const cache = process.env.RF_CACHE || '../rf-cache';
mkdirSync(cache,{recursive:true});
async function fetchFile(key,path) {
  const file = cache+'/'+key;
  if (existsSync(file)) return readFileSync(file,'utf8');
  for(let n=0;n<3;n++) {
    await wait(220 + n*3000);
    try {
      const r=await fetch('https://data.riksdagen.se/'+path,{signal:AbortSignal.timeout(45000)});
      if(!r.ok) throw Error(key+' '+r.status);
      const data=await r.text();
      if(!data.trim()) throw Error(key+' empty');
      writeFileSync(file,data);
      return data;
    } catch(e) { if(n===2) throw e; }
  }
}
export async function list(year) {
  const bills=new Map();
  let pages=1;
  for(let p=1;p<=pages;p++){
    const q=new URLSearchParams({doktyp:'prop',from:year+'-01-01',tom:year+'-12-31',sz:200,p,utformat:'json',sort:'datum',sortorder:'desc'});
    const l=JSON.parse(await fetchFile(year+'-'+p+'.json','dokumentlista/?'+q)).dokumentlista;
    pages=Number(l['@sidor']||1);
    for(const d of [l.dokument||[]].flat()){
      const id=d.dok_id.toUpperCase();
      if(d.subtyp==='prop' && /^\d+$/.test(d.beteckning) && /^[A-Z0-9]+$/.test(id) && id.endsWith('03'+d.beteckning))
        bills.set(id,{id,title:d.titel,submitted:d.datum,rm:d.rm,nr:d.beteckning});
    }
  }
  return [...bills.values()].sort((a,b)=>a.id.localeCompare(b.id,'en'));
}
export async function documentText(id) {
  if(!/^[A-Z0-9]+$/.test(id)) throw Error('Invalid ID');
  const html=await fetchFile(id+'.html','dokument/'+id+'.html');
  const text=html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]+>|&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&')
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
    .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
    .replace(/(\p{Ll})- (\p{Ll})/gu,'$1$2').replace(/\s+/g,' ').trim();
  if(!/proposition/i.test(text.slice(0,2000)) || text.length<2500) throw Error(id+' missing text');
  return text;
}
export async function historical(year) {
  const bills=await list(year);
  return bills.filter((_,i)=>Math.floor((i+1)*16/bills.length)>Math.floor(i*16/bills.length));
}
if(import.meta.main) {
  for(let year=2021;year>=2000;year--){
    let count=0;
    for(const {id} of await historical(year)){
      try{await documentText(id);count++}catch(e){console.warn(e.message)}
    }
    console.log(year,count);
  }
}
