"""Run from the repository root. See README for the required local inputs."""
from pathlib import Path
from collections import Counter
import argparse
import json
import sys
import numpy as np

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / "v3"))
from fit import read, norm, design, blend, summarize

# Fixed before testing. Use a margin below the requested 1% because of year-to-year drift.
quantile = .995


def load(parts):
    rows = []
    for name in ("history", "ai", "extra", "expansion", "fresh", "blind"):
        if name in ("fresh", "blind") and name not in parts:
            continue
        for split, group, doc, text, base, stats in read(name):
            if split not in parts or (group == "liquid" and split != "test"):
                continue
            rows.append((split, group, doc, norm(text), base, stats))
    return list(map(np.asarray, zip(*rows)))


def check(train, test):
    assert not set(train[2]) & set(test[2])
    positives = set(train[3][train[1] != "historical"])
    assert not positives & set(test[3][test[1] != "historical"])
    assert "llama3" not in train[1]


def tune():
    train = load(["train"])
    val = load(["dev"])
    check(train, val)
    settings = [.25, 1, 4, 16]
    pred, _ = design(train, val, settings)
    g = val[1]
    trials = []
    for reg in settings:
        for w in (0, .25, .5, .75, 1):
            for style in (0, .05, .1, .2, .4):
                values = blend(pred, reg, w) + style * pred["style"]
                limit = np.quantile(values[g == "historical"], quantile, method="higher")
                rates = {k:float((values[g == k] > limit).mean())
                         for k in sorted(set(g) - {"historical"})}
                trials.append(dict(C=reg, char=w, style=style, rates=rates,
                                   objective=float(np.mean(list(rates.values())))))
    selected = max(trials, key=lambda t:t["objective"])
    print("Selected", selected, flush=True)
    save("selection", dict(selected=selected, counts=dict(Counter(g)), trials=trials))


def save(name, value, indent=2):
    (root / (name + ".json")).write_text(json.dumps(value, ensure_ascii=False,
        indent=indent, separators=(",", ":")) + "\n", encoding="utf8")


def independent(data, values, threshold):
    split, labels, docs = data[:3]
    results = {}
    for kind in ("historical", "llama3"):
        subset = (split == "blind") & (labels == kind)
        hits = subset & (values > threshold)
        results[kind] = dict(total=int(subset.sum()), hits=int(hits.sum()),
                             documents=len(set(docs[subset])), flagged=len(set(docs[hits])))
    return results


def final():
    selection = json.loads((root / "selection.json").read_text(encoding="utf8"))["selected"]
    reg, w = selection["C"], selection["char"]
    train = load(["train", "dev", "refit"])
    keep = np.ones(len(train[0]), dtype=bool)
    for k in set(train[2][train[0] == "dev"]):
        idx = np.flatnonzero((train[2] == k) & (train[1] == "historical"))
        if len(idx) > 40:
            keep[idx] = False
            keep[idx[np.linspace(0, len(idx)-1, 40, dtype=int)]] = True
    train = [a[keep] for a in train]
    data = load(["cal", "test", "fresh", "blind"])
    check(train, data)
    pred, weights = design(train, data, [reg], export=True)
    values = blend(pred, reg, w) + selection["style"] * pred["style"]
    threshold = float(np.quantile(values[data[0] == "cal"], quantile, method="higher"))
    for part in weights:
        part["scale"] = {"char":w, "word":1-w, "style":selection["style"]}[part["mode"]]
    legacy = data[0] != "blind"
    result = summarize([a[legacy] for a in data], values[legacy], threshold)
    v3 = json.loads((root.parent / "v3/evaluation.json").read_text(encoding="utf8"))
    assert result["ai"]["total"] == v3["after"]["ai"]["total"] == 260
    report = dict(training=dict(Counter(train[1])), quantile=quantile, threshold=threshold,
                  previousTest=result, independent=independent(data, values, threshold),
                  independentV3=independent(data, data[4], v3["threshold"]))
    save("evaluation", report)
    print(report, flush=True)
    save("classifier", dict(components=[p for p in weights if p["scale"]], threshold=threshold), None)
    with open("lab/v4parity.jsonl", "w", encoding="utf8") as f:
        for i in range(len(values)):
            if data[1][i] != "historical" or i % 50 == 0 or abs(values[i]-threshold) < .001:
                print(json.dumps([data[3][i], float(values[i]), data[5][i].tolist()],
                                 ensure_ascii=False), file=f)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["dev", "final"])
    args = parser.parse_args()
    (tune if args.stage == "dev" else final)()
