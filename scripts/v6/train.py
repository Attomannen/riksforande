"""Free, CPU-only detector for Swedish parliamentary motions."""
import json, hashlib, sys, gzip

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.svm import LinearSVC
from data import lab,root,download,tokens

def normalize(text):
    return " ".join(tokens(text)).casefold()

def load():
    seen=set()
    with download("https://zenodo.org/api/records/20611280/files/ParliamentaryLLMDetect.zip/content",lab/'chalmers.zip') as archive:
        assert hashlib.md5((lab/'chalmers.zip').read_bytes()).hexdigest()=='fec1073de34859862a94101ea660dc35'
        for part in ('Training','Validation','Test'):
            labels={}
            for line in archive.read('SWE/Base/'+part+'.txt').decode('utf-8-sig').splitlines():
                if not line.strip():continue
                label,text=line.split('\t',1)
                text=normalize(text)
                if text not in seen:labels.setdefault(text,set()).add(int(label))
            seen.update(labels)
            texts=[t for t,v in labels.items() if len(v)==1]
            yield texts,np.array([next(iter(labels[t])) for t in texts])

def inventory():
    with (lab/'motions.jsonl').open(encoding='utf8') as f:
        for line in f:yield json.loads(line)

def fit(texts,y,ngram,reg,mindf,binary):
    vec=TfidfVectorizer(ngram_range=(1,ngram),binary=binary,sublinear_tf=True,min_df=mindf,
                         max_features=140000,lowercase=False,token_pattern=r"(?u)\b\w+\b")
    x=vec.fit_transform(texts)
    model=LinearSVC(C=reg,class_weight='balanced',random_state=5,dual=True,max_iter=4000).fit(x,y)
    return [(1,vec,model)]

def score(models,texts):
    return sum(weight*model.decision_function(vec.transform(texts)) for weight,vec,model in models)

def batches(rows,models):
    docs=[];texts=[]
    def emit():
        s=score(models,texts) if texts else []
        i=0
        for doc in docs:
            n=len(doc['texts'])
            yield doc,s[i:i+n]
            i+=n
    for doc in rows:
        docs.append(doc)
        texts.extend(map(normalize,doc['texts']))
        if len(texts)>=1500:
            yield from emit()
            docs=[];texts=[]
    yield from emit()

def counts(scores,cut):
    return dict(hits=int((np.asarray(scores)>cut).sum()),total=len(scores))

def train():
    (x,y),(v,vy),(t,ty)=load()
    # Split the pre-ChatGPT year by document. Never sample from the calibration half.
    extra=[];calibration=[];older=[]
    reserved=set(x+v+t)
    for d in inventory():
        if d['date'][:4] not in ('2018','2020') or not d['texts']:continue
        if d['date'][:4]=='2018' or hashlib.sha256(d['id'].encode()).digest()[0]<128:
            paras=[normalize(a) for a in d['texts']]
            (older if d['date'][:4]=='2018' else extra).extend(a for a in paras[::max(1,len(paras)//4)][:4] if a not in reserved)
        else:calibration.append(d)
    extra=list(dict.fromkeys(extra))
    best=None
    choices=[
        (False,2,4,2,False),(False,2,10,1,True),(True,2,4,2,False),
        (True,2,10,1,True),(True,2,10,4,False),(True,3,10,3,True)]
    if '--locked' in sys.argv:
        choices=[(True,2,10,1,True)]
    for more,ngram,reg,mindf,binary in choices:
        negatives=list(dict.fromkeys(extra+older)) if more else extra
        models=fit(x+negatives,np.r_[y,np.zeros(len(negatives))],ngram,reg,mindf,binary)
        sv=score(models,v)
        cal=[max(s) for _,s in batches(calibration,models)]
        cut=float(max(np.quantile(cal,.992,method='higher'),np.quantile(sv[vy==0],.996,method='higher')))
        hits=int((sv[vy==1]>cut).sum())
        config=dict(extra=len(negatives),ngram=ngram,C=reg,min_df=mindf,binary=binary)
        print(config,hits,cut,flush=True)
        if best is None or hits>best[0]:best=(hits,config,models,sv,cal,cut)
    _,config,models,sv,cal,cut=best
    exclude=set(x+v+extra+older)
    for d in calibration:exclude.update(map(normalize,d['texts']))
    hist={'2019':[],'2021':[]}
    clean={'2019':[],'2021':[]}
    for doc,s in batches((d for d in inventory() if d['date'][:4] in hist),models):
        if not len(s):continue
        year=doc['date'][:4]
        hist[year].append(max(s))
        if not any(normalize(a) in exclude for a in doc['texts']):
            clean[year].append(max(s))
    _,vec,model=models[0]
    frozen=dict(bias=float(model.intercept_[0]),config=config,threshold=cut,
        vocab={k:[i,w] for k,i,w in zip(vec.get_feature_names_out(),vec.idf_,model.coef_[0])})
    (root/'model.json.gz').write_bytes(gzip.compress(json.dumps(frozen,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
    st=score(models,t)
    report=dict(config=config,training=len(x),validation=len(v),threshold=cut,calibration=counts(cal,cut),
        validationAI=counts(sv[vy==1],cut),ai=counts(st[ty==1],cut),human=counts(st[ty==0],cut),
        historical={k:counts(a,cut) for k,a in hist.items()},clean={k:counts(a,cut) for k,a in clean.items()})
    print(report,flush=True)
    (root/'evaluation.json').write_text(json.dumps(report,indent=2)+'\n')
    return models,report

if __name__=='__main__':
    models,report=train()
    if '--scan' in sys.argv:
        from publish import publish
        publish(batches((d for d in inventory() if d['date']>='2022'),models),report)
