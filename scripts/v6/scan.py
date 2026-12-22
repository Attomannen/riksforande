"""Score motions with the frozen TF-IDF/SVM weights. Standard library only."""
import gzip,json,math,re
from collections import Counter
from data import lab,root,tokens
from publish import publish

model=json.loads(gzip.decompress((root/'model.json.gz').read_bytes()))
report=json.loads((root/'evaluation.json').read_text())
assert model['threshold']==report['threshold'] and model['config']==report['config']

def score(text, model=model):
    words=re.findall(r'(?u)\b\w+\b'," ".join(tokens(text)).casefold())
    counts=Counter(words)
    for n in range(2,model['config']['ngram']+1):
        counts.update(' '.join(words[i:i+n]) for i in range(len(words)-n+1))
    value=denom=0.
    for term,n in counts.items():
        entry=model['vocab'].get(term)
        if entry:
            idf,weight=entry
            a=idf if model['config']['binary'] else idf*(1+math.log(n))
            value+=weight*a
            denom+=a*a
    return model['bias']+(value/math.sqrt(denom) if denom else 0)

def rows():
    with (lab/'motions.jsonl').open(encoding='utf8') as f:
        for line in f:
            d=json.loads(line)
            if d['date']>='2022':
                yield d,[score(t) for t in d['texts']]

if __name__=='__main__':publish(rows(),report)
