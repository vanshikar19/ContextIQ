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
