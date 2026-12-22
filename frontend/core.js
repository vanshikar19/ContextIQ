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
