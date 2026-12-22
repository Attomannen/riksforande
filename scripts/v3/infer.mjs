export function normalize(text) {
  return (text.toLowerCase().match(/[a-zåäöé]+|[.,!?]/g)||[]).join(' ');
}

// Binary TF-IDF and a linear SVM, exported from fit.py. Repeated terms count once.
function margin(model, text) {
  const values = new Set();
  const terms = model.terms;
  const add=term=>{ if(Object.hasOwn(terms,term))values.add(terms[term]); };
  if(model.mode==='char'){
    for(let n=3;n<=4;n++)for(let i=0;i+n<=text.length;i++)add(text.slice(i,i+n));
  }else{
    const words=text.split(' ');
    for(let i=0;i<words.length;i++){
      add(words[i]);
      if(i)add(words[i-1]+' '+words[i]);
    }
  }
  let sum=0,norm=0;
  for(const entry of values){
    sum+=entry[1];
    norm+=entry[0]**2;
  }
  return model.bias + (norm ? sum/Math.sqrt(norm) : 0);
}

export function classify(model,text,stats){
  const normalized=normalize(text);
  let score=0;
  for(const component of model.components){
    if(component.mode==='style'){
      let value=component.bias;
      for(let j=0;j<stats.length;j++)value+=component.weights[j]*(stats[j]-component.mean[j])/component.sd[j];
      score+=component.scale*value;
    }else if(component.scale)score+=component.scale*margin(component,normalized);
  }
  return score;
}
