import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {strict as assert} from 'node:assert';
const RF={views:{},PARTY_ORDER:['S','M','SD','C','V','KD','L','MP'],partyInfo:code=>({name:code})};
runInNewContext(readFileSync('assets/js/views/motions.js','utf8'),{window:{RF}});
const people={a:['A','S'],b:['B','M'],c:['C','S'],d:['D','L']};
const example=[
  {signers:[['a','S'],['b','M'],['c','S']],parts:2,hits:2},
  {signers:[['a','S']],parts:1,hits:0},
  {signers:[['a','M']],parts:1,hits:1},
  {signers:[['d','L']],parts:0,hits:0}
];
const all=RF.motionRanking(example,people,false);
assert.equal(all.parties.length,8);
assert.equal(all.parties[0].id,'M');
assert.equal(all.parties[0].hits,2);
assert.equal(all.parties.find(x=>x.id==='S').total,2);
assert.equal(all.members[0].hits,2);
assert.equal(all.members[1].rank,all.members[2].rank);
assert.equal(all.members[3].rank,null);
assert.equal(RF.motionRanking(example,people,true).parties.find(x=>x.id==='M').hits,1);
assert.equal(RF.motionRanking(example,people,false,true).members[0].hits,1);
const {docs,people:roster,report,version}=JSON.parse(readFileSync('assets/motions.json'));
assert.equal(version,8);
assert.deepEqual(report,JSON.parse(readFileSync('scripts/v8/evaluation.json')));
assert.equal(new Set(docs.map(x=>x[0])).size,docs.length);
assert.ok(docs.length>=16428);
const rows=docs.map(([id,date,rm,nr,title,kind,status,signers,parts,hits,excerpt,signal])=>{
  assert.ok(date>='2022-01-01' && /^[A-Z0-9]+$/.test(id));
  assert.ok(hits ? ['both','passage','document'].includes(signal) : signal==='');
  assert.ok(hits<=1&&parts>=hits&&hits>=0&&Boolean(hits)===Boolean(excerpt));
  assert.equal(new Set(signers.map(([iid])=>iid)).size,signers.length);
  assert.ok(signers.every(([iid])=>roster[iid]));
  return {signers,parts,hits};
});
const full=RF.motionRanking(rows,roster,false);
const first=RF.motionRanking(rows,roster,true);
assert.equal(first.members.reduce((n,x)=>n+x.total,0),rows.filter(x=>x.parts).length);
assert.equal(full.members.reduce((n,x)=>n+x.hits,0),rows.reduce((n,x)=>n+(x.hits?x.signers.length:0),0));
console.log('Verified',docs.length,'motion records,',full.members.length,'members,',rows.filter(d=>d.parts).length,'scored,',rows.filter(d=>d.hits).length,'flagged');
console.table(full.parties.map(({id,hits,total})=>({id,hits,total})));
