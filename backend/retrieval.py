import time, os, tempfile
from pathlib import Path
import numpy as np
import faiss
from rank_bm25 import BM25Plus
from backend.engine import tokens
from fastembed.rerank.cross_encoder import TextCrossEncoder

MODES = ["BM25+", "FAISS", "Hybrid", "Hybrid + reranker"]


def cross():
    return TextCrossEncoder(
        "Xenova/ms-marco-MiniLM-L-6-v2",
        cache_dir=str(Path("models").resolve()),
        threads=3,
    )


class Search:
    def __init__(self, rows, model, path=None):
        self.rows, self.model = rows, model
        self.bm = BM25Plus([tokens(r[2]) for r in rows], delta=0)
        if path and path.exists():
            self.index = faiss.read_index(str(path))
            if self.index.ntotal != len(rows):
                raise ValueError("Index size mismatch")
            return
        matrix = np.stack(
            list(model.embed([r[2] for r in rows], batch_size=16))
        ).astype("float32")
        faiss.normalize_L2(matrix)
        self.index = faiss.IndexFlatIP(matrix.shape[1])
        self.index.add(matrix)
        if path:
            path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
                f.write(faiss.serialize_index(self.index).tobytes())
            os.replace(f.name, path)

    def query(self, q, mode, ranker=None, k=5):
        start = time.perf_counter()
        lexical, dense, fused, reranked = {}, {}, {}, {}
        if mode != MODES[1]:
            vals = self.bm.get_scores(tokens(q))
            lexical = {
                int(i): float(vals[i]) for i in np.argsort(-vals)[:30] if vals[i] > 0
            }
        if mode != MODES[0]:
            vec = np.stack(list(self.model.embed([q]))).astype("float32")
            faiss.normalize_L2(vec)
            vals, ids = self.index.search(vec, min(30, len(self.rows)))
            dense = {int(i): float(v) for i, v in zip(ids[0], vals[0])}
        for ranking in [dense, lexical]:
            for rank, i in enumerate(ranking, 1):
                fused[i] = fused.get(i, 0) + 1 / (60 + rank)
        order = sorted(fused, key=fused.get, reverse=True)
        if mode == MODES[3]:
            pool = order[: max(k, 10)]
            reranked = dict(
                zip(pool, map(float, ranker.rerank(q, [self.rows[i][2] for i in pool])))
            )
            order = sorted(pool, key=reranked.get, reverse=True)
        hits = [
            (
                self.rows[i],
                dense.get(i, 0),
                lexical.get(i, 0),
                fused[i],
                reranked.get(i),
            )
            for i in order[:k]
        ]
        return hits, round((time.perf_counter() - start) * 1000, 2)
