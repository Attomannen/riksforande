import {getLlama,LlamaChatSession} from 'node-llama-cpp';
import {appendFileSync,createReadStream,existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {documentText,list} from '../data.mjs';
import history from '../history.json' with {type:'json'};


import holdout from '../v4/holdout.json' with {type:'json'};
const families=[
  [
    "gemma",
    "ggml-org/gemma-3-1b-it-GGUF",
    "gemma-3-1b-it-Q4_K_M.gguf",
    "8ccc5cd1f1b3602548715ae25a66ed73fd5dc68a210412eea643eb20eb75a135"
  ],
  [
    "llama3",
    "bartowski/Llama-3.2-3B-Instruct-GGUF",
    "Llama-3.2-3B-Instruct-Q4_K_M.gguf",
    "6c1a2b41161032677be168d354123594c0e6e67d2b9227c84f296ad037c728ff"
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
if(!spec)throw Error('Choose gemma, llama3 or llama');
const modelPath='lab/'+family+'.gguf', file='lab/v4-'+family+'.jsonl';
const hash=createHash('sha256');
for await(const chunk of createReadStream(modelPath))hash.update(chunk);
if(hash.digest('hex')!==spec[3])throw Error('Expected '+spec[1]+'/'+spec[2]);
const done=new Set(existsSync(file)?readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).key):[]);
const jobs=[];
if(family==='llama3'){
  for(const [id,title] of Object.entries(holdout)){
    if(history[id])throw Error('Overlap');
    if(!done.has(id))jobs.push({id,title,key:id,round:4});
  }
}else for(let round=0;round<(family==='llama'?3:1);round++){
  for(let year=2000;year<=2015;year++){
    for(const d of await list(year)){
      const key=d.id+'-'+round;
      if(history[d.id]===year&&!done.has(key))jobs.push({...d,key,round});
    }
  }
}
if(!jobs.length)process.exit(0);
const llama=await getLlama({gpu:'vulkan',build:'never'});
const model=await llama.loadModel({modelPath,gpuLayers:'max'});
const parallel=family==='llama3'?24:48;
const context=await model.createContext({sequences:parallel,contextSize:768,batchSize:2048});
console.log(family,jobs.length,model.gpuLayers);
const instructions=[
 'Redogör i löpande text för regeringens skäl för förslaget.',
 'Beskriv vilka följder förslaget kan få för enskilda och myndigheter.',
 'Formulera en paragraf i ett remissyttrande om lagförslaget.',
 'Sammanfatta regeringens förslag i en saklig propositionstext.',
 'Beskriv behovet av övergångsbestämmelser och avvägningarna bakom dem.',
 'Ge en kort bakgrund till ärendet och förklara hur förslaget ska genomföras.',
 'Motivera varför regeringen avvisar ett alternativ till förslaget.',
 'Förklara vad en ny bestämmelse innebär i en författningskommentar.',
 'Beskriv nuläget och de rättsliga problem som behöver lösas.',
 'Utveckla en invändning från en remissinstans och bemöt den.',
 'Redovisa kostnader, finansiering och osäkerheter i beräkningen.',
 'Beskriv hur tillämpningen ska följas upp av ansvarig myndighet.',
 'Förklara på klarspråk vad förslaget innebär i praktiken för kommuner.'
];
let finished=0;
async function worker(){
  const sequence=context.getSequence();
  while(jobs.length){
    const {id,title,key,round}=jobs.shift();
    const text=await documentText(id);
    const seed=parseInt(id,36)%100000+12345+round*4711;
    const i=seed%13;
    const source=(text.split(/propositionens huvudsakliga innehåll/i)[1]||text.slice(350)).slice(0,390);
    const task=(seed+round)%instructions.length;
    const prompt=family==='llama3'?
      'Du arbetar som departementssekreterare. Skriv två sammanhängande stycken på formell svenska om '+title+
      '. '+instructions[task]+' Omformulera underlaget utan att citera. Leverera enbart saktext, omkring 170 ord. Underlag: '+source:
      'Skriv på svenska i svensk myndighetsstil. Ämne: '+title+'. '+instructions[task]+
      ' Använd egna ord. Skriv endast brödtext, cirka 150 ord, utan rubriker, listor eller kommentarer.'+
      (round!==1?' Utgå från följande bakgrund: '+source:'');
    const session=new LlamaChatSession({contextSequence:sequence,autoDisposeSequence:false});
    const output=await session.prompt(prompt,{seed,maxTokens:family==='llama3'?280:218,temperature:i%3===0 ? .55 : .82,topP:.92});
    session.dispose({disposeSequence:false});
    appendFileSync(file,JSON.stringify({id,key,task,output})+'\n');
    if(++finished%12===0)console.log(finished,new Date(),output.slice(0,80));
    await sequence.clearHistory();
  }
  sequence.dispose();
}
await Promise.all(Array.from({length:parallel},worker));
await llama.dispose();
