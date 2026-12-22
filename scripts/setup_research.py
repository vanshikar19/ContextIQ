import os, shutil

os.environ["HF_HUB_DISABLE_XET"] = "1"
from huggingface_hub import hf_hub_download
from pathlib import Path

Path("benchmark/scifact").mkdir(exist_ok=True, parents=True)
shutil.copy(
    hf_hub_download(
        "BeIR/scifact-qrels",
        "train.tsv",
        repo_type="dataset",
        cache_dir="benchmark/cache",
    ),
    "benchmark/scifact/train.tsv",
)
for name in ["config.json", "tokenizer.json", "onnx/model_quint8_avx2.onnx"]:
    hf_hub_download("cross-encoder/nli-MiniLM2-L6-H768", name, local_dir="models/nli")
