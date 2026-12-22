# ContextIQ

[**Launch the live browser demo**](https://vanshikar19.github.io/ContextIQ/) · [Install the Python edition](#quick-start)

**Local document search with adaptive retrieval, cited answers and cross-document contradiction checks.**

ContextIQ lets you ask a question across PDFs, compare how four search methods rank the evidence, and inspect the original pages. When two passages appear to disagree, the app shows the competing claims and their sources so you can check the wording yourself.

The default pipeline runs on CPU. After the initial model download, local inference works without an API key or an internet connection.

## Browser edition

The [GitHub Pages app](https://vanshikar19.github.io/ContextIQ/) ranks documents on your device and uses hosted Gemini for answers. Try a sample question or add a text-based PDF. The default search uses BM25+ to find matching evidence. You can also compare TF-IDF and hybrid rankings, browse the keyword graph, inspect PDF pages and pin evidence. Opt-in history and saved libraries use IndexedDB in the current browser.

The browser edition uses wording and number differences to flag possible conflicts. MiniLM and Learned modes optionally fetch Transformers.js and MiniLM weights on first use. They fall back to keyword fusion if unavailable. Learned routing uses browser equivalents for the local retrieval strategies. The benchmark table below measures the Python implementation only.

### Hosted Gemini answers

The public site sends questions, follow-up context and up to five matching passages through a Cloudflare Worker to Google. Avoid confidential documents. If Gemini is unavailable or lacks citations, the app keeps the evidence visible and reports the issue. Visitors never need a key.

Deploy from the repository root with `npx wrangler deploy --config worker/wrangler.toml`. Store `GEMINI_API_KEY` as a Cloudflare Worker secret. Build the Pages site with `--worker https://contextiq-gemini.YOUR-SUBDOMAIN.workers.dev` using your actual subdomain. Update the permitted origin in `worker/index.mjs` for other sites. The Worker limits requests per Cloudflare location to five per visitor IP and fifteen overall per minute. These limits and browser origin checks do not guarantee a spending cap. Set quotas in the Google project.

Run `node --test tests/hosted.test.mjs` for simulated integration tests.

### Standalone browser builds without --worker

Excerpts are the default. Choose **Use Gemini**, paste your own [Google AI Studio key](https://aistudio.google.com/apikey) and select **Check key and enable Gemini**. The browser requests the available models from Google and selects a supported Flash model. Each eligible question sends the question, any follow-up search context and retrieved passage text to Google. Your quota and billing apply. No matching passages or a detected conflict keeps the answer local. If generation fails or the response lacks valid citation numbers, the app shows the browser result.

Select **Gemini on → Disconnect and remove key** or reload the tab to return to excerpts. ContextIQ keeps the key in page memory, never in the repository, URL, saved chat history or browser storage. Browser-side credentials are accessible to the browser and potentially extensions. Use a restricted key on a trusted device. Avoid confidential content and do not put a shared key in client code. Saved answers can contain document text.

Run `node --test tests/gemini.test.cjs` for the simulated API tests. They require no key.

For local Qwen generation, FAISS, neural reranking and bidirectional NLI, install the Python edition.

## Try the two-minute demo

1. Open **Library → Try conflicting sample PDFs**.
2. Ask **Are visitors allowed inside the lab?**
3. Review the conflicting statements. Choose **View original** to inspect the highlighted text.
4. Open **Knowledge graph** and select **visitors** to see both documents.
5. Choose **Compare rankings** below the answer to inspect which passages each method retrieved.

The example documents are fictional and generated locally. To use your own material, select **Add files** and upload searchable PDFs, Markdown or UTF-8 text files. The upload limit is 24 MB per batch. Image-only PDFs require OCR first.

## Quick start

The project was tested on Windows with Python 3.12 and [uv](https://docs.astral.sh/uv/). Run these commands in PowerShell from the repository root.

```powershell
uv venv .venv --python 3.12
uv pip install -r requirements.txt --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu
.\.venv\Scripts\python.exe -m scripts.setup_models
.\.venv\Scripts\python.exe -m scripts.setup_research
.\.venv\Scripts\python.exe -m backend.server --open
```

The two setup scripts download pretrained model weights and the SciFact evaluation data from Hugging Face. The trained routing weights in [router.json](training/artifacts/router.json) are included. Training is optional.

Open [localhost on port 8524](http://127.0.0.1:8524/). On later runs, double-click **Start ContextIQ.cmd** or run the last command again. Keep the terminal open while using the app.

## How it works

```mermaid
flowchart TD
    D[Documents] --> P[Page-aware passages]
    P --> B[BM25+ index]
    P --> F[MiniLM and FAISS]
    Q[Question and optional previous turn] --> R[Learned router or manual choice]
    R --> S[Select retrieval strategy]
    B --> S
    F --> S
    S --> E[Ranked evidence]
    E --> C[Cross-document NLI]
    E --> A[Local Qwen or direct excerpts]
    C --> V{Potential conflict?}
    A --> V
    V -->|Yes| W[Show both claims]
    V -->|No| T[Answer with citations]
    W --> H[Original PDF pages]
    T --> H
```

### Retrieval and routing

- **BM25+** ranks lexical matches. **FAISS** searches normalized 384-dimensional MiniLM embeddings by inner product.
- **Hybrid** fuses the top 30 results from each method using reciprocal rank fusion with a constant of 60. **Hybrid + reranker** applies an MS MARCO cross-encoder to the first ten candidates.
- **Learned** uses multi-output ridge regression to estimate the relevance of all four methods. It combines an embedding with seven query features and penalizes methods with high median training latency. Fast, Balanced and Thorough change the penalty. The predictions are estimates, not probabilities.
- **Adaptive** uses explicit rules for query length, identifiers and comparison terms. You can also select a method manually.

### Evidence and memory

| Tool | Behavior |
|---|---|
| Contradiction checks | MiniLM2 NLI tests both directions of a sentence pair. A flag requires both contradiction scores to reach 0.70. |
| Knowledge graph | Connects up to 24 documents through their five highest-ranked terms. A link shows term occurrence. |
| PDF reader | Shows the original page alongside the answer and highlights matching text when alignment succeeds. |
| Conversation history | Uses the preceding question to retrieve context for simple follow-ups. The current question guides sentence selection. |
| Evidence board | Pins passages in the current tab and exports them with filenames and page numbers as Markdown. |

## Retrieval experiment

The evaluation uses [BEIR SciFact](https://huggingface.co/datasets/BeIR/scifact) and [relevance labels](https://huggingface.co/datasets/BeIR/scifact-qrels). The corpus contains 5,183 scientific documents. Each title and abstract is indexed as a single record. This measures retrieval independently of PDF parsing and answer generation.

Training used 160 sampled training queries with seed 17, excluding test IDs. The regression target combines 30% Recall@5, 30% reciprocal rank at five and 40% nDCG@5. The evaluation used 100 held-out test queries sampled with seed 42.

| Method | Recall@5 | MRR@5 | nDCG@5 | Mean retrieval time |
|---|---:|---:|---:|---:|
| BM25+ | 0.7678 | 0.6723 | 0.6885 | 31.01 ms |
| FAISS | 0.8135 | 0.6760 | 0.7073 | **7.33 ms** |
| Hybrid | 0.8085 | 0.6937 | 0.7225 | 38.99 ms |
| Hybrid + reranker | 0.8093 | **0.7093** | **0.7229** | 891.91 ms |
| Adaptive rules, replay | **0.8143** | 0.6962 | 0.7202 | 166.14 ms |
| Learned router, replay | 0.7943 | 0.6768 | 0.6996 | 92.13 ms |

**What the experiment showed.** The learned policy selected faster methods on average than the rules and lost two percentage points of recall. FAISS alone was faster and achieved higher recall than the learned policy on this sample. Reranking gave the best first-relevant-result ranking, at the highest latency.

Both policy rows reuse previously recorded rankings and timings for the selected methods. They exclude router inference, fallback, generation, contradiction checks and indexing. Times vary by hardware. These numbers do not measure answer accuracy or prove generalization to other collections.

[Per-query measurements](evaluation/results/results.csv) · [Rules replay](evaluation/results/adaptive_results.csv) · [Learned replay](evaluation/results/learned_results.csv) · [Sample answer checks](evaluation/results/answer_checks.csv)

## Tests and reproduction

After setup, run the following commands from the repository root. Benchmark commands regenerate the corresponding CSV files. Training also replaces the local router weights.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests
.\.venv\Scripts\python.exe -m evaluation.checks
.\.venv\Scripts\python.exe -m evaluation.bench
.\.venv\Scripts\python.exe -m backend.routing.adaptive
.\.venv\Scripts\python.exe -m training.train_routes
```

The tests cover conflicting and equivalent statements, contextual follow-ups, PDF highlighting, graph terms, saved libraries and isolated conversation history. The benchmark caches vectors in `benchmark/scifact/docs.faiss`. Rebuild this cache when changing the corpus or encoder.

## Privacy and limitations

- The server binds to loopback for personal use. Saved libraries and conversations are unencrypted and accessible to local users with file access.
- **Save library** retains original PDFs, extracted passages and indexes. **Settings → Save new questions** stores questions, answers and evidence in SQLite. The latest 50 saved turns per library appear on reload. **New chat** resets active context. **Clear history** deletes saved turns for that library.
- The hosted site sends the question and retrieved passages to Google through Cloudflare. Check usage charges and document permissions before enabling it.
- NLI scans at most 350 eligible sentences and 12 similar cross-document pairs per scan. Dates, negation and differences in scope can cause mistakes. Check both sources before interpreting a flag.
- The local generator uses a short evidence selection. It can miss multi-document context. Citation numbers and word-overlap checks cannot guarantee factual support.

## Project structure

```text
ContextIQ/
├── frontend/
│   ├── components/     Chat, library, evidence board, PDF viewer, graph and NLI panels
│   ├── styles/         Layout and responsive styles
│   ├── index.html      Page shell
│   └── main.js         Startup
├── backend/
│   ├── routing/        Learned router and rules
│   ├── services/       Contradiction detection, graph, PDF rendering and memory
│   └── server.py       Local HTTP server and API
├── training/
│   ├── artifacts/      Trained router weights
│   └── train_routes.py Training pipeline
├── evaluation/
│   ├── results/        Benchmark and answer-check CSV files
│   ├── bench.py        Retrieval evaluation
│   └── checks.py       Sample answer checks
├── web/                Browser search engine and static Pages build
├── scripts/            Model and dataset setup
└── tests/              Regression tests
```

Run all commands from the repository root. The local `models/`, `libraries/` and `benchmark/` directories are created at runtime or during setup and excluded from version control.

Pretrained models include [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), [MS MARCO MiniLM](https://huggingface.co/Xenova/ms-marco-MiniLM-L-6-v2), [NLI MiniLM2](https://huggingface.co/cross-encoder/nli-MiniLM2-L6-H768) and [Qwen2.5 0.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF). Their weights are downloaded separately and remain subject to their respective licenses.


## Build the static demo

With Python dependencies installed and Node.js available, run the commands below from the project root. The build uses only the frontend, public metrics, router weights, generated fictional examples, PDF.js and browser search code. Publish only the contents of the resulting site directory. GitHub Pages serves the root of the separate `gh-pages` branch.

```powershell
npm install --prefix build/deps --ignore-scripts pdfjs-dist@5.4.624
.\.venv\Scripts\python.exe -m web.build build/site build/deps/node_modules
.\.venv\Scripts\python.exe -m http.server 8080 --bind 127.0.0.1 --directory build/site
```
