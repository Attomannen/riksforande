"""Prepare the additional pre-LLM audit cohort without changing the site inventory."""
import sys
sys.path.insert(0, 'scripts/v6')
from data import lab
from data import download, paragraphs
import json

period = '2014-2017'
with download('https://data.riksdagen.se/dataset/dokument/mot-'+period+'.json.zip',
              lab/('mot-'+period+'.zip')) as archive, (lab/'audit8plus.jsonl').open('w', encoding='utf8') as out:
    for name in archive.namelist():
        item = json.loads(archive.read(name).decode('utf-8-sig'))['dokumentstatus']
        doc = item['dokument']
        if doc['datum'][:4] in ('2014', '2015', '2016', '2017') and doc['doktyp'] == 'mot':
            print(json.dumps(dict(date=doc['datum'][:10], texts=list(paragraphs(doc.get('html') or ''))), ensure_ascii=False), file=out)
