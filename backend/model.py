import os
from pathlib import Path

os.environ["HF_HUB_DISABLE_XET"] = "1"
from fastembed import TextEmbedding


def encoder():
    return TextEmbedding(
        "sentence-transformers/all-MiniLM-L6-v2",
        cache_dir=str(Path(__file__).resolve().parents[1] / "models"),
        threads=4,
    )


if __name__ == "__main__":
    print(next(encoder().embed(["ContextIQ"])).shape)
