import re, json, csv
from pathlib import Path
import numpy as np
from backend.retrieval import MODES
from functools import lru_cache


def features(questions, model):
    v = np.stack(list(model.embed(questions)))
    extra = []
    for q in questions:
        words = q.split()
        extra.append(
            [
                min(len(words) / 25, 1),
                len(set(words)) / max(len(words), 1),
                bool(re.search(r"\d", q)),
                bool(re.search(r"\b[A-Z]{2,}", q)),
                bool(re.search(r"\b(no|not|never|without)\b", q, re.I)),
                bool(re.search(r"[-/]", q)),
                min(len(q) / 180, 1),
            ]
        )
    return np.column_stack([v, 0.35 * np.asarray(extra)])


@lru_cache(1)
def weights():
    return json.loads(Path("training/artifacts/router.json").read_text())


def predict(q, model, priority):
    w = weights()
    x = features([q], model)[0] - w["center"]
    quality = x @ np.asarray(w["coef"]) + w["mean"]
    penalty = {"Fast": 0.15, "Balanced": 0.025, "Thorough": 0}.get(priority, 0.025)
    utility = quality - penalty * np.log1p(np.array(w["cost"]) / 25)
    return MODES[int(utility.argmax())], quality.round(3).tolist()


def fit():
    from backend.model import encoder
    from training.train_routes import records, sample

    qs = {str(x["_id"]): x["text"] for x in records("queries")}
    data = dict(
        json.loads(l)
        for l in Path("benchmark/train_scores.jsonl").read_text().splitlines()
    )
    assert set(data) == set(sample())
    m = encoder()
    X = features([qs[q] for q in data], m)
    raw = np.asarray(list(data.values()))
    y = raw[:, :, :3] @ np.array([0.3, 0.3, 0.4])
    center = X.mean(0)
    X -= center
    # Dual ridge regression with four relevance targets, shared feature matrix.
    coef = X.T @ np.linalg.solve(X @ X.T + 2 * np.eye(len(X)), y - y.mean(0))
    w = dict(
        center=center.tolist(),
        coef=coef.tolist(),
        mean=y.mean(0).tolist(),
        cost=np.median(raw[:, :, 3], axis=0).tolist(),
        n=len(X),
    )
    Path("training/artifacts/router.json").write_text(json.dumps(w))
    weights.cache_clear()
    results = {}
    with open("evaluation/results/results.csv") as f:
        for row in csv.DictReader(f):
            results.setdefault(row["Query"], {})[row["Method"]] = row
    assert not set(results) & set(data)
    with open("evaluation/results/learned_results.csv", "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=row.keys())
        writer.writeheader()
        for q, r in results.items():
            method, _ = predict(qs[q], m, "Balanced")
            writer.writerow(r[method])
    import pandas as pd

    df = pd.read_csv("evaluation/results/learned_results.csv")
    print(df.Method.value_counts(), df.mean(numeric_only=True))


if __name__ == "__main__":
    fit()
