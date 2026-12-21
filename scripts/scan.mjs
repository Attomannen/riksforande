import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const file = new URL('../assets/sloptotal.json', import.meta.url);
const results = JSON.parse(readFileSync(file, 'utf8'));
const base = process.env.SLOPTOTAL_URL || 'https://api.sloptotal.com';
const limit = Number(process.env.LIMIT || 20);
const get = (url, opts) => fetch(url, { signal: AbortSignal.timeout(60000), ...opts });

async function riks(path) {
  const res = await get('https://data.riksdagen.se/' + path);
  if (!res.ok) throw Error(path + ' HTTP ' + res.status);
  return res;
}

async function score(text) {
  let ticket;
  for (let i = 0; i < 30; i++) {
    const res = ticket
      ? await get(base + '/api/queue/ticket/' + encodeURIComponent(ticket))
      : await get(base + '/api/quick-score', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text })
        });
    const data = await res.json();
    if (res.status === 429) {
      await sleep(1000 * Math.max(5, Number(data.retry_after || 30)));
      continue;
    }
    if (!res.ok) throw Error('SlopTotal HTTP ' + res.status);
    if (res.status === 202 || ['queued', 'processing', 'running'].includes(data.status)) {
      ticket ||= data.ticket_id;
      if (!ticket) throw Error('Missing ticket');
      await sleep(3000);
      continue;
    }
    const value = (data.result ?? data).score;
    if (!Number.isFinite(value) || value < 0 || value > 100) throw Error('Invalid score');
    return value;
  }
  throw Error('SlopTotal timeout');
}

const now = new Date();
const year = now.getFullYear() - Number(now.getMonth() < 8);
let scanned = 0;
for (let y = year; y > year - 3 && scanned < limit; y--) {
  const rm = y + '/' + String(y + 1).slice(-2);
  let pages = 1;
  for (let p = 1; p <= pages && scanned < limit; p++) {
    const params = new URLSearchParams({ doktyp:'prop', rm, sz:200, p, utformat:'json', sort:'datum', sortorder:'desc' });
    const list = (await (await riks('dokumentlista/?' + params)).json()).dokumentlista;
    pages = Number(list['@sidor'] || 1);
    for (const d of [list.dokument || []].flat()) {
      if (scanned >= limit) break;
      const id = d.dok_id?.toUpperCase();
      if (!id || results[id] || d.subtyp === 'skr' || !/^[A-Z0-9]+$/.test(id) ||
          !id.endsWith('03' + String(d.beteckning).toUpperCase())) continue;
      let html;
      try {
        html = await (await riks('dokument/' + id + '.html')).text();
      } catch (err) { console.warn(err.message); continue; }
      const plain = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>|&nbsp;|&#160;/gi, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      if (!/proposition/i.test(plain.slice(0, 2000)) || plain.length < 1000) {
        console.warn('Missing text', id);
        continue;
      }
      const start = plain.search(/propositionens huvudsakliga innehåll/i);
      const offset = Math.max(0, start);
      const text = plain.slice(offset, offset + 4000);
      if (text.length < 1000) continue;
      const value = await score(text);
      results[id] = { score:value, offset, length:text.length, total:plain.length, date:new Date().toISOString().slice(0,10) };
      writeFileSync(file, JSON.stringify(results, null, 2) + '\n');
      console.log(id, value);
      scanned++;
      await sleep(3000);
    }
  }
}
