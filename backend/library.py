import json, hashlib
from pathlib import Path
from backend.engine import chunks
from backend.retrieval import Search

ROOT = Path("libraries")


def build(docs, size, overlap, save, model):
    rows = []
    for name, content in docs:
        try:
            parts = list(chunks(name, content, size, overlap))
            if not parts or not any(r[2].strip() for r in parts):
                raise ValueError()
        except Exception as exc:
            raise ValueError(
                f"Cannot read {name}. Use unlocked PDFs with selectable text or UTF-8 files."
            ) from exc
        rows.extend(parts)
    payload = json.dumps([size, overlap, rows], ensure_ascii=False).encode()
    folder = ROOT / hashlib.sha256(payload).hexdigest()
    lib = Search(rows, model, folder / "vectors.faiss" if save else None)
    if save:
        (folder / "library.json").write_bytes(payload)
    return lib


def saved():
    return {
        p.parent: " + ".join(
            dict.fromkeys(r[0] for r in json.loads(p.read_bytes())[2])
        )[:55]
        + " · "
        + p.parent.name[:6]
        for p in ROOT.glob("*/library.json")
    }


def load(folder, model):
    size, overlap, rows = json.loads((folder / "library.json").read_bytes())
    return Search(rows, model, folder / "vectors.faiss"), size, overlap


def forget(folder):
    if folder in saved() and folder.resolve().parent == ROOT.resolve():
        for f in ("vectors.faiss", "library.json"):
            (folder / f).unlink(missing_ok=True)
        for file in folder.glob("*.original"):
            if len(file.stem)==64 and all(c in "0123456789abcdef" for c in file.stem):
                file.unlink()
        folder.rmdir()
