import base64, csv, json, os, secrets, threading, time, webbrowser, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import lru_cache
from http.cookies import SimpleCookie

os.environ["HF_HUB_OFFLINE"] = "1"
from backend.model import encoder
from backend.retrieval import MODES, cross
from backend.answers import local, respond
from backend.engine import DEMO
from backend.routing.adaptive import choose
from backend import library

import hashlib, pymupdf
from backend.routing import router
from backend.services import memory, graph, pdf as pdf_viewer, contradictions

PORT = 8524
ORIGIN = f"http://127.0.0.1:{PORT}"
lock = threading.Lock()
sessions = {}
model = lru_cache(1)(encoder)
ranker = lru_cache(1)(cross)
llm = lru_cache(1)(local)


@lru_cache(1)
def demo():
    return library.build(
        [(n, v.encode()) for n, v in DEMO.items()], 125, 25, False, model()
    )


def report():
    with open("evaluation/results/summary.csv") as f:
        rows = list(csv.DictReader(f))
    with open("evaluation/results/adaptive_results.csv") as f:
        replay = list(csv.DictReader(f))
    rows.append(
        {
            "Method": "Adaptive replay",
            **{
                key: round(sum(float(r[key]) for r in replay) / len(replay), 4)
                for key in rows[0]
                if key != "Method"
            },
        }
    )
    with open("evaluation/results/learned_results.csv") as f:
        learned = list(csv.DictReader(f))
    rows.append(
        {
            "Method": "ML replay",
            **{
                key: round(sum(float(r[key]) for r in learned) / len(learned), 4)
                for key in rows[0]
                if key != "Method"
            },
        }
    )
    return rows


def api(s, d):
    op = d["op"]
    if op == "example":
        files = []
        for name, claim in [
            ("Lab access.pdf", "Visitors are allowed inside the lab."),
            ("Visitor notice.pdf", "Visitors are not allowed inside the lab."),
        ]:
            with pymupdf.open() as pdf:
                pg = pdf.new_page(width=540, height=660)
                pg.insert_text(
                    (44, 70),
                    "CONTEXT IQ     /     FICTIONAL SAMPLE",
                    fontsize=10,
                    color=(0.38, 0.22, 0.65),
                )
                pg.insert_text((44, 130), name[:-4], fontsize=26)
                pg.insert_text((44, 185), claim, fontsize=16)
                pg.insert_text(
                    (44, 225),
                    "All visitors must sign the attendance register.",
                    fontsize=13,
                )
                files.append(
                    dict(name=name, data=base64.b64encode(pdf.tobytes()).decode())
                )
        d.update(files=files, size=125, overlap=25, save=False)
        op = "upload"
    if op == "upload":
        docs = [
            (Path(f["name"]).name, base64.b64decode(f["data"], validate=True))
            for f in d["files"]
        ]
        if not docs or len(set(n for n, _ in docs)) != len(docs):
            raise ValueError("Use distinct filenames.")
        size = int(d["size"])
        if not 60 <= size <= 240:
            raise ValueError("Choose 60–240 words.")
        s["lib"] = library.build(docs, size, int(d["overlap"]), d["save"], model())
        s["pdf"] = {n: data for n, data in docs if n.lower().endswith(".pdf")}
        if d["save"]:
            folder = (
                library.ROOT
                / hashlib.sha256(
                    json.dumps(
                        [size, int(d["overlap"]), s["lib"].rows], ensure_ascii=False
                    ).encode()
                ).hexdigest()
            )
            for n, data in s["pdf"].items():
                (
                    folder / (hashlib.sha256(n.encode()).hexdigest() + ".original")
                ).write_bytes(data)
    if op in ("load", "remove"):
        p = next((p for p in library.saved() if p.name == d["id"]), None)
        if not p:
            raise ValueError("Library unavailable.")
        if op == "load":
            s["lib"] = library.load(p, model())[0]
            s["pdf"] = {}
            for n in set(r[0] for r in s["lib"].rows):
                file = p / (hashlib.sha256(n.encode()).hexdigest() + ".original")
                if file.exists():
                    s["pdf"][n] = file.read_bytes()
        else:
            memory.history(library.load(p, model())[0], "clear")
            library.forget(p)
    if op == "demo":
        s.pop("lib", None)
        s.pop("pdf", None)
    lib = s.get("lib") or demo()
    if op in ("info", "demo", "upload", "load", "remove"):
        counts = {}
        for n, page, body in lib.rows:
            counts[n] = counts.get(n, 0) + 1
        return dict(
            pdf=list(s.get("pdf", {})),
            history=memory.history(lib),
            files=list(counts.items()),
            demo="lib" not in s,
            saved=[(p.name, n) for p, n in library.saved().items()],
            stats=report(),
        )
    if op == "clear":
        return memory.history(lib, "clear")
    if op == "graph":
        return graph.graph(lib.rows)
    if op == "scan":
        return contradictions.scan(lib.rows, model(), d.get("q", ""))
    if op == "page":
        n, page, txt = d["row"]
        if n not in s.get("pdf", {}):
            raise ValueError("Re-upload the PDF to view its original pages.")
        return pdf_viewer.render_page(s["pdf"][n], int(d.get("page", page)), txt)
    if op == "preview":
        return [row for row in lib.rows if row[0] == d["name"]][:40]
    q = d["q"].strip()[:500]
    if not q:
        raise ValueError("Enter a question.")
    if op == "compare":
        data = []
        for method in MODES:
            hits, ms = lib.query(
                q, method, ranker() if method == MODES[-1] else None, 5
            )
            data.append(dict(method=method, ms=ms, rows=[h[0] for h in hits]))
        return data
    original = q
    q = memory.follow(q, d.get("last"))
    learned = d["method"] == "Learned"
    if learned:
        d["method"], quality = router.predict(q, model(), d["priority"])
    if d["method"] not in ["Adaptive", *MODES]:
        raise ValueError("Unknown method")
    method, why, hits, ms = choose(
        lib, q, d["priority"], d["method"], max(1, min(8, int(d["k"]))), ranker
    )
    if learned:
        why = (
            "ML router / "
            + d["priority"]
            + " / Predicted relevance before cost adjustment: "
            + ", ".join(f"{name} {v:.2f}" for name, v in zip(MODES, quality))
        )
        if not hits:
            method = "FAISS"
            hits, extra = lib.query(q, method, None, int(d["k"]))
            ms += extra
            why += ". No lexical hits. Used semantic fallback."
    mode = d["mode"]
    if mode not in ("Excerpts", "Local Qwen", "Gemini"):
        raise ValueError("Unknown model")
    if mode == "Gemini" and (
        not d["key"] or not d["mid"].replace("-", "").replace(".", "").isalnum()
    ):
        raise ValueError("Check the API key and model ID.")
    answer, tag = respond(
        original,
        hits,
        model(),
        mode,
        llm() if mode == "Local Qwen" else None,
        d.get("key", ""),
        d.get("mid", ""),
        context=q[: -len(original)].strip(),
    )
    flags = (
        contradictions.scan([h[0] for h in hits], model(), q)
        if len({h[0][0] for h in hits}) > 1
        else {"items": []}
    )
    if flags["items"]:
        answer = "The retrieved sources may disagree. Review both passages before drawing a conclusion."
        tag = "Conflict detected"
    result = dict(
        flags=flags["items"],
        q=original,
        search=q,
        method=method,
        why=why,
        hits=hits,
        ms=ms,
        answer=answer,
        tag=tag,
    )
    if d.get("remember"):
        memory.history(lib, turn=result)
    return result


FRONTEND = Path(__file__).resolve().parents[1] / "frontend"
STATIC = {"/": FRONTEND / "index.html"}
for asset in [*FRONTEND.glob("*.js"), *FRONTEND.glob("components/*.js"), *FRONTEND.glob("styles/*.css")]:
    STATIC["/" + asset.relative_to(FRONTEND).as_posix()] = asset


class Handler(BaseHTTPRequestHandler):
    def send(self, data, kind="application/json", status=200, cookie=None):
        self.send_response(status)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        )
        if cookie:
            self.send_header(
                "Set-Cookie",
                f"iqworkspace={cookie}; HttpOnly; SameSite=Strict; Path=/",
            )
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get("Host") != ORIGIN[7:]:
            return self.send_error(403)
        if self.path == "/health":
            return self.send(b"ok", "text/plain")
        asset = STATIC.get(self.path)
        if asset is None:
            return self.send_error(404)
        content_type = {".js": "text/javascript", ".html": "text/html", ".css": "text/css"}
        self.send(asset.read_bytes(), content_type[asset.suffix])

    def do_POST(self):
        if (
            self.path != "/api"
            or self.headers.get("Origin") != ORIGIN
            or self.headers.get("Host") != ORIGIN[7:]
            or self.headers.get("Content-Type") != "application/json"
        ):
            return self.send_error(403)
        length = int(self.headers.get("Content-Length", 0))
        if not 0 < length < 36000000:
            return self.send_error(413)
        data = self.rfile.read(length)
        cookie = SimpleCookie(self.headers.get("Cookie", "")).get("iqworkspace")
        sid = cookie.value if cookie else None
        with lock:
            for old in list(sessions):
                if time.time() - sessions[old]["time"] > 7200:
                    del sessions[old]
            if sid not in sessions:
                if len(sessions) >= 12:
                    sessions.pop(next(iter(sessions)))
                sid = secrets.token_urlsafe()
                sessions[sid] = {}
            s = sessions[sid]
            s["time"] = time.time()
            try:
                d = json.loads(data)
                if d["op"] != "info" and d.get("version") != s.get(
                    "version", "initial"
                ):
                    raise ValueError(
                        "Library changed or expired. Refresh before continuing."
                    )
                if d["op"] in ["ask", "compare", "preview"] and "version" not in s:
                    raise ValueError("Session expired. Refresh to reopen your library.")
                result = api(s, d)
                if "version" not in s or d["op"] in (
                    "upload",
                    "load",
                    "demo",
                    "example",
                ):
                    s["version"] = secrets.token_hex(8)
                self.send(
                    json.dumps(dict(data=result, version=s["version"])).encode(),
                    cookie=sid,
                )
            except ValueError as exc:
                self.send(json.dumps({"error": str(exc)[:200]}).encode(), status=400)
            except Exception:
                import traceback

                traceback.print_exc()
                self.send(
                    b'{"error":"Could not complete request. Check your model or file and try again."}',
                    status=500,
                )


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    if "--open" in sys.argv:
        webbrowser.open(ORIGIN)
    server.serve_forever()
