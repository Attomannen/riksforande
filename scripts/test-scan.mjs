import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const folder = mkdtempSync(join(tmpdir(),'rf-test-'));
for (const path of ['scripts/progress.json','assets/copyleaks.json']) {
  mkdirSync(join(folder,path.split('/')[0]));
  writeFileSync(join(folder,path),'{}');
}
writeFileSync(join(folder,'mock.mjs'),`
global.fetch = async (url, opts) => {
  if (url.includes('dokumentlista')) return Response.json({dokumentlista:{dokument:{dok_id:'HE031',subtyp:'prop'}}});
  if (url.includes('/dokument/')) return new Response('Proposition ' + 'Svenska '.repeat(15000));
  if (url.includes('/login/')) return Response.json({access_token:'test'});
  const body = JSON.parse(opts.body);
  if (body.language !== 'sv' || opts.headers.Authorization !== 'Bearer test') throw Error('bad request');
  return Response.json({summary:{ai:0.25},scannedDocument:{totalWords:body.text.trim().split(/\\s+/).length}});
};
`);
const path = process.cwd()+'/scripts/scan.mjs';
for (const complete of [false,true]) {
  const run = spawnSync(process.execPath,['--import','./mock.mjs',path,'--live'],{cwd:folder,
    env:{...process.env,COPYLEAKS_EMAIL:'test',COPYLEAKS_KEY:'test',MAX_REQUESTS:'1'}});
  assert.equal(run.status,0,run.stderr.toString());
  const row = JSON.parse(readFileSync(join(folder,'assets/copyleaks.json'))).HE031;
  assert.equal(!!row,complete);
  if (complete) assert.equal(row.score,25);
}
