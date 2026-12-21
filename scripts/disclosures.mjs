import {documentText} from './data.mjs';
import data from '../assets/style-analysis.json' with {type:'json'};
// Literal disclosure search, independent of style scores. A mention is not a label.
const phrases=/chat\s?gpt|\b(?:claude|gemini|copilot)\b|(?:genererats|genererad\w*|skrivits|författats|utarbetats|tagits fram|skapats|sammanfattats|producerats) (?:av|med(?: hjälp av)?) (?:en |ett )?(?:generativ\w* )?ai\b|ai[- ]genererad\w* (?:sammanfattning|text|avsnitt)|med hjälp av (?:generativ\w* )?ai\b/gi;
let checked=0;
for(const id of Object.keys(data.bills)){
  const text=await documentText(id);
  for(const m of text.matchAll(phrases))
    console.log(id,m.index,text.slice(Math.max(0,m.index-70),m.index+m[0].length+90));
  checked++;
}
console.log('Checked',checked);
