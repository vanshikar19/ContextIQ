from pathlib import Path
import json, random, csv
from backend.model import encoder
from backend.retrieval import Search, MODES, cross
from evaluation.bench import metrics

root = Path("benchmark/scifact")


def records(name):
    return [
        json.loads(line)
        for line in (root / (name + ".jsonl")).read_text(encoding="utf8").splitlines()
    ]


def sample():
    gold = {}
    for q, d, s in list(csv.reader((root / "train.tsv").open(), delimiter="\t"))[1:]:
        if int(s) > 0:
            gold.setdefault(q, set()).add(d)
    test = {
        line.split("\t")[0] for line in (root / "test.tsv").read_text().splitlines()
    }
    ids = random.Random(17).sample(sorted(set(gold) - test), 160)
    return {q: gold[q] for q in ids}


if __name__ == "__main__":
    qs = {str(x["_id"]): x["text"] for x in records("queries")}
    rows = [(str(x["_id"]), 1, x["title"] + " " + x["text"]) for x in records("corpus")]
    lib = Search(rows, encoder(), root / "docs.faiss")
    ce = cross()
    with open("benchmark/train_scores.jsonl", "w") as f:
        for i, (qid, gold) in enumerate(sample().items()):
            scores = []
            for method in MODES:
                hits, ms = lib.query(qs[qid], method, ce)
                scores.append([*metrics([h[0][0] for h in hits], gold), ms])
            print(json.dumps([qid, scores]), file=f, flush=True)
            if i % 20 == 0:
                print(i, flush=True)
    from backend.routing import router

    router.fit()
