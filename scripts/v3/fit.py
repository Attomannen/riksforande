"""V3 fixed-length passage experiment. Run in repo root after dataset.mjs."""
from pathlib import Path
import json,re,sys,os
from collections import Counter
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.svm import LinearSVC
from sklearn.metrics import roc_auc_score

root=Path("scripts/v3")
def read(name):
    for line in Path("lab/"+name+"-rows.jsonl").open(encoding="utf8"):
        yield json.loads(line)

def norm(s):
    return " ".join(re.findall(r"[a-zåäöé]+|[.,!?]",s.lower()))

def load(parts):
    data=[]
    for name in ("history","ai","fresh"):
        if name=="fresh" and "fresh" not in parts:continue
        for split,group,id,text,v2,x in read(name):
            if split not in parts or (group=="liquid" and split!="test"):continue
            data.append((split,group,id,norm(text),v2,x))
    return list(map(np.asarray,zip(*data)))

def newvec(mode):
    opts=dict(min_df=4,binary=True,dtype=np.float32,lowercase=False)
    if mode=='char':
        return TfidfVectorizer(analyzer="char",ngram_range=(3,4),max_features=34000,**opts)
    return TfidfVectorizer(token_pattern=r"[^ ]+",ngram_range=(1,2),max_features=24000,**opts)

def design(train,test,settings,export=False):
    s,g,ids,t,base,stats=train
    target=(g!='historical').astype(int)
    scores={}
    weights=[]
    for mode in ('char','word'):
        vector=newvec(mode)
        matrix=vector.fit_transform(t)
        valid=None if export else vector.transform(test[3])
        print(mode,matrix.shape,len(test[3]),flush=True)
        for reg in settings:
            model=LinearSVC(C=reg,class_weight='balanced',dual=True,max_iter=4000,random_state=10)
            model.fit(matrix,target)
            scores[mode,reg]=np.concatenate([model.decision_function(vector.transform(test[3][i:i+3000])) for i in range(0,len(test[3]),3000)]) if export else model.decision_function(valid)
            if export:
                weights.append(dict(mode=mode,bias=float(model.intercept_[0]),
                    terms={word:[float(idf),float(w*idf)] for word,idf,w in zip(
                    vector.get_feature_names_out(),vector.idf_,model.coef_[0])}))
        del valid,matrix
    # Fit the stylometric component on the same split, with equal positive-family weighting.
    from sklearn.linear_model import LogisticRegression
    mean=stats.mean(axis=0)
    sd=np.maximum(.009,stats.std(axis=0))
    counts=Counter(g)
    sample=np.array([.5/counts[k] if k=='historical' else .5/(len(counts)-1)/counts[k] for k in g])
    style=LogisticRegression(C=4,max_iter=400).fit((stats-mean)/sd,target,sample_weight=sample)
    scores['style']=style.decision_function((test[5]-mean)/sd)
    if export:
        weights.append(dict(mode='style',mean=mean.tolist(),sd=sd.tolist(),weights=style.coef_[0].tolist(),bias=float(style.intercept_[0])))
    return scores,weights

def blend(scores,reg,w):
    return w*scores['char',reg]+(1-w)*scores['word',reg]

def tune():
    train=load(['train'])
    val=load(['dev'])
    settings=[.25,1,4,16]
    pred,_=design(train,val,settings)
    g=val[1]
    trials=[]
    for reg in settings:
        for w in (0,.25,.5,.75,1):
          for style in (0,.05,.1,.2):
            values=blend(pred,reg,w)+style*pred['style']
            limit=np.quantile(values[g=='historical'],.993,method='higher')
            rates={k:float((values[g==k]>limit).mean()) for k in sorted(set(g)-{'historical'})}
            trials.append(dict(C=reg,char=w,style=style,rates=rates,objective=float(np.mean(list(rates.values())))))
    selected=max(trials,key=lambda t:t['objective'])
    print('Validation only',selected,Counter(train[1]),Counter(g),flush=True)
    (root/'selection.json').write_text(json.dumps(dict(selected=selected,trials=trials),indent=2,ensure_ascii=False)+'\n',encoding='utf8')

if __name__=='__main__' and '--dev' in sys.argv:tune()

def summarize(data,values,threshold):
    s,g,ids,_,_,_=data
    detected=values>threshold
    def subset(mask):
        return dict(hits=int(detected[mask].sum()),total=int(mask.sum()))
    by_source={k:subset(g==k) for k in sorted(set(g)-{'historical','liquid'})}
    regular=(g!='historical')&(g!='liquid')
    def human(split):
        mask=(s==split)&(g=='historical')
        return dict(**subset(mask),bills=len(set(ids[mask])),flaggedBills=len(set(ids[mask&detected])))
    pos=values[regular]
    neg=values[(s=='test')&(g=='historical')]
    return dict(bySource=by_source,ai=subset(regular),originalBenchmark=subset(regular&~np.isin(g,['gemma','llama'])),
        newModels=subset(np.isin(g,['gemma','llama'])),liquidStress=subset(g=='liquid'),
        historical=human('test'),fresh=human('fresh'),
        auc=float(roc_auc_score([1]*len(pos)+[0]*len(neg),np.r_[pos,neg])))

def final():
    selection=json.loads((root/'selection.json').read_text(encoding='utf8'))['selected']
    reg=selection['C']
    w=selection['char']
    train=load(['train','dev'])
    # Cap the number of human training examples from any one publication.
    keep=np.ones(len(train[0]),dtype=bool)
    for k in set(train[2][train[0]=='dev']):
        idx=np.flatnonzero((train[2]==k)&(train[1]=='historical'))
        if len(idx)>40:
            keep[idx]=False
            keep[idx[np.linspace(0,len(idx)-1,40,dtype=int)]]=True
    train=[a[keep] for a in train]
    data=load(['cal','test','fresh'])
    assert not set(train[2])&set(data[2])
    assert not set(train[3][train[1]!='historical'])&set(data[3][data[1]!='historical'])
    pred,weights=design(train,data,[reg],export=True)
    values=blend(pred,reg,w)+selection['style']*pred['style']
    threshold=float(np.quantile(values[data[0]=='cal'],.993,method='higher'))
    for part in weights:part['scale']={'char':w,'word':1-w,'style':selection['style']}[part['mode']]
    result=summarize(data,values,threshold)
    old=json.loads((root/'baseline.json').read_text())['threshold']
    before=summarize(data,data[4].astype(float),old)
    assert before['originalBenchmark']==dict(hits=84,total=151)
    assert before['historical']['hits']==188
    report=dict(training=dict(Counter(train[1])),threshold=threshold,before=before,after=result)
    (root/'evaluation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(report,flush=True)
    model=dict(components=[p for p in weights if p['scale']],threshold=threshold)
    (root/'classifier.json').write_text(json.dumps(model,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    # Save local predictions so JS parity can be checked without publishing external text.
    with open('lab/parity.jsonl','w',encoding='utf8') as f:
        for i in range(len(values)):
            if data[1][i]!='historical' or i%50==0 or abs(values[i]-threshold)<.001:
                print(json.dumps([data[3][i],float(values[i]),data[5][i].tolist()],ensure_ascii=False),file=f)

if __name__=='__main__' and '--final' in sys.argv:final()
