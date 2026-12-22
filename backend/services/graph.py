import math, re
from collections import Counter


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
