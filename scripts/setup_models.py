from backend.model import encoder
from huggingface_hub import hf_hub_download
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil


def rerank():
    from fastembed.rerank.cross_encoder import TextCrossEncoder

    TextCrossEncoder(
        "Xenova/ms-marco-MiniLM-L-6-v2",
        cache_dir=str(Path("models").resolve()),
        threads=3,
    )


def llm():
    hf_hub_download(
        "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
        "qwen2.5-0.5b-instruct-q4_k_m.gguf",
        local_dir="models",
    )


def dataset():
    path = Path("benchmark/scifact")
    path.mkdir(parents=True, exist_ok=True)
    import pandas as pd

    for part in ["queries", "corpus"]:
        f = hf_hub_download(
            "BeIR/scifact",
            f"{part}/{part}-00000-of-00001.parquet",
            repo_type="dataset",
            cache_dir="benchmark/cache",
        )
        pd.read_parquet(f).to_json(
            path / (part + ".jsonl"), orient="records", lines=True
        )
    shutil.copyfile(
        hf_hub_download(
            "BeIR/scifact-qrels",
            "test.tsv",
            repo_type="dataset",
            cache_dir="benchmark/cache",
        ),
        path / "test.tsv",
    )


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        tasks = {f: pool.submit(f) for f in [rerank, llm, dataset, encoder]}
        for f, t in tasks.items():
            t.result()
