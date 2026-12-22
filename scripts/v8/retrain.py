"""Train a full-text model with disjoint title groups and calibrate by motion."""
from classifier import ROOT, lab, doc_score, classify, score, tokens
from train import inventory, load, normalize, fit, counts
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.svm import LinearSVC
import gzip
import hashlib
import json
import re
import zipfile
import numpy as np

SIZES = dict(llama8=720, qwen7=720, llama3=720, nemo12=360)


def digest(s):
    return hashlib.sha256(s.encode()).digest()


def usable(text):
    parts = []
    for line in text.splitlines():
        # Discard model introductions, headings and any incomplete last sentence.
        line = line.strip(' *#"”')
        end = max(line.rfind(c) for c in '.?!')
        p = line[:end+1]
        if len(tokens(p)) >= 30 and re.search(r'\b(och|att|som|för|det|med|ska|är|kan|till|av)\b', p, re.I):
            parts.append(p)
    return parts


def synthetic():
    path = ROOT/'drafts.json.gz'
    if path.exists():
        return json.loads(gzip.decompress(path.read_bytes()))
    data = {}
    for family, n in SIZES.items():
        with (lab/f'v8-{family}.jsonl').open(encoding='utf8') as f:
            data[family] = {d['id']: usable(d['output']) for d in map(json.loads, f)}
        assert len(data[family]) == n, family
    path.write_bytes(gzip.compress(json.dumps(data, sort_keys=True, ensure_ascii=False).encode(), mtime=0))
    return data


def prepare():
    data = synthetic()
    titles = {}
    extra, calibration = [], []
    for d in inventory():
        if d['date'][:4] not in ('2018', '2020') or not d['texts']:
            continue
        titles[d['id']] = normalize(d['title'])
        if d['date'][:4] == '2020' and digest(d['id'])[0] >= 128:
            calibration.append(d['texts'])
        else:
            extra.append(d)
    held = {title for title in titles.values() if digest(title)[0] < 51}
    (x, y), (v, vy), (test, labels) = load()
    known = set(x + v)
    known.update(normalize(p) for parts in calibration for p in parts)
    positive, negative = [], []
    for d in extra:
        a = list(map(normalize, d['texts']))
        # V6 used a subsample of these paragraphs.
        known.update(a[::max(1, len(a)//4)][:4])
        if titles[d['id']] in held:
            continue
        known.update(a)
        negative.append(' '.join(a))
        # Include short human documents to avoid using length as a shortcut.
        start = digest(d['id'])[1] % len(a)
        negative.append(' '.join(a[start:start+1+digest(d['id'])[2]%2]))
    # Include short historical paragraphs so the model cannot rely on brevity.
    negative.extend(p for p, label in zip(x, y) if not label)
    negative = list(dict.fromkeys(negative))
    reserved = known.union(test)
    seen = set()
    trials = {}
    for family in SIZES:
        trials[family] = []
        for k, parts in sorted(data[family].items()):
            if titles[k] in held:
                trials[family].append(parts)
                continue
            norms = list(map(normalize, parts))
            if not norms or any(p in reserved or p in seen for p in norms):
                continue
            seen.update(norms)
            positive.append(' '.join(norms))
    known.update(seen)
    trained = known.copy()
    for family, docs in trials.items():
        for i, parts in enumerate(docs):
            norm = list(map(normalize, parts))
            if any(p in known for p in norm):
                docs[i] = []
            else:
                known.update(norm)
    print('training', len(positive), len(negative), flush=True)
    return data, positive, negative, calibration, trained, trials, test, labels, [p for p, label in zip(v, vy) if not label]


def freeze(vec, model):
    return dict(bias=float(model.intercept_[0]), config=dict(ngram=2, binary=True),
                vocab={k: [i, w] for k, i, w in zip(vec.get_feature_names_out(), vec.idf_, model.coef_[0])})


def train():
    data, pos, neg, cal, known, trials, test, labels, human_validation = prepare()
    texts = pos + neg
    y = np.r_[np.ones(len(pos)), np.zeros(len(neg))]
    _, word, wm = fit(texts, y, 2, 5, 1, True)[0]
    char = TfidfVectorizer(analyzer='char', ngram_range=(4,4), lowercase=False,
                            binary=True, min_df=3, max_features=100000)
    cm = LinearSVC(C=5, class_weight='balanced', dual=True, random_state=8,
                   max_iter=4000).fit(char.fit_transform(texts), y)
    weights = dict(word=freeze(word, wm), char=freeze(char, cm))
    sample = texts[:40] + texts[-40:]
    expected = (wm.decision_function(word.transform(sample))+cm.decision_function(char.transform(sample)))/2
    assert np.allclose(expected, [doc_score([s], weights) for s in sample], atol=1e-8)
    a = [max(map(score, parts)) for parts in cal]
    b = [doc_score(parts, weights) for parts in cal]
    short = [doc_score([s], weights) for s in human_validation]
    c = [max(doc_score([p], weights) for p in parts) if len(parts)>1 else -100 for parts in cal]
    weights.update(passage=float(np.quantile(a, .993, method='higher')),
                   local=float(np.quantile(c, .9985, method='higher')),
                   document=float(max(np.quantile(b, .9985, method='higher'),
                                      np.quantile(short, .996, method='higher'))))
    print('limits', weights['passage'], weights['local'], weights['document'], flush=True)
    (ROOT/'model.json.gz').write_bytes(gzip.compress(json.dumps(weights, ensure_ascii=False,
                                        separators=(',', ':')).encode(), mtime=0))
    flags = [p > weights['passage'] or d > weights['document'] or l > weights['local'] for p, d, l in zip(a,b,c)]
    report = dict(local=weights['local'], passage=weights['passage'], document=weights['document'], threshold=.5,
                  trainingAI=len(pos), trainingHuman=len(neg), calibration=counts(flags, 0))
    def hit(parts):
        return bool(classify(parts, weights)[1])
    def measure(docs):
        return counts([hit(parts) for parts in docs if parts], 0)
    report['drafts'] = {k:dict(generated=len(data[k]), usable=sum(map(bool, data[k].values())),
                               held=len(docs), **measure(docs)) for k, docs in trials.items()}
    # Compare identical drafts and a harder mixed-text task with V7.
    import sys
    sys.path.insert(0, str(ROOT.parent/'v7'))
    from detect import combine
    prior = json.loads(gzip.decompress((ROOT.parent/'v7/model.json.gz').read_bytes()))
    def old_hit(parts):
        _, value = combine(parts, [score(p, prior) for p in parts], prior['threshold'])
        return value > prior['threshold']
    def controls():
        for d in inventory():
            a = d['texts']
            if d['date'][:4] == '2021' and 2 <= len(a) <= 8 and not hit(a) and not old_hit(a):
                yield a
    carriers = controls()
    for family, docs in trials.items():
        valid = [a for a in docs if a]
        blends = [next(carriers)+[a[0]] for a in valid]
        report['drafts'][family].update(v7=sum(old_hit(a) for a in valid),
                                        mixed=sum(hit(b) for b in blends),
                                        mixedV7=sum(old_hit(b) for b in blends))
    ai = [p for p, y in zip(test, labels) if y]
    report['ai'] = measure([[p] for p in ai])
    report['human'] = measure([[p] for p, y in zip(test, labels) if not y])
    print(report, flush=True)
    years = ['2014', '2015','2016','2017','2019','2021']
    historical, clean = ({k: [] for k in years} for _ in range(2))
    mixed = []
    def evaluate(d):
        parts = d['texts']
        year = d['date'][:4]
        if not parts or year not in historical:
            return
        flag = hit(parts)
        historical[year].append(flag)
        if not any(normalize(p) in known for p in parts):
            clean[year].append(flag)
        if year == '2021' and len(parts) >= 2 and len(mixed) < len(ai):
            mixed.append(hit(parts+[ai[len(mixed)]]))
    with (lab/'audit8plus.jsonl').open(encoding='utf8') as f:
        for d in map(json.loads, f):
            evaluate(d)
    for d in inventory():
        evaluate(d)
    report['mixed'] = counts(mixed, 0)
    for name, group in [('historical', historical), ('clean', clean)]:
        report[name] = {k: counts(a, 0) for k, a in group.items()}
    print(report, flush=True)
    (ROOT/'evaluation.json').write_text(json.dumps(report, indent=2)+'\n')
    groups = {}
    with zipfile.ZipFile(lab/'chalmers.zip') as archive:
        for path in archive.namelist():
            if path.startswith('SWE/Forward/') and path.endswith('.txt'):
                parts = [s for s in archive.read(path).decode('utf-8-sig').splitlines() if len(s.split())>=30]
                if parts:
                    groups.setdefault(path.split('/')[2], []).append(hit(parts))
    result = {k: counts(a, 0) for k, a in sorted(groups.items())}
    result['individual2026'] = measure(d['texts'] for d in inventory() if
                                        d['rm']=='2026/27' and d['kind']=='Enskild motion')
    (ROOT/'comparison.json').write_text(json.dumps(result, indent=2)+'\n')
    print(result)


if __name__ == '__main__':
    train()
