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
