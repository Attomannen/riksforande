"""Run from the repository root after generation."""
from detect import combine, pool, root, score as baseline
from train import load, inventory, fit, score, batches, normalize, counts
from data import lab, tokens
from itertools import chain
import gzip
import json
import hashlib
import zipfile
import numpy as np


def generated():
    ids = None
    cache = root/'synthetic.json.gz'
    if cache.exists():
        samples = json.loads(gzip.decompress(cache.read_bytes()))
        return sorted(samples['llama8']), samples
    samples = {}
    for family in ('llama8', 'qwen7', 'llama3'):
        with (lab/f'v7-{family}.jsonl').open(encoding='utf8') as f:
            rows = {r['id']: r['output'] for r in map(json.loads, f)}
        assert len(rows) == 60 and (ids is None or ids == sorted(rows))
        ids = sorted(rows)
        samples[family] = rows
    cache.write_bytes(gzip.compress(json.dumps(samples, sort_keys=True, ensure_ascii=False).encode(), mtime=0))
    return ids, samples


def passages(text):
    return [normalize(p) for p in text.splitlines() if len(tokens(p)) >= 30]


def run():
    (x, y), (v, vy), (t, ty) = load()
    ids, samples = generated()
    titles = {d['id']: normalize(d['title']) for d in inventory() if d['id'] in ids}
    held = {titles[k] for k in ids[40:]}
    reserved = set(x + v + t)
    positives = {}
    tests = {}
    for family, rows in samples.items():
        positives[family] = [p for k in ids if titles[k] not in held
                             for p in passages(rows[k]) if p not in reserved]
        reserved.update(positives[family])
        tests[family] = [passages(rows[k]) for k in ids[40:]]
    for docs in tests.values():
        assert all(p not in reserved for parts in docs for p in parts)
    extra, cal = [], []
    for d in inventory():
        year = d['date'][:4]
        if year not in ('2018', '2020') or not d['texts']:
            continue
        if year == '2020' and hashlib.sha256(d['id'].encode()).digest()[0] >= 128:
            cal.append(d)
        elif d['id'] not in ids[40:]:
            a = d['texts']
            extra.extend(normalize(p) for p in a[::max(1, len(a)//4)][:4])
    extra = list(dict.fromkeys(p for p in extra if p not in reserved))
    added = list(dict.fromkeys(sum(positives.values(), [])))
    models = fit(x + added + extra, np.r_[y, np.ones(len(added)), np.zeros(len(extra))],
                 2, 10, 1, True)
    sv = score(models, v)
    margins = [pool(s) for _, s in batches(cal, models)]
    cut = float(max(np.quantile(margins, .999, method='higher'),
                    np.quantile(sv[vy == 0], .996, method='higher')))
    margins = [combine(d['texts'], s, cut)[1] for d, s in batches(cal, models)]
    st = [combine([p], [m], cut)[1] for p, m in zip(t, score(models, t))]
    st = np.array(st)
    config = dict(ngram=2, C=10, min_df=1, binary=True)
    report = dict(config=config, threshold=cut, training=len(x)+len(extra)+len(added),
                  generated={k: len(set(a)) for k, a in positives.items()},
                  calibration=counts(margins, cut), ai=counts(st[ty == 1], cut),
                  human=counts(st[ty == 0], cut))
    known = set(x + v + added).union(p for d in cal for p in map(normalize, d['texts']))
    known.update(extra)
    for d in inventory():
        if d['id'] in ids[40:]:
            known.update(map(normalize, d['texts']))
    historical = {'2016': [], '2017': [], '2019': [], '2021': []}
    clean = {k: [] for k in historical}
    with (lab/'audit.jsonl').open(encoding='utf8') as f:
        audit = list(map(json.loads, f))
    assert len(audit) > 1000
    history = chain(audit, inventory())
    for d, s in batches((d for d in history if d['date'][:4] in historical and d['texts']), models):
        year = d['date'][:4]
        historical[year].append(combine(d['texts'], s, cut)[1])
        if not any(normalize(p) in known for p in d['texts']):
            clean[year].append(historical[year][-1])
    for name, group in [('historical', historical), ('clean', clean)]:
        report[name] = {k: counts(a, cut) for k, a in group.items()}
    old = json.loads((root.parent/'v6/evaluation.json').read_text())['threshold']
    report['drafts'] = {}
    for k, docs in tests.items():
        valid = [a for a in docs if a]
        report['drafts'][k] = dict(v6=counts([max(map(baseline, a)) for a in valid], old),
                                   v7=counts([combine(a, score(models, a), cut)[1] for a in valid], cut))
    # Insert exactly one held-out synthetic passage per historical motion.
    mixed = list(batches((d for d in inventory() if d['date'].startswith('2021') and
                          len(d['texts']) >= 2), models))[:sum(ty == 1)]
    report['mixed'] = counts([combine(d['texts'] + [p], [*s, m], cut)[1]
                              for (d, s), p, m in zip(mixed, np.array(t)[ty == 1], score(models, t)[ty == 1])], cut)
    report['mixedV6'] = counts([max(map(baseline, d['texts']+[p])) for (d, _), p in
                                 zip(mixed, (p for p, label in zip(t, ty) if label))], old)
    _, vec, model = models[0]
    frozen = dict(bias=float(model.intercept_[0]), config=config, threshold=cut,
                  vocab={k: [i, w] for k, i, w in zip(vec.get_feature_names_out(), vec.idf_, model.coef_[0])})
    (root/'model.json.gz').write_bytes(gzip.compress(json.dumps(frozen, ensure_ascii=False,
                                      separators=(',', ':')).encode(), mtime=0))
    (root/'evaluation.json').write_text(json.dumps(report, indent=2)+'\n')
    print(report, flush=True)
    compare(models, cut)


def compare(models, cut):
    results = {}
    def summarize(name, rows):
        groups = {}
        for d, s in batches(rows, models):
            if len(s):
                groups.setdefault(d['rm'], []).append(combine(d['texts'], s, cut)[1])
        results[name] = {k: counts(a, cut) for k, a in sorted(groups.items())}
    with zipfile.ZipFile(lab/'chalmers.zip') as archive:
        summarize('chalmers', (dict(rm=p.split('/')[2], texts=passages(archive.read(p).decode('utf-8-sig')))
                  for p in archive.namelist() if p.startswith('SWE/Forward/') and p.endswith('.txt')))
    summarize('individual', (d for d in inventory() if d['rm']=='2026/27' and d['kind']=='Enskild motion'))
    print(results)
    (root/'comparison.json').write_text(json.dumps(results, indent=2)+'\n')


if __name__ == '__main__':
    run()
