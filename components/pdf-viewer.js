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
