import {getLlama,LlamaChatSession} from 'node-llama-cpp';
import {appendFileSync,createReadStream,existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {documentText,list} from '../data.mjs';
import history from '../history.json' with {type:'json'};


const families=[
  [
    "gemma",
    "ggml-org/gemma-3-1b-it-GGUF",
    "gemma-3-1b-it-Q4_K_M.gguf",
    "8ccc5cd1f1b3602548715ae25a66ed73fd5dc68a210412eea643eb20eb75a135"
  ],
  [
    "liquid",
    "LiquidAI/LFM2.5-1.2B-Instruct-GGUF",
    "LFM2.5-1.2B-Instruct-Q4_K_M.gguf",
    "b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5"
  ],
  [
    "llama",
    "bartowski/Llama-3.2-1B-Instruct-GGUF",
    "Llama-3.2-1B-Instruct-Q4_K_M.gguf",
    "6f85a640a97cf2bf5b8e764087b1e83da0fdb51d7c9fab7d0fece9385611df83"
  ]
];
const family=process.argv[2];
const spec=families.find(x=>x[0]===family);
if(!spec)throw Error('Choose gemma, liquid or llama');
const modelPath='lab/'+family+'.gguf', file='lab/'+family+'.jsonl';
const hash=createHash('sha256');
for await(const chunk of createReadStream(modelPath))hash.update(chunk);
if(hash.digest('hex')!==spec[3])throw Error('Expected '+spec[1]+'/'+spec[2]);
const done=new Set(existsSync(file)?readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).id):[]);
const jobs=[];
for(let year=2000;year<=2021;year++){
  if(year>=2016 && year<=2018)continue;
  const source=(await list(year)).filter(d=>history[d.id]===year);
  if(year<2019&&family==='llama')continue;
  const count=year>=2019?16:8;
  for(let i=0;i<Math.min(count,source.length);i++){
    const d=source[Math.floor((i+.5)*source.length/count)];
    if(!done.has(d.id))jobs.push({...d,i});
  }
}
if(!jobs.length)process.exit(0);
const llama=await getLlama({gpu:'vulkan',build:'never'});
const model=await llama.loadModel({modelPath,gpuLayers:'max'});
const parallel=24;
const context=await model.createContext({sequences:parallel,contextSize:1024,batchSize:1024});
console.log(family,jobs.length,model.gpuLayers);
const instructions=[
 'Redogör i löpande text för regeringens skäl för förslaget.',
 'Beskriv vilka följder förslaget kan få för enskilda och myndigheter.',
 'Formulera en paragraf i ett remissyttrande om lagförslaget.',
 'Sammanfatta regeringens förslag i en saklig propositionstext.',
 'Beskriv behovet av övergångsbestämmelser och avvägningarna bakom dem.',
 'Ge en kort bakgrund till ärendet och förklara hur förslaget ska genomföras.'
];
let finished=0;
async function worker(){
  const sequence=context.getSequence();
  while(jobs.length){
    const {id,title,i}=jobs.shift();
    const text=await documentText(id);
    const seed=parseInt(id,36)%100000;
    const source=(text.split(/propositionens huvudsakliga innehåll/i)[1]||text.slice(350)).slice(0,480);
    const task=(seed+i)%instructions.length;
    const prompt='Skriv på svenska i formell svensk myndighetsstil. Ämne: '+title+'. '+instructions[task]+
      ' Använd egna ord. Skriv endast brödtext, cirka 150 ord, utan rubriker, listor eller kommentarer.'+
      (i%2?' Utgå från följande bakgrund: '+source:'');
    const session=new LlamaChatSession({contextSequence:sequence,autoDisposeSequence:false});
    const output=await session.prompt(prompt,{seed,maxTokens:250,temperature:i%3===0 ? .55 : .82,topP:.92});
    session.dispose({disposeSequence:false});
    appendFileSync(file,JSON.stringify({id,task,output})+'\n');
    if(++finished%12===0)console.log(finished,new Date(),output.slice(0,80));
    await sequence.clearHistory();
  }
  sequence.dispose();
}
await Promise.all(Array.from({length:parallel},worker));
await llama.dispose();
