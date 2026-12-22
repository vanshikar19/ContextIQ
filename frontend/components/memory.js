$("remember").checked = localStorage.getItem("iqsave") === "yes";
$("remember").onchange = () =>
  localStorage.setItem("iqsave", $("remember").checked ? "yes" : "no");
$("clear").onclick = async () => {
  if (!confirm("Clear all conversation history for this library?")) return;
  $("options").close();
  if (await api("clear")) {
    turns = [];
    historyList();
    fresh();
  }
};
