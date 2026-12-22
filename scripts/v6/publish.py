"""Publish public metadata and the start of the strongest qualifying paragraph."""
from datetime import date
import json,subprocess
from pathlib import Path
from data import lab

def roster():
    path=lab/'allroster.json'
    if not path.exists():
        subprocess.run(['curl','-fsSL','--retry','3','https://data.riksdagen.se/personlista/?utformat=json&rdlstatus=samtliga','-o',str(path)],check=True)
    people={}
    for p in json.loads(path.read_text(encoding='utf-8-sig'))['personlista']['person']:
        posts=(p.get('personuppdrag') or {}).get('uppdrag') or []
        if isinstance(posts,dict):posts=[posts]
        if any(x['typ']=='kammaruppdrag' and (x.get('tom') or '')>='2022-01-01' and (x.get('from') or '9999')[:10]<=date.today().isoformat() for x in posts):
            people[p['intressent_id']]=[p['tilltalsnamn']+' '+p['efternamn'],p['parti'] or '-']
    return people

def publish(rows,report,version=6):
    people=roster()
    docs=[]
    for d,scores in rows:
        signed=[]
        for iid,name,party in d['people']:
            people.setdefault(iid,[name,party])
            signed.append([iid,party])
        n=len(scores)
        hits=sum(1 for value in scores if value>report['threshold'])
        excerpt=''
        if hits:
            words=d['texts'][max(range(n),key=scores.__getitem__)].split()
            excerpt=' '.join(words[:55])+(' …' if len(words)>55 else '')
        docs.append([d['id'],d['date'],d['rm'],d['nr'],d['title'],d['kind'],d['status'],signed,n,hits,excerpt])
        if version>=8:docs[-1].append(d['signal'])
        if len(docs)%1000==0:print(len(docs),flush=True)
    docs.sort(key=lambda d:(d[1],d[0]),reverse=True)
    assert len(docs)==len({d[0] for d in docs}) and len(docs)>=16428
    assert all(not d[8] or d[7] for d in docs)
    data=dict(version=version,report=report,people=people,docs=docs)
    path=Path('assets/motions.json')
    path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print(len(docs),len(people),sum(bool(d[9]) for d in docs),path.stat().st_size)
