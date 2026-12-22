"""Free V8 inference. Only the standard library is needed after training."""
from pathlib import Path
import gzip
import json
import math
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'v6'))
from data import lab, tokens
from scan import score
from publish import publish


def read_weights():
    return json.loads(gzip.decompress((ROOT/'model.json.gz').read_bytes()))


def doc_score(parts, weights):
    text = ' '.join(' '.join(tokens(p)).casefold() for p in parts)
    word = score(text, weights['word'])
    grams = {text[i:i+4] for i in range(len(text)-3)}
    dot = length = 0.
    vocab = weights['char']['vocab']
    for gram in sorted(grams):
        pair = vocab.get(gram)
        if pair:
            idf, coefficient = pair
            dot += idf * coefficient
            length += idf * idf
    char = weights['char']['bias'] + (dot / math.sqrt(length) if length else 0)
    return (char + word) / 2


def classify(parts, weights):
    single = [score(p) - weights['passage'] for p in parts]
    if 'local' in weights and len(parts)>1:
        single = [max(value, doc_score([p], weights) - weights['local'])
                  for value, p in zip(single, parts)]
    i = single.index(max(single))
    paragraph = single[i] > 0
    whole = doc_score(parts, weights) > weights['document']
    reason = ('both' if paragraph else 'document') if whole else ('passage' if paragraph else '')
    return i, reason


def rows(model):
    with (lab/'motions.jsonl').open(encoding='utf8') as f:
        for line in f:
            d = json.loads(line)
            if d['date'] < '2022':
                continue
            values = [0] * len(d['texts'])
            d['signal'] = ''
            if values:
                i, d['signal'] = classify(d['texts'], model)
                if d['signal']:
                    values[i] = 1
            yield d, values


if __name__ == '__main__':
    report = json.loads((ROOT/'evaluation.json').read_text())
    weights = read_weights()
    assert all(weights[k] == report[k] for k in ('passage', 'document', 'local'))
    publish(rows(weights), report, version=8)
