const $ = (id) => document.getElementById(id),
  all = (s) => [...document.querySelectorAll(s)];
const paths = {
  plus: "M12 4v16M4 12h16",
  chat: "M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 4V6q0-2 2-2Z M8 9h8M8 13h5",
  book: "M4 4v16M9 4v16M14 5l6 14",
  pin: "M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5Z",
  chart: "M4 20V9M12 20V3M20 20v-7",
  gear: "M4 6h5m4 0h7M4 17h10m4 0h2M9 4h4v4H9ZM14 15h4v4h-4Z",
  layers: "M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5",
  menu: "M3 6h18M3 12h18M3 18h18",
  upload: "M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5",
  down: "M6 9l6 6 6-6",
  up: "M12 20V4M5 11l7-7 7 7",
  spark: "M10 3Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3ZM19 2v6M16 5h6",
  wave: "M2 10v4M7 5v14M12 8v8M17 3v18M22 10v4",
  arrow: "M5 19 19 5M7 5h12v12",
  plane: "M2 10 22 2l-7 20-4-9ZM11 13 22 2",
  laptop: "M4 5h16v12H4ZM2 20h20",
  cap: "M2 9l10-5 10 5-10 5ZM6 11v6q6 5 12 0v-6M22 9v8",
};
function icons() {
  all("i[data-icon]").forEach((i) => {
    i.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      paths[i.dataset.icon] +
      '"/></svg>';
    delete i.dataset.icon;
  });
}
icons();
const el = (p, t, text, cls) => {
  const e = document.createElement(t);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  p.append(e);
  return e;
};
const btn = (p, text, fn, cls) => {
  const e = el(p, "button", text, cls);
  e.onclick = fn;
  return e;
};
let previous = null,
  info,
  version,
  turns = [],
  pins = [],
  page = "chat",
  busy = false,
  timer;
function toast(msg) {
  clearTimeout(timer);
  $("toast").hidden = !msg;
  $("toast").textContent = msg;
  if (msg) timer = setTimeout(() => toast(""), 4000);
}
async function api(op, body = {}, msg = "Working…") {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  $("toast").hidden = false;
  $("toast").textContent = msg;
  $("submit").disabled = true;
  try {
    let r = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, version, ...body }),
    });
    let result = await r.json();
    if (!r.ok) throw Error(result.error);
    version = result.version;
    toast("");
    return result.data;
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
    $("submit").disabled = false;
  }
}
function status() {
  $("model").textContent = $("mode").value;
  $("cloud").hidden = $("mode").value !== "Gemini";
  $("status").textContent =
    $("mode").value === "Gemini"
      ? "Google Gemini · Cloud"
      : "Local engine · Ready";
}
$("mode").onchange = status;
function settings() {
  $("options").showModal();
}
$("model").onclick = $("settings").onclick = settings;
$("upload").onclick = $("attach").onclick = () => $("add").showModal();
all(".close").forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("menu").onclick = () =>
  document.querySelector("aside").classList.toggle("open");
document.querySelector("main").addEventListener("click", (e) => {
  if (!e.target.closest("#menu"))
    document.querySelector("aside").classList.remove("open");
});
function historyList() {
  $("history").replaceChildren();
  if (!turns.length) el($("history"), "p", "No questions yet");
  turns
    .slice()
    .reverse()
    .forEach((t, i) =>
      btn($("history"), t.q, () => {
        if (busy) return;
        show("chat");
        $("turns").replaceChildren();
        $("hero").hidden = true;
        $("suggestions").style.display = "none";
        previous = t;
        $("query").value = "";
        render(t, turns.length - 1 - i);
      }),
    );
}
function show(name) {
  if (busy) return;
  page = name;
  document.querySelector("aside").classList.remove("open");
  all("nav button").forEach((b) =>
    b.classList.toggle("active", b.dataset.page === name),
  );
  $("chat").hidden = name !== "chat";
  $("page").hidden = name === "chat";
  const p = $("page");
  p.replaceChildren();
  if (name === "docs") docs(p);
  if (name === "pins") board(p);
  if (name === "map") mapView(p);
  if (name === "scan") scanView(p);
  if (name === "stats") stats(p);
  if (name === "chat") draw();
  window.scrollTo(0, 0);
}
all("nav button").forEach(
  (b) => (b.onclick = () => info && show(b.dataset.page)),
);
$("collection").onclick = () => info && show("docs");
function fresh() {
  if (busy) return;
  previous = null;
  $("turns").replaceChildren();
  $("hero").hidden = false;
  $("suggestions").hidden = false;
  $("suggestions").style.display = "";
  $("query").value = "";
  show("chat");
  $("query").focus({ preventScroll: true });
}
$("new").onclick = fresh;
document.addEventListener("keydown", (e) => {
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "k" &&
    !document.querySelector("dialog[open]")
  ) {
    e.preventDefault();
    fresh();
  }
});
async function refresh(op = "info", body = {}) {
  const data = await api(op, body, "Preparing library…");
  if (!data) return;
  info = data;
  status();
  $("qty").textContent = data.files.length;
  $("title").textContent = data.demo
    ? "Sample library"
    : data.files.length === 1
      ? data.files[0][0]
      : data.files.length + " documents";
  if (op === "remove") {
    turns = data.history;
    historyList();
    show("docs");
    return;
  }
  turns = data.history || [];
  historyList();
  fresh();
  $("query").blur();
  window.scrollTo(0, 0);
  const suggestions = $("suggestions");
  suggestions.replaceChildren();
  if (data.demo) {
    [
      ["plane", "When are expense reports due?"],
      ["laptop", "How long can I borrow a laptop?"],
      ["cap", "What is the learning budget?"],
    ].forEach(([icon, q]) => {
      let b = btn(suggestions, "", () => ask(q), "card");
      el(b, "i").dataset.icon = icon;
      el(b, "i").dataset.icon = "arrow";
      el(b, "div", q);
      b.onpointermove = (e) => {
        const r = b.getBoundingClientRect();
        b.style.setProperty("--x", e.clientX - r.left + "px");
        b.style.setProperty("--y", e.clientY - r.top + "px");
      };
    });
    icons();
  } else
    data.files
      .slice(0, 3)
      .forEach(([n]) => btn(suggestions, n, () => preview(n), "card"));
}
const read = (f) =>
  new Promise((ok, no) => {
    let r = new FileReader();
    r.onload = () => ok({ name: f.name, data: r.result.split(",")[1] });
    r.onerror = no;
    r.readAsDataURL(f);
  });
$("index").onclick = async () => {
  const files = [...$("files").files];
  if (!files.length || files.reduce((s, f) => s + f.size, 0) > 24 * 1024 * 1024)
    return alert("Select files up to 24 MB total.");
  if (!["size", "overlap"].every((id) => $(id).reportValidity() && $(id).value))
    return;
  $("add").close();
  await refresh("upload", {
    files: await Promise.all(files.map(read)),
    size: $("size").value,
    overlap: $("overlap").value,
    save: $("save").checked,
  });
};
function detail(title) {
  let p = $("content");
  p.replaceChildren();
  el(p, "h2", title);
  $("detail").showModal();
  return p;
}
async function preview(name) {
  let rows = await api("preview", { name });
  if (rows) {
    if (info.pdf.includes(name) && rows.length)
      return viewer(rows[0], "Document preview");
    let p = detail(name);
    el(p, "p", "Preview · Up to 40 passages");
    rows.forEach((r) => {
      el(p, "b", "Page " + r[1]);
      el(p, "div", r[2], "copy");
    });
  }
}
function docs(p) {
  el(p, "h2", "Library");
  btn(p, "Try conflicting sample PDFs", () => refresh("example"), "primary");
  el(p, "p", "Select a document to preview indexed passages.");
  info.files.forEach(([name, count]) =>
    btn(p, name + " · " + count + " passages", () => preview(name), "box wide"),
  );
  if (!info.demo)
    btn(p, "Switch to sample library", () => refresh("demo"), "outline");
  el(p, "h3", "Saved on this PC");
  if (!info.saved.length)
    el(
      p,
      "p",
      "Choose Save when adding documents to keep them between sessions.",
    );
  info.saved.forEach(([id, n]) => {
    let row = el(p, "div", null, "flex");
    btn(row, n, () => refresh("load", { id }), "wide");
    btn(
      row,
      "Delete",
      () =>
        confirm("Delete the saved copy of " + n + "?") &&
        refresh("remove", { id }),
    );
  });
}
function stats(p) {
  el(p, "h2", "Retrieval benchmarks");
  el(
    p,
    "p",
    "SciFact · 100 questions across 5,183 scientific documents. Scores cover the first five results.",
  );
  let table = el(el(p, "div", null, "scroll"), "table"),
    head = el(table, "tr");
  Object.keys(info.stats[0]).forEach((key) => el(head, "th", key));
  info.stats.forEach((r) => {
    let tr = el(table, "tr");
    Object.entries(r).forEach(([key, x]) => {
      let td = el(
        tr,
        "td",
        key === "Method" ? x : Number(x).toFixed(key === "Mean ms" ? 1 : 4),
      );
      if (key !== "Method")
        el(td, "div", "", "bar").style.width =
          (key === "Mean ms" ? x / 10 : x * 100) + "%";
    });
  });
  el(p, "h3", "How to read the replay");
  el(
    p,
    "p",
    "ML uses ridge regression trained on 160 separate queries. Adaptive uses rules. Both rows select previously recorded runs for 100 test questions. Mean time excludes routing and generation. This is a replay of the existing experiment, not a live test of your files.",
  );
  el(
    p,
    "p",
    "Recall measures coverage, MRR rewards an early first match and nDCG rewards relevant results near the top. Smaller times are faster.",
  );
}
function board(p) {
  el(p, "h2", "Evidence board");
  el(
    p,
    "p",
    "Pinned passages stay in this tab across libraries until you reload. Export your notes before leaving.",
  );
  if (!pins.length)
    return el(
      p,
      "div",
      "Open a ranked source after asking a question, then choose Pin passage.",
      "box",
    );
  btn(
    p,
    "Export Markdown",
    () => {
      const text = pins
        .map(
          ({ q, row }) =>
            "## " +
            q +
            "\n\n" +
            row[0] +
            " · page " +
            row[1] +
            "\n\n> " +
            row[2],
        )
        .join("\n\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
      a.download = "ContextIQ-evidence.md";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    "primary",
  );
  pins.forEach(({ q, row }, i) => {
    let b = el(p, "div", null, "box");
    el(b, "b", q);
    el(b, "p", row[0] + " · page " + row[1]);
    el(b, "div", row[2], "copy");
    btn(
      b,
      "Unpin",
      () => {
        pins.splice(i, 1);
        $("pqty").textContent = pins.length || "";
        show("pins");
      },
      "outline",
    );
  });
}
async function compare(q) {
  let rows = await api("compare", { q }, "Comparing four search methods…");
  if (!rows) return;
  let p = detail("Rank comparison");
  el(p, "p", q);
  const first = rows.map((x) => JSON.stringify(x.rows[0])).filter(Boolean);
  const count = Math.max(
    ...first.map((v) => first.filter((x) => x === v).length),
  );
  el(
    p,
    "b",
    count +
      " of 4 methods share the same top passage. Agreement does not verify a claim.",
  );
  rows.forEach(({ method, ms, rows }) => {
    let b = el(p, "div", null, "box");
    el(b, "b", method + " · " + ms + " ms");
    if (!rows.length) el(b, "p", "No matches");
    rows.forEach(([n, pg, txt], i) => {
      let d = el(b, "details");
      el(d, "summary", i + 1 + ". " + n + " · p. " + pg);
      el(d, "div", txt, "copy");
    });
  });
}
function render(t, id) {
  let b = el($("turns"), "section", null, "turn");
  b.id = "t" + id;
  el(b, "h2", t.q);
  el(b, "span", t.method + " · " + t.ms + " ms retrieval", "pill");
  el(b, "p", t.why);
  let box = el(b, "div", null, "box");
  el(box, "div", t.answer, "answer");
  el(box, "p", t.tag);
  if (t.flags?.length) {
    for (const [, name, pg, text] of [t.flags[0].a, t.flags[0].b]) {
      el(box, "b", name + " / p. " + pg);
      el(box, "div", text, "copy");
      if (info.pdf.includes(name))
        btn(
          box,
          "View original",
          () => viewer([name, pg, text], "Review this claim"),
          "outline",
        );
    }
  }
  const actions = el(b, "div", null, "flex actions");
  if (t.search !== t.q) el(b, "p", "Searched with context: " + t.search);
  btn(actions, "Compare rankings", () => compare(t.search));
  btn(actions, "Check conflicts", () => scanView(null, t.search));
  btn(actions, "Copy answer", async () => {
    await navigator.clipboard.writeText(
      t.answer +
        "\n" +
        t.hits
          .map(([r], i) => "[" + (i + 1) + "] " + r[0] + ", p. " + r[1])
          .join("\n"),
    );
    toast("Answer and references copied");
  });
  el(b, "h3", "Ranked passages");
  t.hits.forEach(([row, cos, bm, rrf, ce], i) => {
    let d = el(b, "details");
    el(d, "summary", "[" + (i + 1) + "]  " + row[0] + " · page " + row[1]);
    d.open = t.answer.includes("[" + (i + 1) + "]");
    el(d, "div", row[2], "copy");
    let scores = [];
    if (t.method !== "BM25+") scores.push("Cosine " + cos.toFixed(3));
    if (t.method !== "FAISS") scores.push("BM25+ " + bm.toFixed(2));
    if (t.method.startsWith("Hybrid")) scores.push("Fusion " + rrf.toFixed(4));
    if (ce !== null) scores.push("Cross-encoder " + ce.toFixed(2));
    el(d, "p", scores.join(" · "));
    if (info.pdf.includes(row[0]))
      btn(d, "View highlighted PDF", () => viewer(row, t.answer), "outline");
    btn(
      d,
      "Pin passage",
      () => {
        if (
          !pins.some(
            (x) => JSON.stringify(x.row) === JSON.stringify(row) && x.q === t.q,
          )
        )
          pins.push({ q: t.q, row });
        $("pqty").textContent = pins.length;
        toast("Saved to evidence board");
      },
      "outline",
    );
  });
  return b;
}
async function ask(q) {
  if (!q.trim() || !info || busy) return;
  const mode = $("mode").value;
  const t = await api(
    "ask",
    {
      q,
      mode,
      last: previous ? { q: previous.q } : null,
      remember: $("remember").checked,
      priority: $("priority").value,
      k: $("k").value || 5,
      method: $("method").value,
      ...(mode === "Gemini"
        ? { key: $("key").value, mid: $("mid").value }
        : {}),
    },
    "Searching and checking evidence…",
  );
  if (!t) return;

  $("hero").hidden = true;
  $("suggestions").style.display = "none";
  $("query").value = "";
  previous = t;
  const b = render(t, turns.length);
  turns.push(t);
  historyList();
  show("chat");
  b.scrollIntoView();
}
$("ask").onsubmit = (e) => {
  e.preventDefault();
  ask($("query").value);
};
$("query").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("ask").requestSubmit();
  }
};

$("remember").checked = localStorage.getItem("iqsave") === "yes";
$("remember").onchange = () =>
  localStorage.setItem("iqsave", $("remember").checked ? "yes" : "no");
$("clear").onclick = async () => {
  if (!confirm("Clear all conversation history for this library?")) return;
  $("options").close();
  if (await api("clear")) {
    turns = [];
    historyList();
    fresh();
  }
};
async function viewer(row, answer) {
  const p = detail(row[0]);
  $("detail").classList.add("reader");
  const split = el(p, "div", null, "split"),
    left = el(split, "div"),
    right = el(split, "div");
  el(left, "span", "Evidence · page " + row[1], "pill");
  el(left, "h3", answer);
  el(left, "div", row[2], "copy");
  const bar = el(right, "div", null, "flex actions");
  let page = row[1];
  const prev = btn(bar, "←", () => load(page - 1)),
    count = el(bar, "span"),
    next = btn(bar, "→", () => load(page + 1));
  btn(bar, "Citation", () => load(row[1]));
  const note = el(right, "p"),
    image = el(right, "img");
  image.alt = "Original PDF page";
  async function load(n) {
    if (busy) return;
    prev.disabled = next.disabled = true;
    const data = await api("page", { row, page: n }, "Rendering PDF…");
    if (!data) {
      prev.disabled = next.disabled = false;
      note.textContent = "Page unavailable. Re-upload the original PDF.";
      return;
    }
    page = n;
    prev.disabled = n <= 1;
    next.disabled = n >= data.total;
    count.textContent = "Page " + n + " / " + data.total;
    image.src = "data:image/png;base64," + data.image;
    note.textContent = data.found
      ? "Matched text highlighted in yellow."
      : n === row[1]
        ? "Text alignment unavailable."
        : "Viewing another page.";
  }
  load(page);
}
$("detail").onclose = () => {
  if (!$("detail").open) $("detail").classList.remove("reader");
};
async function scanView(target, q = "") {
  const data = await api(
    "scan",
    { q },
    "Checking related claims in both directions…",
  );
  if (!data || (target && page !== "scan")) return;
  const p = target || detail("Evidence check");
  el(p, "h2", "Potential contradictions");
  if (q) el(p, "p", q);
  el(
    p,
    "p",
    data.scanned +
      " sentences considered · " +
      data.pairs +
      " cross-document pairs checked",
  );
  el(
    p,
    "p",
    "MiniLM NLI scores both directions. The lower score must reach 70%. Review dates, definitions and scope yourself. Up to 350 sentences and 12 similar pairs per scan.",
  );
  if (!data.items.length && info.demo)
    btn(
      p,
      "Try conflicting sample PDFs",
      async () => {
        if ($("detail").open) $("detail").close();
        await refresh("example");
        show("scan");
      },
      "primary",
    );
  if (!data.items.length)
    el(
      p,
      "div",
      data.pairs
        ? "No flags in the checked pairs. Other conflicts may exist."
        : "No comparable pairs found. Add two documents about the same subject.",
      "box",
    );
  for (const item of data.items) {
    const box = el(p, "div", null, "box");
    el(
      box,
      "span",
      (item.score * 100).toFixed(1) + "% model score · Review required",
      "pill",
    );
    for (const [, name, pg, txt] of [item.a, item.b]) {
      el(box, "h3", name + " · p. " + pg);
      el(box, "div", txt, "copy");
      if (info.pdf.includes(name))
        btn(
          box,
          "View original",
          () => {
            if ($("detail").open) $("detail").close();
            viewer([name, pg, txt], "Flagged passage");
          },
          "outline",
        );
    }
  }
}
async function mapView(p) {
  const data = await api("graph", {}, "Mapping concepts…");
  if (!data || page !== "map") return;
  el(p, "h2", "Knowledge graph");
  el(
    p,
    "p",
    "Select a term to trace it across documents. Links show keyword occurrence. Up to five terms per file across the first 24 files.",
  );
  const docs = Object.keys(data);
  const pane = el(p, "div", null, "box"),
    controls = el(pane, "div", null, "flex actions");
  let current = docs[0],
    docMode = true;
  const select = el(controls, "select");
  select.setAttribute("aria-label", "Active document");
  docs.forEach((name, i) => {
    let o = el(select, "option", name);
    o.value = i;
  });
  select.onchange = () => {
    current = docs[Number(select.value)];
    docMode = true;
    drawMap();
  };
  const surface = el(pane, "div", null, "network"),
    related = el(pane, "div", null, "flex actions");
  function drawMap() {
    surface.replaceChildren();
    related.replaceChildren();
    const connected = docMode
      ? data[current]
      : docs.filter((n) => data[n].includes(current));
    const height = Math.max(310, connected.length * 59);
    surface.style.height = height + "px";
    function node(name, x, y, active, fn) {
      let b = btn(surface, name, fn, "node" + (active ? " root" : ""));
      b.style.left = x + "%";
      b.style.top = y + "px";
      b.title = name;
    }
    connected.forEach((name, i) => {
      const y = (height * (i + 0.5)) / connected.length;
      const line = el(surface, "div", null, "edge");
      let dx = surface.clientWidth * 0.5,
        dy = y - height / 2;
      line.style.width = Math.hypot(dx, dy) + "px";
      line.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
      node(name, 75, y, false, () => {
        current = name;
        docMode = !docMode;
        if (docMode) select.value = docs.indexOf(name);
        drawMap();
      });
    });
    node(current, 25, height / 2, true, () =>
      docMode ? preview(current) : searchTerm(),
    );
    function searchTerm() {
      fresh();
      $("query").value = current;
      $("query").focus();
    }
    if (docMode) btn(related, "Preview document", () => preview(current));
    else btn(related, "Ask about “" + current + "”", searchTerm);
    el(related, "span", connected.length + " links", "pill");
  }
  drawMap();
  const resize = new ResizeObserver(() => {
    if (!surface.isConnected) {
      resize.disconnect();
      return;
    }
    drawMap();
  });
  resize.observe(surface);
}
