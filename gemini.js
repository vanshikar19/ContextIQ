const gemini = (() => {
  const endpoint = "https://contextiq-gemini.https-chatgpt-com-share-6b2a0f0b-d19c.workers.dev/answer";
  const session = Symbol();
  $("mode").value = "Gemini";
  $("hero").querySelector("p").textContent =
    "Ask Gemini about your documents. Questions, follow-up context and matching passages go to Google via Cloudflare. Avoid sensitive data.";
  $("model").onclick = () => settings();
  status();
  return {
    session: () => session,
    async answer(turn, id) {
      if (!session || id !== session || !turn.hits.length) return;
      const evidence = turn.hits.slice(0,5).map(([row]) => row[2].slice(0,2200));
      const ctrl = new AbortController();
      turn.answer = "Gemini is unavailable. Please retry shortly.";
      turn.tag = "No AI answer · Review the sources below";
      $("toast").textContent = "Generating a cited answer with Gemini…";
      const timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const response = await fetch(endpoint, {
          method: "POST", credentials: "omit", redirect: "error",
          headers: {"Content-Type":"application/json"}, signal: ctrl.signal,
          body: JSON.stringify({question: turn.q, searchContext: (turn.search || "").slice(0,2400), evidence})
        });
        if (response.status === 429) {
          turn.answer = "Gemini request limit reached. Try again later.";
          return;
        }
        if (!response.ok) throw Error();
        const {answer} = await response.json();
        if (session !== id) return;
        const refs = Array.from(answer.matchAll(/\[(\d+)\]/g), m => Number(m[1]));
        if (answer.includes("INSUFFICIENT") || !refs.length || refs.some(n => n < 1 || n > evidence.length)) {
          turn.answer = answer.includes("INSUFFICIENT")
            ? "The selected passages lack enough detail. Try adding a topic keyword or increasing the number of passages in Settings."
            : "Gemini returned an answer without a valid source citation. Try asking again.";
          return;
        }
        turn.answer = answer;
        turn.tag = "Gemini · Check the cited passages";
      } catch {
        turn.tag = "No Gemini response · Check the sources below";
      } finally {
        clearTimeout(timer);

      }
    }
  };
})();
