import re
from backend.retrieval import MODES


def route(q, priority="Balanced"):
    if priority == "Fast":
        return MODES[1], "Speed preference uses a single vector search."
    if priority == "Thorough":
        return MODES[
            3
        ], "Thorough mode rescores up to ten candidates against your question."
    if re.search(r'["“].+?["”]|\b[A-Z]{2,}[- ]?\d+\b', q):
        return MODES[0], "A quoted term or identifier favors keyword matching."
    if (
        re.search(
            r"\b(compare|versus|contradict\w*|evidence|differences?|conflict\w*)\b",
            q,
            re.I,
        )
        or len(q.split()) >= 18
    ):
        return (
            MODES[3],
            "A comparison, evidence request or long query benefits from a second ranking pass.",
        )
    if re.search(r"\d|\b[A-Z]{2,}\b", q) or len(q.split()) >= 8:
        return MODES[
            2
        ], "Combining exact terms and semantic similarity for a detailed question."
    return MODES[1], "A short natural-language question uses semantic search."


def choose(lib, q, priority, mode, k, ce):
    method, reason = (
        route(q, priority)
        if mode == "Adaptive"
        else (mode, "You selected this method.")
    )
    hits, ms = lib.query(q, method, ce() if method == MODES[3] else None, k)
    if not hits and mode == "Adaptive":
        method = MODES[1]
        hits, extra = lib.query(q, method, None, k)
        ms += extra
        reason = "No keyword matches. Switched to semantic search."
    return method, reason, hits, round(ms, 2)


if __name__ == "__main__":
    import pandas as pd
    import json
    from pathlib import Path

    queries = {
        str(x["_id"]): x["text"]
        for x in map(
            json.loads,
            Path("benchmark/scifact/queries.jsonl")
            .read_text(encoding="utf8")
            .splitlines(),
        )
    }
    table = pd.read_csv("evaluation/results/results.csv", dtype={"Query": str})
    selected = table[
        table.apply(lambda r: route(queries[r.Query])[0] == r.Method, axis=1)
    ]
    assert len(selected) == table.Query.nunique()
    selected.to_csv("evaluation/results/adaptive_results.csv", index=False)
    print(selected.Method.value_counts(), selected.mean(numeric_only=True))
