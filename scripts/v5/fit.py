"""Refit the v4 recipe with longer legislative examples. Calibration is done by evaluate.mjs."""
from pathlib import Path
import json
import sys
import numpy as np
from collections import Counter

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / 'v4'))
from train import load, design, read, norm

base = load(['train','dev','refit'])
extra = [(s,g,d,norm(t),v,x) for s,g,d,t,v,x in read('v5')]
train = [np.concatenate((a,np.asarray(b))) for a,b in zip(base,zip(*extra))]
keep = np.ones(len(train[0]),dtype=bool)
for k in set(train[2][train[0]=='dev']):
    ids = np.flatnonzero((train[2]==k)&(train[1]=='historical'))
    if len(ids)>40:
        keep[ids] = False
        keep[ids[np.linspace(0,len(ids)-1,40,dtype=int)]] = True
train = [a[keep] for a in train]
assert not set(train[2]) & set(json.loads((root/'test-bills.json').read_text(encoding='utf8')))
settings = json.loads((root.parent/'v4/selection.json').read_text(encoding='utf8'))['selected']
_, weights = design(train,[a[:1] for a in train],[settings['C']],export=True)
scales = dict(char=settings['char'],word=1-settings['char'],style=settings['style'])
for w in weights:
    w['scale'] = scales[w['mode']]
model = dict(components=weights, training=dict(Counter(train[1])))
(root/'classifier.json').write_text(json.dumps(model,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print(model['training'])
