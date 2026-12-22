"""Check historical release gates and shared inference."""
from detect import combine, pool, root, score
import gzip
import json
import unittest


class Evaluation(unittest.TestCase):
    def test_pool(self):
        self.assertEqual(pool([-.1]), -.1)
        self.assertEqual(pool([.2, -.1]), .2)
        self.assertEqual(pool([.2, .2]), .2)
        self.assertAlmostEqual(pool([.2, .3, -.4]), .39)

    def test_history(self):
        report = json.loads((root/'evaluation.json').read_text())
        for group in ('historical', 'clean'):
            for year in ('2016', '2017', '2019', '2021'):
                row = report[group][year]
                self.assertGreater(row['total'], 1000)
                self.assertLess(100 * row['hits'], row['total'], (group, year))
        model = json.loads(gzip.decompress((root/'model.json.gz').read_bytes()))
        self.assertEqual(model['threshold'], report['threshold'])
        self.assertEqual(model['config'], report['config'])
        self.assertEqual(score('', model), model['bias'])

    def test_drafts(self):
        from data import tokens
        samples = json.loads(gzip.decompress((root/'synthetic.json.gz').read_bytes()))
        report = json.loads((root/'evaluation.json').read_text())
        model = json.loads(gzip.decompress((root/'model.json.gz').read_bytes()))
        for family, docs in samples.items():
            self.assertEqual(len(docs), 60)
            values = [[p for p in docs[k].splitlines() if len(tokens(p)) >= 30]
                      for k in sorted(docs)[40:]]
            flags = [combine(v, [score(p, model) for p in v], model['threshold'])[1] > model['threshold'] for v in values if v]
            self.assertEqual(dict(hits=sum(flags), total=len(flags)), report['drafts'][family]['v7'])


if __name__ == '__main__':
    unittest.main()
