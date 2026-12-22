import hashlib, json, re, sqlite3
from pathlib import Path
from contextlib import closing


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
