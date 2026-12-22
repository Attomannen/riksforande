"""Protect historical false-flag thresholds and evaluate release artifacts offline."""
from classifier import ROOT, classify, read_weights
import json
import unittest


class Release(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = json.loads((ROOT/'evaluation.json').read_text())
        cls.model = read_weights()

    def test_history(self):
        for group in ('historical', 'clean'):
            for year in ('2014', '2015', '2016', '2017', '2019', '2021'):
                row = self.report[group][year]
                self.assertGreater(row['total'], 1000)
                self.assertLess(row['hits'] * 100, row['total'], (group, year, row))

    def test_short_human_text(self):
        row = self.report['human']
        self.assertLess(row['hits'] * 100, row['total'])

    def test_coverage(self):
        for name in ('llama3','llama8','qwen7','nemo12'):
            row = self.report['drafts'][name]
            self.assertGreater(row['total'], 20)
            self.assertLessEqual(row['hits'], row['total'])
            self.assertLessEqual(row['total'], row['held'])
            self.assertLessEqual(row['held'], row['generated'])
        self.assertGreaterEqual(sum(d['generated'] for d in self.report['drafts'].values()), 2000)
        self.assertEqual(self.report['mixed']['total'], 657)

    def test_inserted_passage(self):
        parts = ['Ett exempel.', 'Ett annat exempel.']
        m = dict(self.model, passage=1e4, document=1e4, local=-1e4)
        self.assertEqual(classify(parts, m)[1], 'passage')
        self.assertEqual(classify(parts[:1], m)[1], '')

    def test_routes(self):
        for k in ('passage', 'document', 'local'):
            self.assertEqual(self.report[k], self.model[k])
        for p, d, reason in [(1,1,''),(-1,1,'passage'),(1,-1,'document'),(-1,-1,'both')]:
            m = dict(self.model, passage=p*1e4, document=d*1e4, local=1e4)
            self.assertEqual(classify(['En svensk motion om skolan.'], m), (0,reason))


if __name__ == '__main__':
    unittest.main()
