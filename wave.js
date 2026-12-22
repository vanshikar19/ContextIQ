const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
let moving = !matchMedia("(prefers-reduced-motion: reduce)").matches,
  frame = 0,
  last = -100,
  phase = 0,
  mouse = 0;
function draw(time = 0) {
  cancelAnimationFrame(frame);
  if ($("hero").hidden || $("chat").hidden || document.hidden) return;
  if (moving) frame = requestAnimationFrame(draw);
  if (time && time - last < 48) return;
  last = time;
  phase += moving ? 0.015 : 0;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(devicePixelRatio, 1.75);
  if (
    canvas.width !== Math.round(w * d) ||
    canvas.height !== Math.round(h * d)
  ) {
    canvas.width = w * d;
    canvas.height = h * d;
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w, h);
  let halo = ctx.createRadialGradient(0.5, 0.49, 0, 0.5, 0.49, 0.49);
  halo.addColorStop(0, "#8650e52b");
  halo.addColorStop(1, "#46286f00");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 1, 1);
  ctx.restore();
  ctx.globalCompositeOperation = "lighter";
  const colors = ["#6745fa", "#8f6aff", "#c09bff", "#ff859e", "#ffb684"];
  let grad = ctx.createLinearGradient(0, 0, w, 0);
  [
    "#6046ef00",
    "#6558ef",
    "#9575ff",
    "#c28bff",
    "#ff96aa",
    "#ffbc8a",
    "#f48f6f00",
  ].forEach((c, i) =>
    grad.addColorStop([0, 0.18, 0.38, 0.55, 0.69, 0.82, 1][i], c),
  );
  ctx.strokeStyle = grad;
  for (let j = 0; j < 85; j++) {
    const v = j / 84,
      t = phase + mouse * 0.55;
    ctx.beginPath();
    for (let i = 0; i <= 220; i++) {
      const u = i / 220,
        x = (u - 0.5) * 2,
        a = 1 - x * x;
      const y =
        0.5 +
        0.16 * Math.sin(8 * x + v * 3.5 + t * 0.5) * a +
        0.13 * Math.sin(4.2 * x - 2 * v - t * 0.45) * a +
        0.14 * (v - 0.5) * Math.cos(6 * x + t * 0.32) +
        0.04 * Math.sin(12 * x + v * 3 + t);
      ctx.lineTo(w * u, h * y);
    }
    ctx.globalAlpha = 0.11 + 0.21 * Math.pow(Math.abs(2 * v - 1), 3);
    ctx.lineWidth = 0.65;
    ctx.stroke();
    if (j % 7 === 0) {
      ctx.globalAlpha = 0.022;
      ctx.lineWidth = 9;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}
$("hero").onpointermove = (e) => {
  if (moving) mouse = e.clientX / innerWidth - 0.5;
};
$("motion").onclick = () => {
  moving = !moving;
  draw();
  toast(moving ? "Motion on" : "Motion paused");
};
window.addEventListener("resize", () => draw());
document.addEventListener("visibilitychange", () => draw());
draw();
historyList();
refresh();
