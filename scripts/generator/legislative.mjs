import {getLlama,LlamaChatSession} from 'node-llama-cpp';
import {appendFileSync,createReadStream,existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {documentText,list} from '../data.mjs';
import history from '../history.json' with {type:'json'};

const family=process.argv[2];
const configs={
  llama3:['llama3','6c1a2b41161032677be168d354123594c0e6e67d2b9227c84f296ad037c728ff',20],
  qwen7:['big1','65b8fcd92af6b4fefa935c625d1ac27ea29dcb6ee14589c55a8f115ceaaa1423',12],
  llama8:['big0','7b064f5842bf9532c91456deda288a1b672397a54fa729aa665952863033557c',10]
};
const [name,sha,parallel]=configs[family];
const modelPath='lab/'+name+'.gguf', file='lab/v5-'+family+'.jsonl';
const hash=createHash('sha256');
for await(const chunk of createReadStream(modelPath))hash.update(chunk);
if(hash.digest('hex')!==sha)throw Error('Incorrect model');
const done=new Set(existsSync(file)?readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).id):[]);
const jobs=[];
if(family!=='llama8'){
  for(let year=2000;year<=2015;year++){
    const docs=(await list(year)).filter(d=>history[d.id]===year);
    const n=family==='llama3'?5:2;
    for(let i=0;i<n;i++)jobs.push(docs[Math.floor((i+.5)*docs.length/n)]);
  }
}
if(family!=='llama3'){
  const docs=Object.entries(JSON.parse(readFileSync('scripts/v5/test-bills.json')));
  const start=family==='llama8'?0:20;
  for(const [id,title] of docs.slice(start,start+ (family==='llama8'?20:16)))jobs.push({id,title});
}
const llama=await getLlama({gpu:'vulkan',build:'never'});
const model=await llama.loadModel({modelPath,gpuLayers:'max'});
const context=await model.createContext({sequences:parallel,contextSize:1024,batchSize:1024});
console.log(family,jobs.length,model.gpuLayers);
const tasks=['regeringens skäl för förslaget och en invändning från remissinstanserna','tillämpningen av en bestämmelse i ett enskilt fall och undantag från huvudregeln','övergången från äldre till nya föreskrifter och tidpunkten för ikraftträdandet','gällande rätt och regeringens bedömning av behovet av ändringar','konsekvenser för enskilda samt handläggande myndigheter','hur kostnader fördelas och vilka antaganden som ligger till grund för bedömningen'];
async function worker(){
  const sequence=context.getSequence();
  while(jobs.length){
    const {id,title}=jobs.shift();
    if(done.has(id))continue;
    const text=await documentText(id),seed=parseInt(id,36)%100000;
    const source=(text.split(/propositionens huvudsakliga innehåll/i)[1]||text.slice(350)).slice(0,540);
    const task=seed%tasks.length;
    const prompt='Du är rättssakkunnig på ett svenskt departement. Skriv ett avsnitt i en proposition om '+title+'. Redogör för '+tasks[task]+'. Använd idiomatisk svensk lagstiftningsprosa. Resonera konkret om rättsföljder och avgränsningar. Skriv fyra sammanhängande stycken, sammanlagt 300 ord. Inga rubriker, listor eller inledande kommentarer. Skriv med egna ord utifrån detta underlag: '+source;
    const session=new LlamaChatSession({contextSequence:sequence,autoDisposeSequence:false});
    const output=await session.prompt(prompt,{seed,maxTokens:510,temperature:seed%2?.5:.72,topP:.92});
    session.dispose({disposeSequence:false});
    appendFileSync(file,JSON.stringify({id,task,output})+'\n');
    console.log(id,output.split(/\s+/).length,new Date());
    await sequence.clearHistory();
  }
  sequence.dispose();
}
await Promise.all(Array.from({length:parallel},worker));
await llama.dispose();
