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
    tokens.filter(w=>/[.!?]$/.test(w)).length/n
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
  return x.reduce((s,v,j)=>s+model.weights[j]*(v-model.mean[j])/model.sd[j],0);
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
