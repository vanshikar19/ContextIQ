from contextlib import closing
import json, re, sqlite3, base64, hashlib, math
from collections import Counter
from pathlib import Path
from functools import lru_cache
import numpy as np
import pymupdf


@lru_cache(1)
def nli():
    import onnxruntime as ort
    from tokenizers import Tokenizer

    opt = ort.SessionOptions()
    opt.intra_op_num_threads = 3
    runtime = ort.InferenceSession(
        "models/nli/onnx/model_quint8_avx2.onnx",
        opt,
        providers=["CPUExecutionProvider"],
    )
    tok = Tokenizer.from_file("models/nli/tokenizer.json")
    tok.enable_truncation(max_length=320)
    tok.enable_padding(pad_id=1, pad_token="<pad>")
    return runtime, tok


def inference(pairs):
    if not pairs:
        return []
    runtime, tok = nli()

    def normalize(t):
        t = re.sub(r"\bnoon\b", "12 pm", t, flags=re.I)
        t = re.sub(r"\bmidnight\b", "12 am", t, flags=re.I)
        return re.sub(
            r"\b(\d{1,2})(?::00)?\s*(am|pm)\b",
            lambda m: m[1] + " " + m[2].lower(),
            t,
            flags=re.I,
        )

    batch = tok.encode_batch([(normalize(a), normalize(b)) for a, b in pairs])
    feed = {
        i.name: np.array(
            [
                getattr(
                    e,
                    {
                        "input_ids": "ids",
                        "attention_mask": "attention_mask",
                        "token_type_ids": "type_ids",
                    }[i.name],
                )
                for e in batch
            ],
            dtype=np.int64,
        )
        for i in runtime.get_inputs()
    }
    logits = runtime.run(None, feed)[0]
    vals = np.exp(logits - logits.max(axis=1, keepdims=True))
    return vals / vals.sum(axis=1, keepdims=True)


def scan(rows, model, q=""):
    sentences = []
    seen = set()
    for i, (name, page, txt) in enumerate(rows):
        for sentence in re.split(r"(?<=[.!?])\s+", txt):
            key = (name, sentence)
            if len(sentence.split()) >= 3 and key not in seen:
                sentences.append([i, name, page, sentence[:900]])
                seen.add(key)
            if len(sentences) >= 350:
                break
        if len(sentences) >= 350:
            break
    if not sentences:
        return dict(scanned=0, pairs=0, items=[])
    vectors = np.stack(
        list(model.embed([r[-1] for r in sentences] + ([q] if q else [])))
    )
    matrix = vectors[: len(sentences)] @ vectors[: len(sentences)].T
    pairs = []
    for i, a in enumerate(sentences):
        for j in range(i):
            if a[1] == sentences[j][1] or matrix[i, j] < 0.48:
                continue
            relevance = (
                (vectors[i] @ vectors[-1] + vectors[j] @ vectors[-1]) / 2 if q else 0
            )
            if q and relevance < 0.23:
                continue
            pairs.append((matrix[i, j] + relevance, i, j))
    pairs = sorted(pairs, reverse=True)[:12]
    out = []
    for start in range(0, len(pairs), 4):
        subset = pairs[start : start + 4]
        values = inference(
            [
                (sentences[x][-1], sentences[y][-1])
                for _, i, j in subset
                for x, y in [(i, j), (j, i)]
            ]
        )
        for k, (_, i, j) in enumerate(subset):
            score = float(min(values[2 * k][0], values[2 * k + 1][0]))
            if score >= 0.70:
                out.append(dict(a=sentences[i], b=sentences[j], score=round(score, 3)))
    return dict(
        scanned=len(sentences),
        pairs=len(pairs),
        items=sorted(out, key=lambda x: -x["score"]),
    )


def graph(rows):
    stop = set(
        "this that from with have their your they when should could will must into there such were then each only does which about also than these those been some other more where after what under over between before would using within through while shall".split()
    )
    docs = {}
    for n, p, t in rows:
        if n not in docs and len(docs) >= 24:
            continue
        docs.setdefault(n, Counter()).update(
            x for x in re.findall(r"[a-zA-Z][\w-]{3,}", t.lower()) if x not in stop
        )
    freq = Counter(w for c in docs.values() for w in c)
    return {
        n: sorted(
            c,
            key=lambda w: c[w] * (1 + math.log((len(docs) + 1) / freq[w])),
            reverse=True,
        )[:5]
        for n, c in docs.items()
    }


def identity(lib):
    return hashlib.sha256(json.dumps(lib.rows, ensure_ascii=False).encode()).hexdigest()


def history(lib, action="read", turn=None):
    path = Path("libraries")
    path.mkdir(exist_ok=True)
    key = identity(lib)
    with closing(sqlite3.connect(path / "history.sqlite")) as db, db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS turns (id INTEGER PRIMARY KEY, library TEXT, payload TEXT)"
        )
        if action == "clear":
            db.execute("DELETE FROM turns WHERE library=?", (key,))
        if turn:
            db.execute(
                "INSERT INTO turns(library,payload) VALUES(?,?)",
                (key, json.dumps(turn)),
            )
        return [
            json.loads(r[0])
            for r in db.execute(
                "SELECT payload FROM turns WHERE library=? ORDER BY id DESC LIMIT 50",
                (key,),
            )
        ][::-1]


def follow(q, last):
    if not last or not re.search(
        r"\b(it|its|they|them|their|that|this|those|there|he|she)\b|^(and|what about|how about|why\??$)",
        q,
        re.I,
    ):
        return q
    return last["q"][:200] + " " + q


def render_page(data, page, passage):
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        pg = doc[page - 1]
        rects = pg.search_for(passage)
        if not rects:
            words = passage.split()
            for i in range(0, len(words), 9):
                if len(words[i : i + 9]) >= 4:
                    rects.extend(pg.search_for(" ".join(words[i : i + 9])))
        for r in rects:
            pg.draw_rect(r, color=None, fill=(1, 0.75, 0.05), fill_opacity=0.32)
        pix = pg.get_pixmap(
            matrix=pymupdf.Matrix(
                min(2, 1800 / max(pg.rect.width, pg.rect.height)),
                min(2, 1800 / max(pg.rect.width, pg.rect.height)),
            )
        )
        return dict(
            image=base64.b64encode(pix.tobytes()).decode(),
            total=len(doc),
            found=bool(rects),
        )
