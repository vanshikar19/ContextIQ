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
    if (["BM25+","Hybrid"].includes(t.method)) scores.push("BM25+ " + bm.toFixed(2));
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
