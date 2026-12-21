import {getLlama} from 'node-llama-cpp';
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {list,documentText} from '../data.mjs';
import history from '../history.json' with {type:'json'};
import {createHash} from 'node:crypto';
import {createReadStream,mkdirSync} from 'node:fs';
mkdirSync('lab',{recursive:true});
const file='lab/generated.jsonl';
const digest=createHash('sha256');
for await(const chunk of createReadStream('lab/qwen.gguf'))digest.update(chunk);
if(digest.digest('hex')!=='061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a')
  throw Error('Expected the original Qwen3 1.7B Q8_0 GGUF.');
const done=new Set(existsSync(file)?readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x).id):[]);
let jobs=[];
for(let y=2000;y<=2021;y++){
 for(const d of await list(y))if(history[d.id]&&!done.has(d.id))jobs.push(d);
}
const l=await getLlama({gpu:'vulkan',build:'never'});
const model=await l.loadModel({modelPath:'lab/qwen.gguf',gpuLayers:'max'});
const ctx=await model.createContext({sequences:12,contextSize:1024,batchSize:1024});
console.log(l.gpu,model.gpuLayers,jobs.length);
let n=0;
async function worker(){
 const seq=ctx.getSequence();
 while(jobs.length){
  const {id,title}=jobs.shift();
  const seed=parseInt(id,36)%100000;
  const text=await documentText(id);
  const source=(text.split(/propositionens huvudsakliga innehåll/i)[1]||text.slice(350)).slice(0,600);
  const task=['Skriv regeringens skäl för ett lagförslag','Förklara lagförslagets konsekvenser för enskilda och kommuner','Utforma ett remissyttrande från en svensk myndighet','Skriv en sammanfattning till en svensk proposition'][seed%4];
  const prompt='<|im_start|>system\nDu är jurist vid Regeringskansliet. Skriv endast på svenska. /no_think<|im_end|>\n<|im_start|>user\n'+task+' om '+title+'. Skriv 180 ord i formell svensk myndighetsstil. Inga rubriker eller listor. Använd egna ord och hela meningar. '+(seed%2?'Bakgrund: '+source:'')+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n';
  await seq.clearHistory();
  const tokens=[];
  for await (const token of seq.evaluate(model.tokenize(prompt,true),{temperature:.75,topP:.9,seed,repeatPenalty:{penalty:1.07}})){
    if(model.isEogToken(token))break;
    tokens.push(token);
    if(tokens.length>=300)break;
  }
  const output=model.detokenize(tokens).trim();
  appendFileSync(file,JSON.stringify({id,output})+'\n');
  if(++n%12===0)console.log(n,new Date(),output.slice(0,85));
 }
 seq.dispose();
}
await Promise.all(Array.from({length:12},worker));
await l.dispose();
