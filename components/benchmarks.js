function stats(p) {
  el(p, "h2", "Python edition benchmarks");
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
