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
  let rows = await api("compare", { q }, "Comparing three browser methods…");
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
      " of 3 methods share the same top passage. Agreement does not verify a claim.",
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
