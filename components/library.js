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
  el(p, "h3", "Saved in this browser");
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
