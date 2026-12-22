"""Build an isolated, static Pages site. Run from the repository root."""

import argparse, json, re, shutil
from pathlib import Path
from backend.server import report, api
from backend.engine import DEMO

parser = argparse.ArgumentParser()
parser.add_argument("destination", type=Path)
parser.add_argument("modules", type=Path)
args = parser.parse_args()
dest = args.destination
dest.mkdir(parents=True, exist_ok=True)
shutil.copytree("frontend", dest, dirs_exist_ok=True)
(dest / ".nojekyll").touch()
for name in ["pdf.min.mjs", "pdf.worker.min.mjs"]:
    shutil.copyfile(args.modules / "pdfjs-dist/build" / name, dest / name)
shutil.copyfile(args.modules / "pdfjs-dist/LICENSE", dest / "PDFJS-LICENSE.txt")
shutil.copyfile("web/browser.js", dest / "browser.js")
shutil.copyfile("training/artifacts/router.json", dest / "router.json")
state = {}
api(state, {"op": "example"})
for name, content in state["pdf"].items():
    (dest / name).write_bytes(content)
(dest / "samples.js").write_text(
    "const samples="
    + json.dumps({"docs": DEMO, "pdf": list(state["pdf"]), "stats": report()})
    + ";",
    encoding="utf8",
)


def update(name, fn):
    p = dest / name
    p.write_text(fn(p.read_text(encoding="utf8")), encoding="utf8")


def html(s):
    s = s.replace('src="/', 'src="./').replace('href="/', 'href="./')
    s = s.replace(
        '<script defer src="./main.js">',
        '<script defer src="./samples.js"></script><script defer src="./browser.js?v=2"></script><script defer src="./main.js">',
    )
    s = re.sub(
        r'(<select id="method".*?>).*?</select>',
        r"\1<option>BM25+</option><option>TF-IDF</option><option>Hybrid</option><option>MiniLM</option><option>Learned</option></select>",
        s,
        flags=re.S,
    )
    s = re.sub(
        r"<label>Answer engine.*?<label>Sources per answer",
        """<select id="mode" hidden><option>Excerpts</option></select>
      <div id="cloud" hidden></div>
      <p>Browser edition · Answers quote the original text. MiniLM and Learned download a model from Hugging Face and a runtime from jsDelivr on first use. Your files stay in the browser.</p>
      <p>For local Qwen generation, full neural contradiction checks and FAISS, <a href="https://github.com/vanshikar19/ContextIQ#quick-start" target="_blank" rel="noopener">run the Python edition</a>.</p>
      <label>Sources per answer""",
        s,
        flags=re.S,
    )
    return (
        s.replace("Local Qwen", "Excerpts")
        .replace("locally in SQLite", "in this browser")
        .replace("on this PC", "in this browser")
        .replace("and vectors", "and settings")
        .replace(
            "Ask across your documents. Follow the evidence.",
            "Search your files in this browser. Answers cite the original text.",
        )
        .replace(
            '<div class="grow"></div>',
            '<div class="grow"></div><a class="repo" href="https://github.com/vanshikar19/ContextIQ" target="_blank" rel="noopener">GitHub ↗</a>',
            1,
        )
        .replace("Routing priority", "Learned routing priority")
        .replace("Up to 24", "Up to 24")
    )


update("index.html", html)
update(
    "styles/main.css",
    lambda s: (
        s
        + "\na{color:#ccbaff}.repo{text-decoration:none;font-size:13px;margin:0 7px} @media(max-width:490px){.repo{display:none}}"
    ),
)
update(
    "core.js",
    lambda s: (
        s[: s.index("    let r = await fetch")]
        + """    const result=await browserApi(op,body);
    toast("");
    return result;
"""
        + s[s.index("  } catch (e)") :]
    ),
)
update(
    "navigation.js",
    lambda s: s.replace("Local engine · Ready", "Browser edition · Ready"),
)
update(
    "components/library.js",
    lambda s: s.replace("Saved on this PC", "Saved in this browser"),
)
update(
    "components/benchmarks.js",
    lambda s: s.replace("Retrieval benchmarks", "Python edition benchmarks"),
)
update(
    "components/contradictions.js",
    lambda s: (
        s.replace(
            "MiniLM NLI scores both directions. The lower score must reach 70%. Review dates, definitions and scope yourself. Up to 350 sentences and 12 similar pairs per scan.",
            "Browser checks flag similar statements with opposite wording or different numbers. Review the context. Up to 350 sentences per scan.",
        )
        .replace("model score", "word overlap")
        .replace("in both directions", "across files")
    ),
)
update(
    "components/evidence.js",
    lambda s: s.replace("four search methods", "three browser methods").replace(
        "of 4 methods", "of 3 methods"
    ),
)
update(
    "components/chat.js",
    lambda s: s.replace(
        'if (t.method !== "BM25+")', 'if (t.method !== "BM25+")'
    ).replace(
        'if (t.method !== "FAISS")', 'if (["BM25+","Hybrid"].includes(t.method))'
    ),
)
