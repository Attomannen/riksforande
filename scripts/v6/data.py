"""Build the motion inventory from official Riksdag document archives."""
from pathlib import Path
from html import unescape
import json,re,zipfile,subprocess
from collections import Counter

lab=Path("lab")
lab.mkdir(exist_ok=True)
root=Path("scripts/v6")
def download(url,path):
    if not path.exists():
        subprocess.run(["curl","-fsSL","--retry","3",url,"-o",str(path)],check=True)
    return zipfile.ZipFile(path)

def paragraphs(source):
    source=re.sub(r"<(style|script|table)\b.*?</\1>"," ",source,flags=re.I|re.S)
    for attrs,raw in re.findall(r"<p\b([^>]*)>(.*?)</p\s*>",source,re.I|re.S):
        if re.search(r"Underskrift|Frslagstext|Rubrik|sidhuvud|sidfot",attrs,re.I):continue
        text=unescape(re.sub(r"<[^>]*>","",raw)).replace("\xad","")
        text=" ".join(text.split())
        if text.lower().startswith("riksdagen ställer sig bakom det som anförs"):continue
        if len(tokens(text))>=30:yield text

def tokens(text):
    return re.findall(r"[^\W_]+",re.sub(r"https?://\S+"," URL ",text),re.U)

def extract(item):
    d=item['dokument']
    people=(item.get('dokintressent') or {}).get('intressent') or []
    if isinstance(people,dict):people=[people]
    authors={}
    for p in sorted(people,key=lambda v:int(v.get('ordning') or 0)):
        if p['roll'].lower()!='undertecknare':continue
        iid=p.get('intressent_id')
        if iid and iid.isdigit():authors[iid]=[iid,p['namn'],p.get('partibet') or '-']
    return dict(id=d['dok_id'].upper(),date=d['datum'][:10],rm=d['rm'],nr=d['beteckning'],
                title=d['titel'],people=list(authors.values()),kind=d['subtyp'],
                status=d['status'],texts=list(paragraphs(d.get('html') or '')))

def build(current_only=False):
    seen=set()
    with (lab/'motions.jsonl').open('w',encoding='utf8') as out:
        for period in ['2018-2021','2022-2025','2026-']:
            with download('https://data.riksdagen.se/dataset/dokument/mot-'+period+'.json.zip',lab/('mot-'+period+'.zip')) as z:
                count=Counter()
                for path in z.namelist():
                    item=json.loads(z.read(path).decode('utf-8-sig'))['dokumentstatus']
                    d=item['dokument']
                    if d['datum']<('2022' if current_only else '2018') or d['doktyp']!='mot':continue
                    row=extract(item)
                    assert row['id'] not in seen
                    seen.add(row['id'])
                    count[row['date'][:4]]+=1
                    print(json.dumps(row,ensure_ascii=False),file=out)
                print(period,count,flush=True)
if __name__=='__main__':
    import sys
    build('--current' in sys.argv)
