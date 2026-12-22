"""V7 inference uses only Python's standard library."""
import gzip
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / 'v6'))
from scan import score, model as previous
from publish import publish
from data import lab


def pool(values):
    # A second positive margin supports the strongest passage.
    top = sorted(set(values), reverse=True)[:2]
    return top[0] + (0.45 * max(0, top[1]) if len(top) == 2 else 0)


def combine(texts, values, cut):
    # Shift V6 margins to the same decision boundary without changing V6 flags.
    prior = [score(t) for t in texts]
    best = prior.index(max(prior))
    i = max(range(len(values)), key=values.__getitem__)
    margin = pool(values)
    if prior[best] - previous['threshold'] > margin - cut:
        return best, cut + (prior[best] - previous['threshold'])
    return i, margin


def rows(model):
    with (lab/'motions.jsonl').open(encoding='utf8') as f:
        for line in f:
            d = json.loads(line)
            if d['date'] < '2022':
                continue
            values = [score(t, model) for t in d['texts']]
            if values:
                i, value = combine(d['texts'], values, model['threshold'])
                values = [value if j == i else float('-inf') for j in range(len(values))]
            yield d, values


if __name__ == '__main__':
    model = json.loads(gzip.decompress((root/'model.json.gz').read_bytes()))
    report = json.loads((root/'evaluation.json').read_text())
    assert model['threshold'] == report['threshold']
    publish(rows(model), report, version=7)
