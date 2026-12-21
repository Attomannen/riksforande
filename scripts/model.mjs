// Fixed before fitting. No document IDs, years or municipality names as inputs.
const vocabulary = ('att som och i av för med eller en ett de den det är har ska skall bör får kan vid till om på när inte från enligt '+
  'även därför genom detta dessa sådan sådana sig sin ett annat andra mer mellan ut finns också gäller denna bara under '+
  'utan medan då där hur blir vara man men än vissa både samt eftersom innebär föreslår föreslås förslaget bedömer '+
  'samtidigt viktigt viktig bättre säkerställa tydlig stärka bidra skapa öka förbättra syftar utveckling effektiv '+
  'också bland behöver olika dock vidare så gäller inom del särskilt nya blir exempelvis upp över få redan endast nu gör '+
  'vilket således skulle ska andra exempel skäl möjlighet lag bestämmelser regeringen').split(' ');
const terms = new Map([...new Set(vocabulary)].map((s,i)=>[s,i]));
const stems = [/ande$/, /ade$/, /en$/, /ar$/, /na$/, /het(er)?$/, /t$/, /lig[at]?$/, /ning(ar)?$/, /igt$/];
function extended(tokens,words){
  const n=words.length;
  const counts=Array(terms.size).fill(0);
  const lengths=[],pairs=new Set();
  let total=0,squares=0,run=0;
  for(let i=0;i<n;i++){
    const w=words[i],k=terms.get(w);
    if(k!==undefined)counts[k]++;
    if(i)pairs.add(words[i-1]+' '+w);
    total+=w.length;
    squares+=w.length*w.length;
  }
  for(const token of tokens){
    run++;
    if(/[.!?]$/.test(token)){lengths.push(run);run=0}
  }
  if(run)lengths.push(run);
  return [
    total/n,Math.sqrt(Math.max(0,squares/n-(total/n)**2)),
    Math.max(...lengths)/tokens.length,Math.min(...lengths)/tokens.length,
    pairs.size/(n-1),
    ...stems.map(re=>words.filter(w=>re.test(w)).length/n),
    ...counts.map(k=>Math.min(k,4)/n)
  ];
}
// Same preprocessing for reference, generated and production text.
const groups = [
  'att som om när eftersom medan innan sedan',
  'och eller men samt utan dock också även',
  'ska skall bör kan får måste behöver skulle',
  'i på till för av med från vid genom enligt inom under',
  'den det de en ett denna detta dessa',
  'är var har hade vara ha blir bli finns',
  'därför därmed samtidigt således emellertid dessutom särskilt exempelvis',
  'inte endast redan alltid också ofta mer mellan hur',
  'sig sin sitt sina deras dess han hon du vi man'
].map(s=>new Set(s.split(' ')));
export function features(tokens){
  const words=tokens.map(t=>t.toLowerCase().replace(/[^a-zåäöé]/g,'')).filter(Boolean);
  const n=words.length;
  // Do not score tables of numbers, headings or long lists without sentence breaks.
  if(n<45 || n<tokens.length*0.85 || !tokens.some(t=>/[.!?]$/.test(t)))return null;
  const rate=fn=>words.filter(fn).length/n;
  return [
    ...groups.map(g=>rate(w=>g.has(w))),
    rate(w=>w.length>6), rate(w=>w.length>12), rate(w=>w.length<=3),
    rate(w=>/s$/.test(w)),rate(w=>/(ning|het|ande|else)(en|ar|er)?$/.test(w)),
    new Set(words).size/n,
    tokens.filter(w=>w.endsWith(',')).length/n,
    tokens.filter(w=>/[.!?]$/.test(w)).length/n, ...extended(tokens,words)
  ];
}
export function blocks(text){
  const tokens=text.trim().split(/\s+/);
  const rows=[];
  for(let i=0;i<tokens.length;i+=60){
    const chunk=tokens.slice(i,i+60);
    const x=features(chunk);
    if(x)rows.push({x,start:i,size:chunk.length});
  }
  return {words:tokens.length,rows,tokens};
}
export function score(model,x){
  let s=0;
  for(let j=0;j<model.weights.length;j++)s+=model.weights[j]*(x[j]-model.mean[j])/model.sd[j];
  return s;
}
export function analyze(text,m){
  const {words,rows,tokens}=blocks(text);
  const examples=[];
  let covered=0,hits=0;
  for(const {size,x,start} of rows){
    covered+=size;
    if(score(m,x)>m.threshold){
      hits++;
      if(examples.length<2)examples.push({start,text:tokens.slice(start,start+size).join(' ')});
    }
  }
  return {words,covered,parts:rows.length,hits,examples};
}
