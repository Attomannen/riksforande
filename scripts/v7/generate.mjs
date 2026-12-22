import {getLlama,LlamaChatSession} from '../../lab/node_modules/node-llama-cpp/dist/index.js';
import {appendFileSync,createReadStream,existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const family=process.argv[2];
const configs={
  llama3:['llama3','6c1a2b41161032677be168d354123594c0e6e67d2b9227c84f296ad037c728ff',20],
  qwen7:['big1','65b8fcd92af6b4fefa935c625d1ac27ea29dcb6ee14589c55a8f115ceaaa1423',12],
  llama8:['big0','7b064f5842bf9532c91456deda288a1b672397a54fa729aa665952863033557c',10]
};
const [name,sha,parallel]=configs[family];
const modelPath='lab/'+name+'.gguf', file='lab/v7-'+family+'.jsonl';
const hash=createHash('sha256');
for await(const chunk of createReadStream(modelPath))hash.update(chunk);
if(hash.digest('hex')!==sha)throw Error('Incorrect model');
const done=new Set(existsSync(file)?readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).id):[]);
const jobs=readFileSync('lab/motions.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s)).filter(d=>d.date.startsWith('2018')&&d.texts.length>=2&&d.kind==='Enskild motion').sort((a,b)=>a.id.localeCompare(b.id)).slice(0,60);
const llama=await getLlama({gpu:'vulkan',build:'never'});
const model=await llama.loadModel({modelPath,gpuLayers:'max'});
const context=await model.createContext({sequences:parallel,contextSize:1024,batchSize:1024});
console.log(family,jobs.length,model.gpuLayers);
const tasks=['Beskriv ett konkret problem för en invånare och föreslå en lösning','Resonera om kostnader och kommunens ansvar','Argumentera utifrån gällande regler och bemöt en invändning','Skriv kort och sakligt i jagform med ett lokalt exempel'];
async function worker(){
  const sequence=context.getSequence();
  while(jobs.length){
    const {id,title}=jobs.shift();
    if(done.has(id))continue;
    const seed=parseInt(id,36)%100000,task=seed%tasks.length;
    const prompt='Skriv endast motiveringen till en svensk enskild riksdagsmotion med titeln '+title+'. '+tasks[task]+'. Skriv två stycken med cirka 65 ord vardera i idiomatisk svenska utan rubrik, punktlista eller namn.';
    const session=new LlamaChatSession({contextSequence:sequence,autoDisposeSequence:false});
    const output=await session.prompt(prompt,{seed,maxTokens:310,temperature:seed%2?.5:.72,topP:.92});
    session.dispose({disposeSequence:false});
    appendFileSync(file,JSON.stringify({id,task,output})+'\n');
    console.log(id,output.split(/\s+/).length,new Date());
    await sequence.clearHistory();
  }
  sequence.dispose();
}
await Promise.all(Array.from({length:parallel},worker));
await llama.dispose();

