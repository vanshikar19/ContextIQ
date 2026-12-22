function status() {
  $("model").textContent = $("mode").value;
  $("cloud").hidden = $("mode").value !== "Gemini";
  $("status").textContent =
    $("mode").value === "Gemini"
      ? "Google Gemini · Cloud"
      : "Browser edition · Ready";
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
