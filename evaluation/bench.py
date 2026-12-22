import csv, json, random, math
from pathlib import Path
import pandas as pd
from backend.model import encoder
from backend.retrieval import Search, MODES, cross


def metrics(ids, gold):
    ranks = [i for i, x in enumerate(ids[:5], 1) if x in gold]
    dcg = lambda rr: sum(1 / math.log2(i + 1) for i in rr)
    return (
        len(ranks) / len(gold),
        1 / ranks[0] if ranks else 0,
        dcg(ranks) / dcg(range(1, min(len(gold), 5) + 1)),
    )


def main():
    root = Path("benchmark/scifact")

    def data(name):
        return [
            json.loads(line)
            for line in (root / (name + ".jsonl"))
            .read_text(encoding="utf8")
            .splitlines()
        ]

    qs = {str(x["_id"]): x["text"] for x in data("queries")}
    rows = [(str(x["_id"]), 1, x["title"] + " " + x["text"]) for x in data("corpus")]
    gold = {}
    for q, d, s in list(csv.reader((root / "test.tsv").open(), delimiter="\t"))[1:]:
        if int(s) > 0:
            gold.setdefault(q, set()).add(d)
    rng = random.Random(42)
    selected = rng.sample(sorted(gold), 100)
    print(len(rows), len(gold), flush=True)
    engine = Search(rows, encoder(), root / "docs.faiss")
    ce = cross()
    for mode in MODES:
        engine.query("Warm up", mode, ce)
    out = []
    for i, q in enumerate(selected):
        for mode in rng.sample(MODES, 4):
            hits, ms = engine.query(qs[q], mode, ce)
            ids = [h[0][0] for h in hits]
            out.append(
                [
                    q,
                    mode,
                    *metrics(ids, gold[q]),
                    ms,
                    " ".join(ids),
                    " ".join(sorted(gold[q])),
                ]
            )
        if i % 10 == 0:
            print(i, flush=True)
    table = pd.DataFrame(
        out,
        columns=[
            "Query",
            "Method",
            "Recall@5",
            "MRR@5",
            "nDCG@5",
            "Mean ms",
            "Retrieved",
            "Relevant",
        ],
    )
    table.to_csv("evaluation/results/results.csv", index=False)
    summary = table.groupby("Method").mean(numeric_only=True).loc[MODES].round(4)
    print(summary)
    summary.to_csv("evaluation/results/summary.csv")


if __name__ == "__main__":
    main()
