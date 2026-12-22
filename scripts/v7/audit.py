"""Prepare the additional pre-LLM audit cohort without changing the site inventory."""
from detect import lab
from data import download, extract
import json

period = '2014-2017'
with download('https://data.riksdagen.se/dataset/dokument/mot-'+period+'.json.zip',
              lab/('mot-'+period+'.zip')) as archive, (lab/'audit.jsonl').open('w', encoding='utf8') as out:
    for name in archive.namelist():
        item = json.loads(archive.read(name).decode('utf-8-sig'))['dokumentstatus']
        doc = item['dokument']
        if doc['datum'][:4] in ('2016', '2017') and doc['doktyp'] == 'mot':
            print(json.dumps(extract(item), ensure_ascii=False), file=out)
