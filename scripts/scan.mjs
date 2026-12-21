import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
const env = process.env;
const live = process.argv.includes('--live');
const limit = Number(env.MAX_REQUESTS || 0);
const file = 'assets/copyleaks.json';
const state = 'scripts/progress.json';
const load = path => JSON.parse(readFileSync(path, 'utf8'));
const save = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
const results = load(file), progress = load(state);
let token, calls = 0;

async function request(url, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (body && token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(120000),
    ...(body && { method:'POST', headers, body:JSON.stringify(body) })
  });
  if (!response.ok) throw Error(new URL(url).hostname + ' HTTP ' + response.status);
  return response;
}

async function detect(text) {
  if (!token) {
    const auth = await request('https://id.copyleaks.com/v3/account/login/api',
      {email:env.COPYLEAKS_EMAIL, key:env.COPYLEAKS_KEY});
    token = (await auth.json()).access_token;
    if (!token) throw Error('Login failed');
  }
  await sleep(1200);
  const response = await request('https://api.copyleaks.com/v2/writer-detector/' + randomUUID() + '/check',
    {text, language:'sv', sandbox:false});
  const data = await response.json();
  const ai = data.summary?.ai, words = data.scannedDocument?.totalWords;
  if (!Number.isFinite(ai) || ai < 0 || ai > 1 || !Number.isSafeInteger(words) || words <= 0)
    throw Error('Invalid detector response');
  return {ai, words};
}

export function split(text) {
  if (text.trim().length < 255) throw Error('Too short');
  const chunks = [];
  while (text.length > 98000) {
    let end = Math.min(96000, text.length - 1000);
    const space = text.lastIndexOf(' ', end);
    if (space > end - 2000) end = space + 1;
    if (/[\uD800-\uDBFF]/.test(text[end-1])) end--;
    chunks.push(text.slice(0,end));
    text = text.slice(end);
  }
  return [...chunks,text];
}

export function summarize(parts) {
  const words = parts.reduce((n,x)=>n+x.words,0);
  return {words, parts:parts.length, score:100 * parts.reduce((n,x)=>n+x.words*x.ai,0)/words};
}

async function scan(id, metadata) {
  let chunks;
  try {
    const html = await (await request('https://data.riksdagen.se/dokument/' + id + '.html')).text();
    const text = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
      .replace(/<[^>]+>|&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&')
      .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
      .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/\s+/g,' ').trim();
    if (!/proposition/i.test(text)) throw Error('Missing proposition text');
    chunks = split(text);
    if (chunks.join('') !== text) throw Error('Coverage mismatch');
    console.log(id, text.length, 'characters,', chunks.length, 'parts, estimated credits',
      chunks.reduce((n,s)=>n+Math.ceil(s.trim().split(/\s+/).length/250),0));
  } catch (e) {
    console.warn(id,e.message);
    if (!live) throw e;
    return;
  }
  if (!live) return;
  const hash = createHash('sha256').update(chunks.join('')).digest('hex');
  if (progress[id]?.hash !== hash) progress[id] = {hash, parts:[]};
  const parts = progress[id].parts;
  while (parts.length < chunks.length) {
    if (calls >= limit) return;
    calls++;
    parts.push(await detect(chunks[parts.length]));
    save(state,progress);
  }
  results[id] = {...metadata,...summarize(parts), date:new Date().toISOString().slice(0,10)};
  save(file,results);
  delete progress[id];
  save(state,progress);
}

async function run() {
  if (!live) {
    for (const id of process.argv.slice(2)) {
      if (!/^[a-z0-9]+$/i.test(id)) throw Error('Invalid document ID');
      await scan(id,{});
    }
    return;
  }
  if (!env.COPYLEAKS_KEY || !env.COPYLEAKS_EMAIL || !Number.isSafeInteger(limit) || limit < 1)
    throw Error('Set Copyleaks credentials and MAX_REQUESTS');
  // Year filters avoid the Riksdag API deep pagination limit.
  for (let y = new Date().getFullYear(); y >= 1867; y--) {
    let pages = 1;
    for (let p = 1; p <= pages; p++) {
      const params = new URLSearchParams({doktyp:'prop',from:y+'-01-01',tom:y+'-12-31',
        sz:200,p,utformat:'json',sort:'datum',sortorder:'desc'});
      const list = (await (await request('https://data.riksdagen.se/dokumentlista/?'+params)).json()).dokumentlista;
      pages = Number(list['@sidor'] || 1);
      for (const d of [list.dokument || []].flat()) {
        const id = d.dok_id?.toUpperCase();
        if (!id || results[id] || (d.subtyp && d.subtyp !== 'prop') ||
            !/^[A-Z0-9]+$/.test(id) || /03\d+D\d+$/.test(id)) continue;
        await scan(id,{title:d.titel,rm:d.rm,nr:d.beteckning,submitted:d.datum});
        if (calls >= limit) return;
      }
    }
  }
}
if (import.meta.main) await run();
